# First Call

*The right account, every morning.*

**App URL:** http://172.20.35.32

## Team
SMARTe hackathon - Team 2  |  <Name 1 (role)>, <Name 2 (role)>  |  Team size: <1, 2 or 3>

## User
Sellers (SDRs and AEs) at B2B companies who work accounts one by one and have to decide who to contact first.

## Problem
Picking the next account to work means switching between a search tool, a data tool, a news feed and a notes document, then writing the outreach by hand. Deciding "who first, and what do I say" takes an SDR or AE a large part of every day, and most of it is copying data between tabs.

## What it does
Turns a plain-English ideal customer into a SMARTe search, then, for any company, pulls its recent buying signals and SMARTe's buying group and runs one structured AI evaluation of who is most likely to buy and why, with the evidence, the counterpoints and the signals behind each candidate. Results are saved, tracked in a pipeline and summarised in reports. From there it builds account playbooks, campaigns and ad audiences, watches the pipeline for fresh signals, cleans CRM exports and shows what won deals have in common. Every step can be started by voice.

## Demo moment
Type "US fintech, 200 to 1,000 staff", get the market size and a list of accounts, rank five of them and see the hottest one at the top with a one-line reason ("funding round opened 6 days ago"), then open its brief with the buying-committee titles and a first-touch draft.

## Modules
- Buyer discovery (Target)
  - One click runs: Enrich company, Signals, SMARTe Buying Group agent, one AI evaluation, save; the progress steps are the real job steps
  - Ranked buyers with AI-inferred role and priority, reasons, evidence, unknowns, counterpoints and linked signals
  - Evidence arena (two candidates compared lens by lens) and buying committee map, labelled as one AI evaluation, not live agents
  - When SMARTe's Buying Group agent does not answer, senior people at the company come from SMARTe Discover; "Reveal contact" looks one of them up in SMARTe Enrich (person), on demand, never saved
  - CSV export with titles, levels and functions only
- ICP builder, market sizing and account scoring (Plan, Target)
  - Describe the ideal customer in plain English, typed or spoken; AI turns it into SMARTe Discover filters you can edit
  - Market size from Discover stats, matching accounts with paging
  - Score up to 10 accounts: ICP fit from Enrich plus signal heat, with a one-line "why now"
- Voice control (every stage)
  - Speak button and Alt + V on every screen: "find US fintech companies", "analyse ibm dot com", "check my pipeline for new signals"
  - Fixed rules first, AI only when no rule matches; the answer is always one of nine allowed actions
  - Spoken replies, and a pre-call brief that can be read aloud
- Account playbooks and persona messaging (Execute, Engage)
  - The strongest signal chooses the play; each top buyer gets a message and question of their own
  - 21-day checklist with owners, saved and shared by the team
- CRM data quality and gap filling (Measure, Execute)
  - Upload a CSV (up to 500 rows): health score, missing and invalid values, duplicates
  - Fill gaps from SMARTe Enrich (up to 25 rows at a time), review every change, download the same file with only the accepted changes
- Signals and alerts (Target)
  - News events for any company domain, with date range, category filter and timeline; companies without news can be tracked in SMARTe
  - Alerts: checks every pipeline company for fresh news and ranks it by type and age
- Lookalike accounts (Plan)
  - Finds what up to 10 best customers share (industry, country, size, technology), then new companies with the same pattern
- Competitor-customer finder (Plan)
  - Companies that use a named product or vendor, their industries, and talking points for the first conversation
- Win/loss pattern finder (Measure)
  - Traits of won and lost deals from SMARTe Enrich, with counts shown; one click turns the winners into lookalikes
- Territory planner (Target)
  - Splits a market between up to 12 reps by country, region, industry or size, from Discover counts; CSV export
- Campaign builder (Execute)
  - One to three step sequence per company for its top buyer, CSV export for the CRM
- Ad audience builder (Execute)
  - Company list in LinkedIn's column layout, job titles to aim at and three ads to start from
- Pre-call brief and first message (Engage)
  - Summary, why now, talking points, questions, objections and buying-committee job titles
  - First message in three tones; the First Call panel (three AI votes) can choose who to write to
- Opportunity pipeline and reports (Execute, Measure)
  - Five-stage pipeline with drag and drop, priority and notes; KPIs and trends counted from stored analyses

Nothing in the app sends messages, publishes ads or writes to a CRM.

## Audience simulation (MiroFish)

Who is First Call for? `scripts/mirofish_audience.py` answers it in two steps and the **Audience Simulation** screen shows the result:

1. **Real market counts from SMARTe.** Discover stats for the target market, by department and seniority. These are counts only, with no people records.
2. **A 50-persona swarm simulation.** The counts set the role mix of 50 fictional personas (sales-weighted, plus 5 judges). A local [MiroFish](https://github.com/666ghj/MiroFish) engine builds a Zep knowledge graph, generates the agent profiles, simulates their reactions for a few rounds and writes a report: who adopts, who blocks, which module wins each group, and which message angle works.

Only the counts summary and the persona roles leave the machine (to MiroFish, and from there to OpenAI and Zep). No real person or contact data is sent. MiroFish runs offline on a laptop (it is too slow to run per request), and the result is saved to `src/gtm_studio/audience_sim.json`, which the server reads.

```
python scripts/mirofish_audience.py --rounds 3   # needs SMARTE_API_KEY in .env and MiroFish on localhost:5001
```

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

The React front end lives in `frontend/` and is built into `src/gtm_studio/static/mf/`, which is committed, so the server needs no Node.js. For live reload while developing, keep `scripts/dev.py` running and start `cd frontend && npm run dev`, then open http://127.0.0.1:5173. After changing it: `cd frontend && npm ci && npm run build`.

## How to test
`pytest` (back end, 293 tests) and `cd frontend && npm run typecheck`.

## Architecture
Browser (React + TypeScript + Tailwind, three.js core, Recharts, React Flow; no keys) -> Flask back end (login, CSRF, rate limits, input validation, SQLite for analyses, pipeline and jobs) -> SMARTe Discover / Enrich / Signals / Buying Group and OpenAI (server-side only). Buyer analyses run as background jobs the page polls. See `docs/INTEGRATION_MAP.md`, `docs/HLD.md` and `docs/LLD.md`.

## Security notes
- Login required on every page and endpoint except `GET /health`
- Keys only in environment variables (.env on the server, never committed)
- No names, emails or phone numbers stored or committed: "Reveal contact" shows one person's details to the signed-in user only (40 an hour), and the database holds company facts, public signal headlines, titles, AI text and pipeline notes
- Passwords are stored as salted hashes; logins are throttled; the sign-in page shows tries left and a lockout countdown, and runs only its own script (single-use CSP nonce); sessions are signed, HttpOnly and SameSite
- CSRF token and same-origin check on every state-changing request; strict Content-Security-Policy
- A CRM file uploaded for checking is read in memory and never stored; only company names and websites of the chosen rows are sent to SMARTe
- Speech is turned into text by the browser (Chrome and Edge may use their maker's speech service); the app receives only the text
- AI input from users and SMARTe data is passed as data, and AI output is validated and length-limited before use

## Known limitations
- Discover, Enrich and Signals are called as the public SMARTe documentation describes them; some field names and filter values in those docs are inconsistent, so unexpected answers show a clear message instead of data
- SMARTe Signals only returns data for accounts already tracked in SMARTe; other accounts are marked "not tracked"
- Ranking is limited to 10 accounts per run to protect credits
- Discover previews carry job titles but no names, so the brief lists titles, not people
- The `news_events` response is not in the public docs; it is parsed from the shape observed live (`data.news_events[]` with `publishedDate`), and it gives no total count, so paging shows "more" while pages are full
- Buyer roles, ranks and priorities are AI inferences from title, level and function; there is no confidence score
- Browsers allow the microphone only on HTTPS pages and on localhost, so voice does not work on the plain http:// App URL; the Speak button explains this there and accepts a typed command
- Lookalikes, win/loss, alerts and CRM filling have limits per run (10, 20, 15 and 25 companies) to protect credits
- Background jobs run inside the gunicorn worker; a restart mid-analysis marks the job failed after 5 minutes
