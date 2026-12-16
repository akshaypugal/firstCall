# MirrorFish AI (GTM Studio)

*Find the signal. Challenge the evidence. Discover the buyer.*

**App URL:** http://172.20.35.32

## Team
SMARTe hackathon - Team 2  |  <Name 1 (role)>, <Name 2 (role)>  |  Team size: <1, 2 or 3>

## User
Sellers (SDRs and AEs) at B2B companies who work accounts one by one and have to decide who to contact first.

## Problem
Picking the next account to work means switching between a search tool, a data tool, a news feed and a notes document, then writing the outreach by hand. Deciding "who first, and what do I say" takes an SDR or AE a large part of every day, and most of it is copying data between tabs.

## What it does
Turns a plain-English ideal customer into a SMARTe search, then, for any company, pulls its recent buying signals and SMARTe's buying group and runs one structured AI evaluation of who is most likely to buy and why, with the evidence, the counterpoints and the signals behind each candidate. Results are saved, tracked in a pipeline and summarised in reports. The classic ranking and pre-call brief flow is still available at `/classic`.

## Demo moment
Type "US fintech, 200 to 1,000 staff", get the market size and a list of accounts, rank five of them and see the hottest one at the top with a one-line reason ("funding round opened 6 days ago"), then open its brief with the buying-committee titles and a first-touch draft.

## Modules
- Signals intelligence (Target)
  - News events for any company domain from SMARTe Signals (`news_events`), fetched server-side
  - Date-range presets and custom range, category filter and chart, timeline grouped by month, detail drawer
- Buyer discovery (Target / Engage)
  - One click runs: Enrich company, Signals, SMARTe Buying Group agent, one AI evaluation, save; progress steps are the real job steps
  - Ranked buyers with AI-inferred role and priority, reasons, evidence, unknowns, counterpoints and linked signals
  - Titles, levels and functions only (SMARTe returns no names); CSV export
- Buyer-targeted messaging (Engage)
- Market sizing and account scoring on the Discover screen (Plan, Target)
- Campaign builder with CRM CSV export (Execute; plans only, nothing is sent)
  - Who to target: you pick a buyer, or the MirrorFish buyer panel decides: three AI panelists (budget owner, internal champion, signal timing) each vote and cite a signal; the vote count is shown
  - Why they care and which signals link to them, from the analysis and the panel
  - First-touch draft in three tones, editable, copy only; `{{first_name}}` placeholder, never sent
  - Without AI: first buyer in SMARTe's Buying Group order and a template draft
- Evidence arena and buying committee (Engage)
  - Compare two candidates lens by lens (economic, technical, champion, signal fit), case for and against, skeptic summary, evidence ledger
  - Committee map (React Flow) grouped by inferred role, with buyer-to-signal links
  - Labelled honestly as one AI evaluation, not live agents
- Opportunity pipeline and reports (Execute / Measure)
  - Five-stage pipeline stored on the server; drag and drop, priority, notes
  - Overview KPIs, signal and buyer analytics, analysis history and export, all counted from stored analyses
- ICP builder (Plan)
  - Describe the ideal customer in plain English; AI turns it into SMARTe Discover filters
  - Edit the filters as JSON; unsupported fields are ignored and reported
  - Market size (companies and people) from SMARTe Discover stats
  - Matching accounts list with paging and selection
- Account ranking (Target)
  - ICP fit score from SMARTe Enrich, compared with the ICP filters
  - Buying-signal heat score from SMARTe Signals (recency and category weighted)
  - One-line "why now" per account (AI-written, with a template fallback)
  - Clear handling of accounts with no signals and of Signals being down
- Pre-call brief (Engage)
  - Account summary, why now, talking points, discovery questions and likely objections
  - Buying-committee job titles from SMARTe Discover (titles only, no names or contact data)
  - First-touch draft with friendly, direct or formal tone and regenerate
  - Copy button; nothing is ever sent

## How to run
The app is a Flask service run by gunicorn under systemd on the team server (Ubuntu 24.04), at the App URL above on port 80.

First time on the server:
1. `git clone <this repo> ~/gtm-studio` and `cd ~/gtm-studio`.
2. Create the login hash: `python3 scripts/create_user.py judge` (it asks for a password and prints an `APP_USERS="judge=..."` line). Use `;` between several users.
3. Create `.env` in the repo folder (never commit it), with these names filled in:
   ```
   SMARTE_API_KEY=...
   SMARTE_SIGNALS_API_KEY=...   # key for signals.smarte.pro; falls back to SMARTE_API_KEY
   LLM_API_KEY=...
   APP_LOGIN_SECRET=<random string, 32+ characters>
   APP_USERS="judge=<hash from step 2>"
   PORT=80
   ```
   Optional: `LLM_MODEL`, `SMARTE_BASE_URL`, `GTM_DATA_DIR` (SQLite folder, default `data/`), `COOKIE_SECURE=1` (only when served over HTTPS).
4. `bash deploy/deploy.sh --install-service`

Every deploy after that: `git push` to `main`, then on the server `bash deploy/deploy.sh`. It pulls `main`, installs dependencies, restarts the service and checks `GET /health`.

### Run with Docker
An alternative to the systemd service: `backend` (Flask and gunicorn) and `frontend` (nginx with the React build, forwarding everything else to the back end). Needs Docker with Compose v2.

1. `cp .env.example .env.docker` and fill in `SMARTE_API_KEY`, `LLM_API_KEY` and `APP_LOGIN_SECRET`. Never commit it. On Linux, uid 1000 must be able to read it.
2. `docker compose build`, then create a login: `docker compose run --rm --no-deps backend python scripts/create_user.py judge`. Put the printed `APP_USERS="..."` line in `.env.docker`, replacing the empty one.
3. `docker compose up -d`, then open http://localhost:8080. Use another port with `WEB_PORT=80 docker compose up -d`.

Use `.env.docker`, not `.env`: Compose reads `.env` itself and would print parts of the password hash in warnings. Set `COOKIE_SECURE=1` when the app is served over HTTPS. Analyses and the pipeline live in the `data` volume; `docker compose down -v` deletes them. After pulling new code: `docker compose up -d --build`.

Local development uses clearly labelled demo data: `python scripts/dev.py`, then open http://127.0.0.1:8765. Never set `SMARTE_MOCK` on the real server.

The React front end lives in `frontend/` and is built into `src/gtm_studio/static/mf/`, which is committed, so the server needs no Node.js. After changing it: `cd frontend && npm ci && npm run build`.

## How to test
`pytest` (back end, 145 tests) and `cd frontend && npm run typecheck`.

## Architecture
Browser (React + TypeScript + Tailwind, three.js core, Recharts, React Flow; no keys) -> Flask back end (login, CSRF, rate limits, input validation, SQLite for analyses, pipeline and jobs) -> SMARTe Discover / Enrich / Signals / Buying Group and OpenAI (server-side only). Buyer analyses run as background jobs the page polls. See `docs/INTEGRATION_MAP.md`, `docs/HLD.md` and `docs/LLD.md`.

## Security notes
- Login required on every page and endpoint except `GET /health`
- Keys only in environment variables (.env on the server, never committed)
- No contact data stored or committed: the buying group gives job titles only, and the database holds company facts, public signal headlines, titles, AI text and pipeline notes
- Passwords are stored as salted hashes; logins are throttled; sessions are signed, HttpOnly and SameSite
- CSRF token and same-origin check on every state-changing request; strict Content-Security-Policy
- AI input from users and SMARTe data is passed as data, and AI output is validated and length-limited before use

## Known limitations
- Discover, Enrich and Signals are called as the public SMARTe documentation describes them; some field names and filter values in those docs are inconsistent, so unexpected answers show a clear message instead of data
- SMARTe Signals only returns data for accounts already tracked in SMARTe; other accounts are marked "not tracked"
- Ranking is limited to 10 accounts per run to protect credits
- Discover previews carry job titles but no names, so the brief lists titles, not people
- The `news_events` response is not in the public docs; it is parsed from the shape observed live (`data.news_events[]` with `publishedDate`), and it gives no total count, so paging shows "more" while pages are full
- Buyer roles, ranks and priorities are AI inferences from title, level and function; there is no confidence score
- Background jobs run inside the gunicorn worker; a restart mid-analysis marks the job failed after 5 minutes
