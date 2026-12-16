"""Find the audience for MirrorFish AI with SMARTe data, then simulate it with a local MiroFish engine.

1. SMARTe summary: Discover stats (counts only, no people) for the target market, by department and seniority.
2. Seed: 50 fictional personas whose role mix follows those counts (no names, no contact data).
3. MiroFish (local, its own OpenAI + Zep keys): ontology -> Zep graph -> 50 persona profiles -> short
   simulation -> report.
4. The result is written to src/gtm_studio/audience_sim.json, which the app shows on the Audience screen.

Only the summary and the persona roles leave this machine (to MiroFish, and from there to OpenAI and Zep).

Run:  python scripts/mirofish_audience.py --rounds 3
      (needs SMARTE_API_KEY in .env and the MiroFish backend on http://localhost:5001)
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

OUT = ROOT / "src" / "gtm_studio" / "audience_sim.json"
WORK = ROOT / "data" / "mirofish"
PERSONAS = 50
FIXED = [  # people who decide this product's fate at the hackathon, kept small
    ("SMARTe product lead (judge)", "a specific user and problem, connected modules, honest data"),
    ("SMARTe engineering lead (judge)", "correct SMARTe API use, code quality, security gates"),
    ("CRO / sales leadership judge", "would my sellers use this on Monday?"),
    ("RevOps head (judge)", "repeatable logic, no made-up scores, CRM fit"),
    ("Product Day panel member", "a clear five-minute story with a live demo"),
]
GTM_DEPTS = ["sales", "marketing", "top management", "operations and related", "information technology", "finance/banking/insurance"]
LEVELS = ["founder/cxo", "vp", "director", "manager", "below manager"]
TITLES = {
    "sales": {"founder/cxo": "Chief Revenue Officer", "vp": "VP of Sales", "director": "Director of Sales Development", "manager": "Sales Manager", "below manager": "Account Executive / SDR"},
    "marketing": {"founder/cxo": "Chief Marketing Officer", "vp": "VP of Demand Generation", "director": "Director of ABM", "manager": "Marketing Operations Manager", "below manager": "Demand Gen Specialist"},
    "top management": {"founder/cxo": "CEO / Founder", "vp": "SVP Strategy", "director": "Chief of Staff", "manager": "General Manager", "below manager": "Business Analyst"},
    "operations and related": {"founder/cxo": "COO", "vp": "VP of Revenue Operations", "director": "Director of Sales Operations", "manager": "RevOps Manager", "below manager": "Sales Ops Analyst"},
    "information technology": {"founder/cxo": "CIO / CTO", "vp": "VP of IT", "director": "Director of Data Engineering", "manager": "CRM Admin Manager", "below manager": "Salesforce Administrator"},
    "finance/banking/insurance": {"founder/cxo": "CFO", "vp": "VP of Finance", "director": "Director of FP&A", "manager": "Procurement Manager", "below manager": "Financial Analyst"},
}
CARES = {
    "founder/cxo": "pipeline growth, cost, risk; decides the budget",
    "vp": "team quota, forecast accuracy, tools the team will actually adopt",
    "director": "process, playbooks, measurable lift; often runs the evaluation",
    "manager": "day-to-day workflow, data quality, time saved per rep",
    "below manager": "finding the right person fast and a reason to reach out today",
}


def smarte_summary(country: str) -> dict:
    """Counts only (Discover stats). No person records are requested or returned."""
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
    from gtm_studio.smarte import SmarteClient

    client = SmarteClient(os.environ.get("SMARTE_API_KEY", ""), os.environ.get("SMARTE_BASE_URL") or "https://api.smarte.pro")
    company = {"country": {"include": [country]}}

    def counts(agg: str) -> dict:
        stats = client.discover_stats(company, None, [agg])
        rows = {r["label"].rsplit(" / ", 1)[0]: r["count"] for r in stats["breakdown"] if r["label"].endswith("personCount")}
        return {"companies": stats["companies"], "persons": stats["persons"], "rows": rows}

    dept, level = counts("department"), counts("seniorityLevel")
    assumptions = []
    for d in GTM_DEPTS:
        if not dept["rows"].get(d):
            dept["rows"][d] = int(dept["rows"].get("sales", 0) * 0.4)
            assumptions.append(f"SMARTe's top department breakdown had no '{d}' row; it is weighted at 40% of sales (an assumption, not a SMARTe count).")
    return {"assumptions": assumptions, "country": country, "companies": dept["companies"], "persons": dept["persons"],
            "by_department": {d: dept["rows"].get(d, 0) for d in GTM_DEPTS},
            "by_seniority": {lvl: level["rows"].get(lvl, 0) for lvl in LEVELS},
            "source": "SMARTe Discover stats (counts only)", "at": datetime.now(timezone.utc).isoformat(timespec="seconds")}


def allocate(weights: dict, total: int) -> dict:
    """Largest-remainder split of `total` seats by weight, at least 1 seat for any non-zero weight."""
    s = sum(weights.values()) or 1
    raw = {k: total * v / s for k, v in weights.items() if v}
    seats = {k: max(1, int(x)) for k, x in raw.items()}
    for k in sorted(raw, key=lambda k: raw[k] - int(raw[k]), reverse=True):
        if sum(seats.values()) >= total:
            break
        seats[k] += 1
    while sum(seats.values()) > total:
        k = max(seats, key=seats.get)
        seats[k] -= 1
    return seats


def personas(summary: dict) -> list[dict]:
    market = PERSONAS - len(FIXED)
    # GTM tools are bought by sales first: weight sales and marketing up against their raw headcount share.
    boost = {"sales": 3.0, "marketing": 2.5, "operations and related": 1.5, "top management": 1.0, "information technology": 0.6, "finance/banking/insurance": 0.5}
    dept_seats = allocate({d: summary["by_department"][d] * boost[d] for d in GTM_DEPTS}, market)
    level_w = {lvl: summary["by_seniority"][lvl] for lvl in LEVELS}
    out = [{"role": r, "group": "Hackathon judges", "cares": c, "basis": "fixed"} for r, c in FIXED]
    for dept, n in dept_seats.items():
        for lvl, k in allocate(level_w, n).items():
            for i in range(k):
                out.append({"role": TITLES[dept][lvl] + (f" #{i + 1}" if k > 1 else ""), "group": dept, "level": lvl, "cares": CARES[lvl], "basis": "SMARTe counts"})
    return out[:PERSONAS]


PRODUCT = """MirrorFish AI (GTM Studio): a web app for account-based sellers built on SMARTe Discover, Enrich and Signals plus AI.
Plan: plain-English ICP -> SMARTe filters, market size. Target: account scoring (ICP fit + signal heat), buying signals,
buyer discovery at a company. Engage: an AI buyer panel picks which buyer to target and which signal links to them, then drafts a
first message; contact details on demand. Execute: pipeline and campaign plans with a CRM CSV export (nothing is sent).
Measure: dashboard and reports. No made-up scores; every number comes from SMARTe or is labelled."""


def seed_text(summary: dict, people: list[dict]) -> str:
    lines = ["# MirrorFish AI: 50-person target audience", "", PRODUCT, "",
             f"Market summary from SMARTe Discover (counts only, {summary['country']}): {summary['companies']:,} companies, {summary['persons']:,} people.",
             "People by department: " + ", ".join(f"{d} {n:,}" for d, n in summary["by_department"].items()) + ".",
             "People by seniority: " + ", ".join(f"{lvl} {n:,}" for lvl, n in summary["by_seniority"].items()) + ".", "",
             "Each entry below is ONE distinct individual persona (a person with a job role), not a company or an organisation.", ""]
    for i, p in enumerate(people, start=1):
        lines += [f"### Persona {i}: {p['role']}", f"Group: {p['group']}. Cares about: {p['cares']}.", ""]
    return "\n".join(lines)


REQUIREMENT = ("Simulate how each of the 50 individual personas reacts to MirrorFish AI. Predict which roles would adopt it and which "
               "would block it, which module wins each group (ICP and market size, account scoring, buyer panel and message, campaigns "
               "and CRM export, reports), the main objections, who would pay for it, and which first message angle works best per role.")


class MiroFish:
    def __init__(self, base: str):
        self.base = base.rstrip("/")

    def call(self, method: str, path: str, body=None, files=None, form=None, timeout=600):
        url = f"{self.base}/api{path}"
        headers, data = {"Accept-Language": "en"}, None  # MiroFish writes reports in Chinese unless asked for English
        if files:
            boundary = uuid.uuid4().hex
            parts = []
            for k, v in (form or {}).items():
                parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
            for name, content in files:
                parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="files"; filename="{name}"\r\nContent-Type: text/markdown\r\n\r\n'.encode() + content + b"\r\n")
            data = b"".join(parts) + f"--{boundary}--\r\n".encode()
            headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
        elif body is not None:
            data, headers["Content-Type"] = json.dumps(body).encode(), "application/json"
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                out = json.loads(resp.read().decode("utf-8") or "{}")
        except urllib.error.HTTPError as exc:
            raise SystemExit(f"MiroFish {method} {path} -> HTTP {exc.code}: {exc.read()[:300]!r}")
        if isinstance(out, dict) and out.get("success") is False:
            raise SystemExit(f"MiroFish {method} {path} failed: {str(out.get('error'))[:300]}")
        return out.get("data", out) if isinstance(out, dict) else out

    def wait(self, poll, label: str, done, timeout=3600):
        end = time.time() + timeout
        last = None
        while time.time() < end:
            st = poll()
            msg = f"{st.get('status')} {st.get('progress', '')} {str(st.get('message', ''))[:90]}"
            if msg != last:
                print(f"  [{label}] {msg}", flush=True)
                last = msg
            if done(st):
                return st
            if str(st.get("status")).lower() in ("failed", "error"):
                raise SystemExit(f"MiroFish {label} failed: {st}")
            time.sleep(5)
        raise SystemExit(f"MiroFish {label} timed out")


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("--country", default="United States")
    ap.add_argument("--rounds", type=int, default=3)
    ap.add_argument("--mirofish", default=os.environ.get("MIROFISH_URL", "http://localhost:5001"))
    ap.add_argument("--resume", help="simulation id of a finished run: skip to the report")
    a = ap.parse_args()
    WORK.mkdir(parents=True, exist_ok=True)
    mf = MiroFish(a.mirofish)
    started = time.time()

    print("1/6 SMARTe summary (Discover stats, counts only)", flush=True)
    summary = smarte_summary(a.country)
    people = personas(summary)
    seed = seed_text(summary, people)
    (WORK / "seed.md").write_text(seed, encoding="utf-8")
    print(f"  {summary['persons']:,} people / {summary['companies']:,} companies -> {len(people)} personas", flush=True)
    if a.resume:
        sid = a.resume
        pid = mf.call("GET", f"/simulation/{sid}").get("project_id")
        profiles = mf.call("GET", f"/simulation/{sid}/profiles")
        return finish(mf, a, sid, pid, profiles, summary, people, started)

    print("2/6 ontology", flush=True)
    p = mf.call("POST", "/graph/ontology/generate", files=[("mirrorfish-audience.md", seed.encode("utf-8"))],
                form={"simulation_requirement": REQUIREMENT, "project_name": "MirrorFish AI audience (50)"})
    pid = p["project_id"]
    print("3/6 Zep graph", flush=True)
    t = mf.call("POST", "/graph/build", {"project_id": pid})
    mf.wait(lambda: mf.call("GET", f"/graph/task/{t['task_id']}"), "graph", lambda s: str(s.get("status")).lower() in ("completed", "success", "done"))
    print("4/6 50 persona profiles", flush=True)
    sid = mf.call("POST", "/simulation/create", {"project_id": pid})["simulation_id"]
    pr = mf.call("POST", "/simulation/prepare", {"simulation_id": sid})
    if not pr.get("already_prepared"):
        mf.wait(lambda: mf.call("POST", "/simulation/prepare/status", {"task_id": pr["task_id"], "simulation_id": sid}), "prepare",
                lambda s: str(s.get("status")).lower() in ("completed", "ready") or s.get("already_prepared"))
    profiles = mf.call("GET", f"/simulation/{sid}/profiles")
    print(f"5/6 simulate {a.rounds} rounds", flush=True)
    mf.call("POST", "/simulation/start", {"simulation_id": sid, "max_rounds": a.rounds})
    mf.wait(lambda: mf.call("GET", f"/simulation/{sid}/run-status"), "simulation",
            lambda s: s.get("runner_status") == "completed" or (s.get("twitter_completed") and s.get("reddit_completed"))
            or (s.get("runner_status") in ("stopped", "idle") and (s.get("current_round") or 0) > 0), 5400)
    return finish(mf, a, sid, pid, profiles, summary, people, started)


def finish(mf, a, sid, pid, profiles, summary, people, started) -> None:
    print("6/6 report", flush=True)
    # The runner stays alive for interviews after the last round; close it so the run reaches a final state.
    if mf.call("GET", f"/simulation/{sid}/run-status").get("runner_status") != "completed":
        mf.call("POST", "/simulation/close-env", {"simulation_id": sid, "timeout": 30})
        mf.wait(lambda: mf.call("GET", f"/simulation/{sid}/run-status"), "close", lambda s: s.get("runner_status") in ("completed", "stopped"), 300)
    rep = mf.call("POST", "/report/generate", {"simulation_id": sid, "force_regenerate": True})
    st = mf.wait(lambda: mf.call("POST", "/report/generate/status", {"task_id": rep.get("task_id"), "simulation_id": sid}), "report",
                 lambda s: str(s.get("status")).lower() == "completed", 3600)
    report = mf.call("GET", f"/report/by-simulation/{sid}")

    def slim(pf: dict) -> dict:
        # Keep fields readable in English: drop any text the engine wrote in another script (e.g. Chinese).
        keep = {k: pf.get(k) for k in ("username", "name", "bio", "persona", "profession", "interested_topics", "mbti", "age") if pf.get(k) is not None}
        return {k: v for k, v in keep.items() if not any("\u4e00" <= ch <= "\u9fff" for ch in str(v))}

    plist = profiles.get("profiles") if isinstance(profiles, dict) else profiles
    out = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "minutes": round((time.time() - started) / 60, 1),
           "engine": "MiroFish (local), OpenAI + Zep", "rounds": a.rounds, "project_id": pid, "simulation_id": sid,
           "smarte_summary": summary, "seed_personas": people, "requirement": REQUIREMENT,
           "profiles": [slim(x) for x in (plist or [])][:PERSONAS],
           "report": {"report_id": report.get("report_id") or st.get("report_id"), "title": report.get("title"),
                      "markdown": (report.get("markdown_content") or report.get("content") or "")[:60000]}}
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"done in {out['minutes']} min -> {OUT.relative_to(ROOT)}", flush=True)


if __name__ == "__main__":
    main()
