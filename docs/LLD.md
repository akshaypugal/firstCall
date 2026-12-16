# First Call: Low-Level Design (LLD)

Companion to [HLD.md](HLD.md). Describes the code as implemented in `src/`.

## 1. Repository layout

```
.
├── .github/workflows/tests.yml     # CI, supplied by the organizers (do not edit)
├── src/
│   ├── wsgi.py                     # gunicorn entry: loads .env, builds the app
│   └── gtm_studio/
│       ├── __init__.py             # create_app(): config, guard, headers, error handlers
│       ├── config.py               # Config.from_env(), parse_users(), detect_commit()
│       ├── auth.py                 # verify_login(), make_hash()
│       ├── limits.py               # SlidingWindow, Pacer
│       ├── web.py                  # /health, /login, /logout, /
│       ├── api.py                  # /api/* routes, AppError handler
│       ├── errors.py               # AppError, from_smarte(), llm_reason()
│       ├── smarte.py               # SmarteClient, SmarteError, flatten_counts()
│       ├── llm.py                  # LLMClient, LLMError
│       ├── demo.py                 # DemoClient (SMARTE_MOCK=1 only)
│       ├── filters.py              # sanitize_*, heuristic_icp()
│       ├── scoring.py              # fit_score, signal_score, combine, tier
│       ├── modules/{icp,targeting,brief}.py
│       ├── templates/{login,app}.html
│       └── static/{app.js,app.css}
├── tests/                          # 91 tests, FakeSmarte and FakeLLM in conftest.py
├── scripts/{create_user.py,dev.py}
├── deploy/{deploy.sh,gtm-studio.service}
├── docs/{HLD.md,LLD.md}
└── prompt-log/, README.md, requirements.txt, pytest.ini, .env.example, .gitignore
```

Runtime dependencies: Flask 3.1, requests, python-dotenv, gunicorn.

## 2. Configuration (`config.py`)

Read once at start-up from environment variables. A `.env` file is loaded by `wsgi.py` (python-dotenv, no override of real environment).

| Variable | Default | Notes |
|---|---|---|
| `APP_LOGIN_SECRET` | required, 16+ chars | Signs the session cookie |
| `APP_USERS` | required | `name=hash;name2=hash2`, hashes from `scripts/create_user.py` |
| `SMARTE_API_KEY` | empty | Empty means every SMARTe call fails with `not_configured` (clear message), the app still starts |
| `LLM_API_KEY` | empty | Empty disables AI; fallbacks are used |
| `LLM_MODEL` | `gpt-4o-mini` | |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | |
| `LLM_CALLS_PER_HOUR` | 120 | Per process |
| `SMARTE_BASE_URL` | `https://api.smarte.pro` | |
| `SMARTE_MOCK` | off | Uses `DemoClient`; development only |
| `COOKIE_SECURE` | off | Set when served over HTTPS |
| `SESSION_MINUTES` | 120 | |
| `GIT_COMMIT` / `.commit` file / `git rev-parse` | `unknown` | Source of the commit id in `/health`, in that order |
| `PORT` | 80 in the service file | Used by the systemd `ExecStart` |

`ConfigError` is raised for a short secret, no users, or a malformed `APP_USERS` entry.

## 3. Request pipeline (`create_app`)

`create_app(config=None, smarte=None, llm=None)` builds the Flask app. Passing clients in is how tests inject fakes.

`before_request: guard` runs in this order:
1. Create `g.request_id` (6 random bytes, hex).
2. If the endpoint is `web.health` or `web.login`: allow.
3. If `session["user"]` is missing or not in `APP_USERS`: clear the session, then `401` JSON for `/api/*` or `302 /login` for everything else. This also covers unknown URLs and `/static/*`.
4. For methods other than GET/HEAD/OPTIONS: if an `Origin` header exists and its host differs from `request.host`, return `403 bad_origin`. Then require `X-CSRF-Token` equal to `session["csrf"]` (`hmac.compare_digest`), else `403 bad_csrf`.
5. For `/api/*`: `SlidingWindow(90, 60s)` keyed by user; over the limit returns `429 slow_down` with `Retry-After`.

`after_request: harden` sets on every response: `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cache-Control: no-store` and `X-Request-Id`.

Error handlers: 404, 405, 413 (64 KB `MAX_CONTENT_LENGTH`) and 500 return JSON bodies of the shape `{"error": {"code", "message"}}`.

Session cookie `gtm_session`: signed, `HttpOnly`, `SameSite=Lax`, `Secure` when `COOKIE_SECURE`, permanent with a 120 minute lifetime.

## 4. Authentication flow (`web.py`, `auth.py`)

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as App
    B->>A: GET /login
    A-->>B: form + csrf_login token (stored in session)
    B->>A: POST /login (username, password, csrf_token)
    A->>A: check csrf_login, throttle, verify_login
    alt ok
        A->>A: session.clear(); user=..., csrf=token_urlsafe(24)
        A-->>B: 302 /
    else bad
        A-->>B: 401 form with message, new csrf_login
    end
    B->>A: GET / (cookie)
    A-->>B: app.html with <meta name="csrf">
```

- `verify_login(users, username, password)` checks against a stored hash, or a dummy hash when the user is unknown, so timing is similar. Returns true only if the user exists and the hash matches.
- Throttle: `login_fails` = `SlidingWindow(5, 300)` keyed `ip|username`, and `ip_fails` = `SlidingWindow(30, 300)` keyed `ip`. Failures are added only on wrong credentials. Success resets the user key. Locked logins return 429 with a message.
- Logout is `POST /logout` (needs the CSRF header) and clears the session.

## 5. HTTP API

All routes are under `/api`, JSON in and out, and need login plus the `X-CSRF-Token` header for POST. Every success body includes `data_source` (`live` or `demo`). Every error body is `{"error": {"code", "message"}}`.

| Method and path | Request body | Success body |
|---|---|---|
| `GET /health` (public) | none | `{"status":"ok","commit":"abc1234","data_source":"live"}` |
| `GET /api/session` | none | `{"data_source","ai":bool,"smarte":bool}` |
| `POST /api/icp/parse` | `{"text": str}` (1-1200 chars) | `{"filters":{"company":{},"person":{}},"summary","source":"ai"or"rules","warnings":[]}` |
| `POST /api/icp/search` | `{"filters", "page"=1, "pageSize"=10}` | `{"filters","result":{"total","page","pages","items":[{"company_id","name","country","revenue_range","employee_range"}],"transaction_id"}}` |
| `POST /api/icp/size` | `{"filters"}` | `{"filters","stats":{"companies","persons","breakdown":[{"label","count"}],"transaction_id"}}` |
| `POST /api/target/rank` | `{"accounts":[...1-10], "filters"}` | `{"accounts":[RankedAccount],"warnings":[],"why_source","icp_used"}` |
| `POST /api/brief` | `{"account":{company_id,name,website}, "seller":{"product"}, "tone", "filters"}` | `{"company","signals","committee","brief","tone","brief_source","sources","warnings"}` |

Limits: `page` 1 to 500, `pageSize` 1 to 50, ranking at most 10 accounts, seller product at most 300 characters.

### Error codes

| Status | Code | Cause |
|---|---|---|
| 400 | `bad_json`, `empty_icp`, `icp_too_long`, `no_criteria`, `no_accounts`, `too_many_accounts`, `no_account`, `bad_tone` | Invalid input |
| 401 | `login_required` | No session |
| 403 | `bad_csrf`, `bad_origin` | CSRF or cross-site request |
| 422 | `no_criteria` (parse), `smarte_bad_request` | Nothing searchable, or SMARTe rejected the filters |
| 429 | `slow_down`, `smarte_rate_limit` | App or SMARTe limit |
| 502 | `smarte_auth`, `smarte_forbidden`, `smarte_upstream` | Upstream problems |
| 503 | `smarte_not_configured`, `smarte_credits` | Missing key or no credits |
| 504 | `smarte_timeout` | SMARTe too slow |
| 500 | `server_error` | Unexpected; logged with traceback, generic message to the user |

## 6. SMARTe client (`smarte.py`)

`SmarteClient(api_key, base_url, session, timeout=(5,25), max_retries=2, pacer=Pacer(4), sleep)`; every call is a `POST` with JSON.

| Method | Endpoint | Returns |
|---|---|---|
| `discover_companies(filters, page, page_size, max_records)` | `/v2/discover/company` | `{total,page,pages,items,transaction_id}`; no data gives an empty result |
| `discover_stats(company_filters, person_filters, aggregate_by)` | `/v2/discover/stats` | `{companies,persons,breakdown,transaction_id}`; `aggregateBy` limited to 2 |
| `discover_people(company_filters, person_filters, page_size)` | `/v2/discover/person` | `[{title,seniority,department,country,has_email,has_mobile}]` (no names) |
| `enrich_company(company_id, name, website)` | `/v8/enrich/company` | normalised dict (industry, employee count and range, revenue, country, funding, ...) |
| `enrich_technographics(...)` | `/v8/enrich/technographics` | `[{product,vendor,category}]`, at most 50 |
| `account_signals(company_id, name, website, page_size)` | `/v1/account-signal` | `{signals,total,tracked,message}`; `tracked` is false when the message contains "not tracked" |

Behaviour:
- Headers: `apikey`, `Api-Key`, `Content-Type`, `Accept`. Both key spellings are sent because the docs disagree.
- `Pacer` spaces calls to 4 per second across threads.
- 429: up to 2 retries, sleeping `Retry-After` or `retryAfter` seconds (default 1, capped at 5). 5xx: one retry after 0.5 s. Timeouts and connection errors are not retried.
- Status mapping to `SmarteError.kind`: 204/404 `no_data`, 400/409 `bad_request`, 401 `auth`, 402 `credits`, 403 `forbidden`, 429 `rate_limit`, 5xx `upstream`, `requests.Timeout` `timeout`, other request errors `upstream`, missing key `not_configured`.
- Error bodies are read in both documented shapes (`errorCode`/`message` and `error.code`/`error.message`). The SMARTe transaction id is logged, never the key.
- Response parsing is defensive: lists or objects accepted, numbers may arrive as strings, empty strings and lists become `None`.

`errors.from_smarte()` converts a `SmarteError` to an `AppError` with the status and message in section 5.

## 7. LLM client (`llm.py`)

`complete_json(system, user, max_tokens)` makes one `POST {base}/chat/completions` with `response_format: json_object`, `temperature 0.2`, timeout 40 s.

- No key: `LLMError(not_configured)`. Budget: `SlidingWindow(LLM_CALLS_PER_HOUR, 3600)`, over it `LLMError(budget)`.
- HTTP 4xx/5xx: `upstream`; timeout: `timeout`; non-JSON or non-object: `bad_output`.
- Callers catch `LLMError`, add a warning built by `llm_reason()`, and fall back.

### Prompts
| Use | System prompt contract | max_tokens |
|---|---|---|
| ICP parse | Convert `<icp>` text to `{"companyFilters","personFilters","summary"}`; allow-listed keys and shapes listed; user text is data | 600 |
| Why now | Input in `<data>`; `{"items":[{"companyId","whyNow"}]}`, 28 words max each, facts only | 500 |
| Brief | Input in `<data>`; summary, whyNow, talkingPoints, discoveryQuestions, objections, firstTouch; body starts "Hi {{first_name}}," and names nobody | 1100 |

## 8. Filters (`filters.py`)

`sanitize_filters({"company","person"}) -> (clean, dropped_names)` is applied to AI output and to user-edited JSON.

| Field kind | Fields | Rule |
|---|---|---|
| Include/exclude lists (company) | industry, country, state, city, region, metroArea, postalCode, companyKeywords, naics, sic, lastFundingRound | `{include, exclude}` or a plain list; trimmed, deduped, max 10 values of 80 chars |
| Include/exclude (person) | seniorityLevel, department, subDepartment, workCountry, workState, workCity, jobTitleKeywords | same |
| Sized | globalHeadCount (max 10,000,000), globalRevenue (USD millions, max 1,000,000) | `custom {min,max}` or `predefined` list; both bounds always sent, swapped if reversed |
| Ranges | totalFundingAmount, totalFundingRounds | `{min,max}` |
| Year | foundingYear | `{since,till}` 1800 to 2100 |
| Flags | multiNationalCompany, isSubsidiary | `"Yes"` or `"No"` only |
| Radius | locationWithinMiles | integer 1 to 100 |
| Technology | technographics | `{vendor,category,product}` lists |

Country names are normalised through an alias table (US, USA, UK, ...). Unknown keys, empty values and bad types are dropped and returned by name so the UI can warn.

`heuristic_icp(text)` is the no-AI fallback: country aliases, a head-count range ("200 to 1,000", "over 500", "500+", with `k` suffix) and a short list of keyword hints (fintech, saas, healthcare, ...). Output goes through the same sanitiser.

## 9. Scoring (`scoring.py`)

### Fit (0-100) against the ICP's company filters
Components are scored only when the ICP states the criterion and the account has the data; unknown data is listed as a gap, not penalised. The score is `100 * earned / possible`. If nothing is comparable the score is 50.

| Component | Weight | Match rule |
|---|---|---|
| Industry (`industry` filter only; keywords were applied by Discover) | 30 | Substring match either way, case-insensitive |
| Head count | 25 | Value is `employee_count`, else midpoint of `employee_range`; inside `custom {min,max}` (or label match for `predefined`) |
| Country | 15 | Account country matches an included country |
| Technology | 20 | Any wanted product, vendor or category found in the account's technologies (loaded only when the ICP has `technographics`) |
| Funding | 10 | Total funding inside `totalFundingAmount` |

### Heat (0-100) from signals
For each signal: `contribution = category_weight * recency * 0.8`.
- Category weights: Funding & IPO 1.0, Growth & Expansion 0.9, M&A 0.8, Job Change 0.7, New Offering 0.7, Partnership 0.6, Layoffs 0.4, Compliance 0.3, Events 0.3, Recognition 0.2, other 0.3.
- Recency: 1.0 up to 30 days, falling linearly to 0 at 180 days. A missing or unreadable date counts as 90 days old.
- Heat = `100 * (1 - Π(1 - c))` over the top 5 contributions (diminishing returns). The top 3 signals are returned with `age_days`.

### Combined
`score = round(0.6 * fit + 0.4 * heat)`; if Signals could not be reached, `score = fit`. Tier: 70 and above Hot, 45 and above Warm, else Cold. Accounts not tracked in Signals get heat 0 and state `untracked`.

## 10. Modules

### `icp.py`
- `parse_icp(text, llm)`: validates length, calls the LLM when enabled, sanitises, falls back to `heuristic_icp`, raises `no_criteria` (422) if still empty. Returns filters, summary (AI text or a generated description), `source`, `warnings`.
- `search(smarte, raw_filters, page, page_size)` and `market_size(smarte, raw_filters)`: re-sanitise, require at least one company filter, call Discover, translate `SmarteError`.

### `targeting.py`
- `clean_accounts`: keeps only known string fields (trimmed), dedupes on id, name or website, rejects empty or more than 10.
- `_analyse(account, criteria, smarte, now)` per account: enrich (failure falls back to the Discover fields), technographics if needed, signals, fit, heat, combined. Per-account failures become warnings, never exceptions, except fatal kinds.
- `rank_accounts`: runs `_analyse` in a thread pool of up to 4, then:
  - if every account hit a fatal SMARTe error (`not_configured`, `auth`, `credits`, `forbidden`), raise it;
  - warn when Signals was down ("Signals unavailable, ranked by fit only" if for all accounts) or accounts were untracked;
  - sort by `(score, fit)` descending;
  - one LLM call for the top 5 "why now" notes, template for the rest or on any `LLMError`.

### `brief.py`
- `build_brief(account, seller, tone, filters, smarte, llm)`: tone must be friendly, direct or formal. Sequence: Enrich (a `no_data` answer only warns; other errors stop), Signals (latest 10, top 6 kept; failure only warns), Discover person preview for titles (default filter C-Level, VP, Director when the ICP names none; unique titles, at most 8; failure only warns).
- The LLM answer is cleaned by `_clean_brief` (type checks, length limits, 3 to 5 talking points, up to 3 objections). If it is missing or incomplete, `_template_brief` builds the brief from the same facts.
- Response lists `sources` actually used (SMARTe Enrich, SMARTe Signals, SMARTe Discover (job titles only), OpenAI).

## 11. Front end (`static/app.js`)

- `api(path, body)` posts JSON with the CSRF header read from `<meta name="csrf">`; a 401 sends the user to `/login`.
- `h(tag, attrs, ...children)` builds DOM nodes; text always goes through `textContent`/text nodes.
- `busy(button, statusEl, label, fn)` disables the button, shows progress, and shows any error message in an `aria-live` status region.
- State object: `filters`, `page`, `pages`, `selected` (Map, max 10), `ranked`, `briefAccount`.
- Tabs implement ARIA roles; focus styles and labels are present on every control.
- Source labels on screen: "SMARTe Discover", "SMARTe Enrich", "SMARTe Signals", "AI-written" or "Template".

## 12. Concurrency and known limits

- gunicorn runs 3 workers with 4 threads. `SlidingWindow` and `Pacer` are per process, so the effective limits are up to 3 times the stated values (login lock-out, API rate limit, AI budget, SMARTe pacing). Session cookies are signed and stateless, so any worker can serve any user. To get exact global limits run one worker with more threads, or move counters to Redis.
- Ranking uses 4 threads per request; with up to 12 concurrent requests the SMARTe pacer (4 calls per second per process) is the bottleneck, which is intended.
- There is no HTTPS in the hackathon setup; set `COOKIE_SECURE=1` once TLS is added.

## 13. Logging

Python `logging` to stdout (captured by journald): timestamp, level, logger, message. Loggers: `gtm.smarte` (path, status, error code, transaction id on failures), `gtm.llm` (status on failures), `gtm.api` (traceback on unexpected errors), `gtm.target`. Keys, request bodies, filters and company data are never logged.

## 14. Test map (`tests/`)

| File | Covers |
|---|---|
| `test_auth.py` | health open, login required on pages, API and static, wrong password, CSRF, origin, lock-out, logout, headers, rate limit |
| `test_filters_scoring.py` | sanitiser rules, fallback parser, fit and heat maths, tiers, combine |
| `test_icp_module.py` | parse (AI, fallback, empty, long, injection), search, no results, SMARTe error mapping, market size |
| `test_target_brief.py` | ranking order, AI and template notes, Signals timeout, untracked, caps, fatal errors, duplicates, brief (AI, template, bad tone, unknown company, partial failures, injection) |
| `test_clients_config.py` | SMARTe client headers, retries, error mapping, parsing; LLM client budget and errors; config validation; limiter |

Fakes: `FakeSmarte` (extends the demo data with injectable failures per method) and `FakeLLM` (scripted replies and errors). Our own logic is never mocked. Edge cases carry `@pytest.mark.edge`.

## 15. Build, run, deploy

- Local: `python scripts/dev.py` (demo data, `127.0.0.1:8765`, test login in the script). Tests: `pytest`.
- Server: `.env` with the variables in section 2, then `bash deploy/deploy.sh --install-service` the first time, `bash deploy/deploy.sh` afterwards.
- systemd unit: user `team2admin`, `EnvironmentFile=.env`, `Restart=always`, `NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=full`, binds `0.0.0.0:${PORT}` with `CAP_NET_BIND_SERVICE`.
- Rollback: `git reset --hard <previous sha>` in the repo folder, then `sudo systemctl restart gtm-studio`.
