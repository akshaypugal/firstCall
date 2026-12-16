# First Call: High-Level Design (HLD)

Version 1.0 · SMARTe AI Hackathon build · Status: implemented, not yet verified against live SMARTe/OpenAI keys

## 1. Purpose and scope

First Call is one web app where a seller (SDR or AE) does the day-to-day go-to-market loop with SMARTe data and AI:

| Stage | Module | Job |
|---|---|---|
| Plan | ICP builder | Plain-English ideal customer to SMARTe Discover filters, market size, matching accounts |
| Target | Account ranking | Rank up to 10 accounts by ICP fit (Enrich) and buying-signal heat (Signals) |
| Engage | Pre-call brief | Account brief, buying-committee titles and a first-touch draft for one account |

In scope: the three modules, login, a server-side integration layer to SMARTe and OpenAI, deployment to one Ubuntu server.
Out of scope: sending messages, storing contact data, saved lists, multi-tenant admin, a database.

### Goals
1. Pass every hackathon gate: live app, `/health` open, login everywhere else, no secrets or contact data in the repo, CI with 5+ tests.
2. A demo that flows through all three SMARTe APIs in one story.
3. Degrade gracefully: every upstream failure shows a clear message, never a crash or blank screen.
4. Explainable results: scoring is deterministic; AI only writes text and filters, and is always labelled.

### Non-goals
Real-time updates, webhooks, CRM sync, persistence.

## 2. Context

```mermaid
flowchart LR
    U[Seller in browser] -->|HTTP, session cookie| APP[First Call\nFlask + gunicorn]
    APP -->|apikey| D[SMARTe Discover\napi.smarte.pro/v2]
    APP -->|apikey| E[SMARTe Enrich\napi.smarte.pro/v8]
    APP -->|Api-Key| S[SMARTe Signals\napi.smarte.pro/v1]
    APP -->|Bearer| O[OpenAI chat completions]
```

The browser never talks to SMARTe or OpenAI. All keys live in the server environment.

## 3. Architecture

```mermaid
flowchart TB
    subgraph Browser
      UI[Single page app\nvanilla JS, 3 tabs]
    end
    subgraph Server[Ubuntu 24.04 server, systemd]
      GU[gunicorn 3 workers x 4 threads]
      subgraph Flask[Flask app]
        GRD[Request guard\nlogin, CSRF, origin, rate limit]
        WEB[web: /health /login /logout /]
        API[api: /api/*]
        MOD[modules: icp, targeting, brief]
        CORE[filters, scoring, errors]
        CLI[clients: smarte, llm]
      end
    end
    UI --> GU --> GRD --> WEB
    GRD --> API --> MOD --> CORE
    MOD --> CLI
    CLI --> EXT[(SMARTe, OpenAI)]
```

### Components

| Component | Responsibility |
|---|---|
| Front end (`static/app.js`, `templates/`) | Three-tab UI, holds selected accounts in memory, renders only with `textContent` |
| Request guard (`create_app`) | Login check, CSRF and origin check, per-user API rate limit, security headers |
| Web blueprint | `/health`, login/logout, app shell |
| API blueprint | JSON endpoints for the three modules, error translation |
| Modules | `icp`, `targeting`, `brief`: orchestrate clients and core logic |
| Core logic | `filters` (sanitise and fallback parse), `scoring` (fit and heat), `errors` |
| SMARTe client | Discover, Enrich, Signals calls with pacing, retries, error mapping, normalised output |
| LLM client | One JSON-mode OpenAI call per user action, hourly budget |
| Demo client | Labelled placeholder data for local development only (`SMARTE_MOCK=1`) |

## 4. Key flows

### 4.1 Plan: ICP to accounts
1. User types a description. `POST /api/icp/parse` sends it to the LLM inside `<icp>` tags. The answer is sanitised against an allow-list. If the LLM is unavailable or yields nothing, a rules parser (country, head count, keywords) runs instead.
2. User edits the filter JSON and presses Search. The server sanitises again, then calls Discover company search (page of 10) and Discover stats (market size) in parallel.
3. User ticks up to 10 accounts.

### 4.2 Target: rank
For each selected account (4 threads): Enrich company, optional Enrich technographics (only if the ICP asks for technology), Signals account lookup. Compute fit (0-100) and heat (0-100), combine 60/40, sort. One LLM call writes "why now" notes for the top 5, with a template fallback.

### 4.3 Engage: brief
For one account: Enrich company, Signals (latest 10), Discover person preview (job titles only). One LLM call writes the brief and first-touch draft from those facts, with a template fallback.

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as First Call
    participant S as SMARTe
    participant L as OpenAI
    B->>A: POST /api/target/rank (accounts, filters, CSRF)
    A->>A: guard: session, CSRF, rate limit
    par each account
        A->>S: Enrich company
        A->>S: Signals account-signal
    end
    A->>A: fit + heat + combine + sort
    A->>L: why-now notes for top 5 (facts as data)
    A-->>B: ranked accounts, warnings
```

## 5. Data

There is no database. State lives in three places:

| State | Where | Lifetime |
|---|---|---|
| Login session (user, CSRF token) | Signed cookie `gtm_session` (HttpOnly, SameSite=Lax) | 120 minutes |
| Selected accounts, ranked list, filters | Browser memory | Until page reload |
| Rate-limit and LLM-budget counters | Server process memory | Process lifetime |

No contact data is fetched or stored. Discover person previews carry job titles and flags only, and the brief shows titles only.

## 6. Security architecture

| Concern | Control |
|---|---|
| Authentication | Every route except `GET /health` requires a session; API returns 401, pages redirect to login |
| Credentials | Users come from `APP_USERS` as salted hashes (scrypt); constant-cost check for unknown users |
| Brute force | 5 failures per ip+user and 30 per ip in 5 minutes lock the login |
| CSRF | Session-bound token in `X-CSRF-Token` on every non-GET request, plus Origin check |
| Secrets | Environment only (`.env` on the server, never committed); no key reaches the browser |
| XSS | All dynamic text uses `textContent`; CSP `script-src 'self'` |
| Injection into AI | User text and SMARTe text are passed as data inside tags; AI output is parsed, type-checked and length-limited |
| Abuse | 90 API requests per minute per user, 64 KB request cap, 10 accounts per ranking, hourly AI budget |
| Privacy | No contact data stored, no names fetched, nothing is sent to prospects |
| Error leakage | Clear messages to users; details only in server logs, never keys or bodies |

## 7. Deployment

```mermaid
flowchart LR
    DEV[Developer] -->|git push main| GH[(GitHub repo)]
    GH -->|Actions: tests.yml| CI[CI: pytest, 5+ tests]
    DEV -->|ssh, bash deploy/deploy.sh| SRV
    subgraph SRV[Server 172.20.35.32, Ubuntu 24.04]
      SYS[systemd: gtm-studio.service] --> GUN[gunicorn :80]
      ENV[.env: keys, secret, users]
    end
```

- One server, one service, port 80 through `CAP_NET_BIND_SERVICE` (no root).
- `deploy/deploy.sh` pulls `main`, builds a venv, installs dependencies, writes `.commit`, restarts the service and waits for `/health`.
- `/health` returns `{"status":"ok","commit":"<short sha>","data_source":"live"}`; `data_source` shows `demo` if mock mode is ever left on.
- Server specification: 8 cores, 32 GB RAM, 50 GB disk. The app needs a small fraction of that.

## 8. Quality attributes

| Attribute | Approach |
|---|---|
| Availability | systemd `Restart=always`; stateless app; any worker can serve any request |
| Resilience | Timeouts (SMARTe 5s connect and 25s read, OpenAI 40s), bounded retries on 429 and 5xx, per-account failure isolation in ranking, AI fallbacks |
| Performance | 4 parallel account lookups, pacing at 4 requests per second to respect SMARTe's rate limit; one AI call per action |
| Cost control | Preview-only Discover, stats are free, ranking capped at 10 accounts, AI hourly budget |
| Observability | Log lines per upstream failure with SMARTe transaction id; `X-Request-Id` on every response; journald via systemd |
| Testability | Clients injected into `create_app`; 91 tests mock SMARTe and OpenAI at the client boundary |
| Maintainability | Small modules, deterministic scoring, allow-listed filters |

## 9. Failure behaviour

| Failure | User sees | App does |
|---|---|---|
| SMARTe key rejected | "SMARTe rejected the server's API key" (502) | Stops that action |
| SMARTe rate limit | "Wait a minute and try again" (429) | Retries up to 2 times first |
| SMARTe timeout or 5xx | Clear message (504 or 502) | One retry for 5xx |
| Credits used up | "Credits are used up for this key" (503) | Stops |
| Signals down during ranking | Warning "Signals unavailable, ranked by fit only" | Ranks on fit alone |
| Account not tracked in Signals | "Not tracked in Signals" on the card | Heat score 0, flagged |
| OpenAI down, no key or budget used | Banner explaining the fallback | Keyword parser, template notes, template brief |
| No search results | "No accounts matched. Try fewer or broader filters." | Empty list |

## 10. Decisions and trade-offs

| Decision | Reason | Cost |
|---|---|---|
| Flask plus vanilla JS, no build step | Fast to build and deploy; CI gets Python out of the box | Less UI polish than a framework |
| Deterministic scoring, AI for text only | Explainable ranking judges can trust | Weights are hand-set |
| No database | Nothing worth storing; avoids contact-data risk | No saved lists or history |
| In-memory limiters | Simple, no extra service | Counters are per gunicorn worker (see LLD 12) |
| Discover preview mode only | Free, enough for titles and company fields | No names or contact data in results |
| Demo client behind a flag | Lets the UI be tested without credits | Must never be enabled in production (`/health` shows it) |

## 11. Risks and open items

| Risk | Mitigation |
|---|---|
| SMARTe docs are inconsistent (header names, error shapes, filter value formats) | Client sends both header spellings, parses both error shapes, shows clear messages; verify with one real call per endpoint first |
| Signals only return data for tracked accounts | Flagged in the UI; pick demo accounts that are tracked and test early |
| Industry values may not match SMARTe's taxonomy | AI is told to prefer `companyKeywords`; no-result message suggests broadening |
| Supplied `tests.yml` text was clipped in the PDF | Replace with the organizers' official file |
| Deadline is hard | Keep `main` deployable; deploy early and often |

## 12. Evolution (after the hackathon)

Persist saved ICPs, add Measure-stage modules (CRM data quality, win/loss patterns), shared rate limiting (Redis), HTTPS, SSO, and per-user credit tracking.
