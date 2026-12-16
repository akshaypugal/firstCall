## Tools used
- Claude Code (Claude desktop app): planning, code, tests, browser check of the running app
- SMARTe public API documentation (docs.smarte.pro) read by AI to design the client
- No real contact data was pasted into any tool.

## Key moments (5 to 8)
### 1. Planning
- What we asked: read the hackathon brief PDF and the SMARTe Discover, Enrich and Signals docs, then say which APIs are needed.
- What AI gave us: a written analysis of the rules, scoring, gates and API shapes, including doc inconsistencies (two header names, two error formats, Signals only for tracked accounts).
- What we did with it, and why: chose three connected modules (Plan, Target, Engage) so one demo flows through all three APIs instead of building many thin modules.
- Raw conversation: raw/01-planning.md (export before the deadline)

### 2. Build
- What we asked: build a production-grade GTM Studio from the brief.
- What AI gave us: a Flask back end with login, CSRF, rate limits and security headers; SMARTe and OpenAI clients with timeouts, retries and clear errors; a filter sanitiser; deterministic scoring; three modules; a plain JavaScript front end.
- What we did with it, and why: kept scoring deterministic so rankings are explainable; AI only writes text and filters, and its output is validated.
- Raw conversation: raw/02-build.md (export before the deadline)

### 3. Testing
- What we asked: write tests that mock SMARTe and OpenAI but not our own logic, with edge cases.
- What AI gave us: 90+ tests covering login, CSRF, rate limits, empty input, API failures, no results and prompt injection.
- What we did with it, and why: ran them locally (CI runs them on every push); the browser check of the running app then found a scoring bug that unit tests had not caught (see below).
- Raw conversation: raw/03-testing.md (export before the deadline)

### 4. Debugging
- What we asked: run the app locally on demo data and walk through all three modules.
- What AI gave us: the working flow, plus the observation that "fintech" keyword filters made every account look like an industry mismatch.
- What we did with it, and why: only the broad industry filter is compared with Enrich data now; a regression test was added.
- Raw conversation: raw/04-debugging.md (export before the deadline)

### 5. Review and bug fixes
- What we asked: review the whole project against the brief, run it, then fix what was found.
- What AI gave us: a list of bugs found by running the app, such as a sign-in form that expired when the browser asked for its icon, and an unstyled page after a build tool update.
- What we did with it, and why: fixed each one with a regression test, because they would have shown up in the demo.
- Raw conversation: raw/05-review-and-build-out.md (export before the deadline)

### 6. Build-out
- What we asked: add the brief's example modules that were missing, and a microphone so nobody has to type.
- What AI gave us: lookalikes, competitor customers, territories, alerts, playbooks, ad audiences, CRM data quality, win/loss patterns and voice commands, with tests.
- What we did with it, and why: rankings, splits and scores stay fixed arithmetic; AI only writes text or reads a sentence the rules did not match. Contact details are looked up one person at a time, only when a user asks, and are never saved.
- Raw conversation: raw/05-review-and-build-out.md (export before the deadline)

### 7. Sign-in page and theme
- What we asked: an interactive, animated sign-in page with validation and dialogs, and a new theme for the whole app based on a reference design we chose.
- What AI gave us: a 3D scene drawn in code, live field checks, a lockout countdown, and an oxblood, cream and gold theme.
- What we did with it, and why: took the reference's style only, not its photos or brand. Chart colours were checked with a script for colour-blind readers, and bars that already have names use one colour. We then renamed the app from MirrorFish AI to First Call, because the new name says what it does, and kept one microphone (the Speak button) instead of one in every field.
- Raw conversation: raw/05-review-and-build-out.md (export before the deadline)

## AI mistakes we caught
- First scoring version compared keyword filters with the account's industry text and scored good fits as mismatches. Caught by looking at real output in the browser, fixed and covered by a test.
- The PDF text of the supplied tests.yml is clipped in two lines; the AI reconstructed them, which is why the file must be replaced with the official one.

## Testing with AI
Tests were generated with AI, then reviewed for real assertions (no `assert True`, no status-code-only checks) and run. Failure paths are tagged with `edge`.

## Security review with AI
Reviewed for: auth on every route, CSRF and origin checks, login throttling, secrets only in the environment, no keys in the browser, output escaping (textContent only), CSP, input limits, and prompt-injection handling (user and SMARTe text sent as data, AI output validated).
