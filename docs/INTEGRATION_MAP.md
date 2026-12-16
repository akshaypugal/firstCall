# MirrorFish AI: frontend to backend integration map

Every screen calls only this app's Flask backend (same origin, session cookie, `X-CSRF-Token` on writes).
The backend alone calls SMARTe and the AI model; keys never reach the browser.
Status: **existing** = was already in GTM Studio, **added** = built for MirrorFish, **not supported** = deliberately absent.

## Endpoints

| Route | Status | Upstream | Used by |
|---|---|---|---|
| `GET /health` (public) | existing | none | Settings (health check) |
| `GET /api/session` | existing, extended | config | Top bar AI status, Settings, data-mode banners |
| `POST /api/icp/parse` | existing | AI (rules fallback) | Discover Companies |
| `POST /api/icp/search` | existing, `sortBy`/`sortOrder` added | SMARTe Discover `POST /v2/discover/company` (preview) | Discover Companies |
| `POST /api/icp/size`, `/api/target/rank`, `/api/brief` | existing | Discover stats, Enrich, Signals, AI | Discover, Pre-call Brief, classic view at `/classic` |
| `GET /api/signals?domain&from&until&page&size` | added | SMARTe Signals `GET signals.smarte.pro/api/v1/companies/{domain}/fetch/news_events` (header `Api-Key`, `SMARTE_SIGNALS_API_KEY`) | Signals Intelligence |
| `POST /api/analyses` -> 202 `{job_id}` | added | runs the buyer analysis job (below) | Analyse buttons, command palette |
| `GET /api/jobs/{id}` | added | SQLite | Progress panel (real step states and timings) |
| `GET /api/analyses`, `/api/analyses/{id}`, `/api/analyses/latest` | added | SQLite | Buyer Discovery, Evidence Arena, Committee, palette |
| `POST /api/icp/size` (`aggregateBy`) | extended | `POST /v2/discover/stats` (counts only, aggregated by one allow-listed field) | Discover: Market size card |
| `POST /api/target/rank` | existing, now in new UI | `/v8/enrich/company` (+ technographics), Signals | Discover: Account scoring (60% fit, 40% signal heat) |
| `POST /api/campaigns`, `GET /api/campaigns[/{id}]` | added | none new: reads saved analyses; 1 AI call per company for its 1 to 3 step sequence, template fallback | Campaigns (Execute) |
| `GET /api/campaigns/{id}/export` | added | none | CSV for CRM import: company, job title, step drafts; no names, emails or phones; formula cells neutralised |
| `POST /api/signals/subscribe` | added | `POST signals.smarte.pro/signals/v1/domains/subscribe` `{company_guid, company_domain}` (verified live; 409 = already subscribed). Also called automatically when an analysed company has no news | Signals: Track button |
| `POST /api/analyses/{id}/buyers/{ref}/contact` | added | `POST /v8/enrich/person` `{experienceId}` (verified live): name, work email, phones, LinkedIn. Not stored, not logged, never sent to AI; 40 per user per hour | Buyer card: Reveal contact |
| (analysis buyers step fallback) | added | `POST /v2/discover/person` with `companyId` + seniority VP/Head/Director, when the Buying Group agent fails or is empty (live on 16 Dec: Buying Group returned 500 "404 NOT_FOUND" even for the docs' own sample) | Buyer discovery |
| `POST /api/analyses/{id}/message` | added | MirrorFish buyer panel (3 AI calls in parallel) + 1 AI draft call; falls back to the SMARTe Buying Group order and a template | Buyer Discovery: Draft a first message |
| `GET /api/overview` | added | counts over stored analyses | Overview |
| `GET /api/analytics?from&until` | added | counts over stored analyses + pipeline | Reports & Analytics |
| `GET/POST /api/pipeline`, `PATCH/DELETE /api/pipeline/{domain}` | added | SQLite | Opportunity Pipeline |
| `POST /api/voice/command` | added | none for most commands; Enrich company for a spoken name; AI only when no rule matches | Speak button, Alt + V |
| `POST /api/plan/lookalikes` | added | Enrich company + technographics per seed, then Discover company | Lookalike Accounts |
| `POST /api/plan/competitors` | added | Discover company and stats with the technographics filter, 1 AI call for talking points | Competitor Customers |
| `POST /api/target/territories` | added | Discover stats | Territory Planner |
| `GET /api/alerts`, `POST /api/alerts/scan`, `/api/alerts/read` | added | Signals `news_events` per pipeline company (max 15) | Signal Alerts |
| `GET/POST /api/playbooks`, `GET /api/playbooks/{id}`, `PATCH /api/playbooks/{id}/tasks/{n}` | added | saved analysis + 1 AI call | Account Playbooks |
| `POST /api/audiences` | added | Enrich company (max 25), 1 AI call for ad copy | Ad Audiences |
| `POST /api/crm/audit`, `/api/crm/enrich`, `/api/crm/apply` | added | Enrich company for the chosen rows (max 25); audit and apply call nothing. Audit and apply accept up to 1 MB | CRM Data Quality |
| `POST /api/measure/win-loss` | added | Enrich company + technographics per deal (max 20) | Win/Loss Patterns |

## Buyer analysis job (`modules/buyers.py`)

1. **Resolve company**: SMARTe Enrich company (name, industry, size, revenue, country, funding, website).
2. **Fetch signals**: `news_events` for the last 180 days (max 20); falls back to the Account Signal API `POST /v1/account-signal`.
3. **Buying group**: SMARTe Buying Group agent `POST /v1/buying-group`. Documented fields per person: `conGUID, conJobTitle, conLevels, conFunctions, conSubFunctions, conWorkLocCountry`. No names, emails, phones or LinkedIn URLs exist in that API. Contacts can be revealed only for people found through SMARTe Discover (their experienceId goes to Enrich person). The live v8 Enrich company response nests its fields under `company`.
4. **Evaluate**: one JSON-mode AI call over the facts (max 8 candidates). Output is validated: unknown refs are dropped, enums are forced to known values, and text is length-limited.
5. **Save**: analysis to SQLite; the company is added to the pipeline (an existing card keeps its stage and notes).

SMARTe failures for credits, auth, missing key or access fail the job with a clear message. Other failures degrade the result with a warning. An AI failure still shows SMARTe's buyers, without an evaluation.

## Response shapes (observed or documented)

- `news_events` live response (observed with the team key): `{company_guid, company_domain, status, message, data: {news_events: [{id, title, description, category, url, publishedDate}]}}`. There is no total count, so the API returns `has_more` when a page is full.
- Buying Group: from https://docs.smarte.pro/docs/buying-group-agent-api (not yet called with a live key).
- Types for every route: `frontend/src/api/types.ts`.

## Requested in the brief but not supported (and how the UI handles it)

| Requested | Why not | UI |
|---|---|---|
| Named buyers, LinkedIn, email | SMARTe Buying Group returns titles only; contact data is out of scope for the hackathon | Titles, levels and functions; note "no names or contact details" |
| Multi-agent live debate | Backend makes one structured AI evaluation | "Evidence arena" sets out the stored lenses, the case for and against, and the skeptic summary, labelled "not a live debate" |
| Confidence scores | Not produced by any source; inventing them is not allowed | None shown. Lens bars show the AI's word (strong to unclear) with "not scores" |
| Opportunity value / revenue | No source | Not shown |
| Outreach sending | Hackathon rule: no real outreach | None |
| Real-time push of new signals | Signals webhooks need setup by SMARTe support | Fetch on demand |

## Demo mode

`SMARTE_MOCK=1` (local only) swaps in `DemoClient` and, when there is no AI key, `DemoLLM`, a fixed-rule stand-in whose text starts with "Demo:". Every screen shows a "synthetic data" banner, and the top bar says "Demo evaluator (not AI)". Demo results go to a separate database file.

## Why the MiroFish simulation engine is not called directly

MiroFish (localhost:5001 on a developer laptop) builds a Zep knowledge graph, generates personas and runs social-media rounds. One run takes many minutes and many LLM calls. It needs a Zep cloud key (an unapproved third party for company data), and it does not run on the team server. So the app uses the MiroFish decision pattern instead: independent judgments combined into one answer, as `modules/messaging.py` (the buyer panel), using the server's own `LLM_API_KEY`.
