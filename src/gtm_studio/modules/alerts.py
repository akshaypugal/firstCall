"""Target: signal alerts for the companies in the pipeline.

A scan asks SMARTe Signals for recent news on each pipeline company, keeps what was not seen before
and ranks it with the same category and recency weights as account scoring. No AI is used.
"""
from __future__ import annotations

import hashlib
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

from ..errors import AppError, from_smarte
from ..scoring import signal_score
from ..smarte import SmarteError

MAX_WATCHED = 15
DAYS = 45
WHY = {
    "funding & ipo": "New money often means new projects and new budget owners.",
    "growth & expansion": "Growth puts strain on existing tools and processes.",
    "mergers & acquisitions": "Two companies now have to agree on one set of tools.",
    "job change": "New leaders often review suppliers in their first months.",
    "new offering": "A launch needs new customers, so sales and marketing are under pressure.",
    "partnership": "A partnership shows where they are investing.",
    "layoffs": "Costs are under pressure: lead with savings, and be tactful.",
}


def scan(smarte, store) -> dict:
    cards = store.list_pipeline()
    if not cards:
        raise AppError("empty_pipeline", "Add companies to the pipeline first. Alerts watch the companies in it.", 422)
    watched = cards[:MAX_WATCHED]
    today = date.today()

    def one(card: dict):
        try:
            return card, smarte.news_events(card["domain"], (today - timedelta(days=DAYS)).isoformat(), today.isoformat(), 1, 10)["events"], None
        except SmarteError as exc:
            # "No data" is an ordinary answer for a quiet company, not a failed check.
            return card, [], None if exc.kind == "no_data" else exc

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(one, watched))
    errors = [e for _, _, e in results if e]
    if len(errors) == len(results):
        raise from_smarte(errors[0]) from errors[0]

    fresh = 0
    for card, events, _ in results:
        for ev in events:
            heat = signal_score([{"category": ev.get("category"), "timestamp": ev.get("found_at")}])["score"]
            key = hashlib.sha256(f"{card['domain']}|{ev.get('id') or ev['title']}".encode()).hexdigest()[:16]
            fresh += store.add_alert({
                "id": key, "domain": card["domain"], "company": card["company_name"] or card["domain"], "title": ev["title"], "category": ev.get("category"),
                "found_at": ev.get("found_at"), "url": ev.get("url"), "heat": heat, "priority": "high" if heat >= 60 else "medium" if heat >= 35 else "low",
                "why": WHY.get(str(ev.get("category") or "").lower(), "A public change worth a closer look."),
            })
    warnings = [f"{len(errors)} of {len(results)} companies could not be checked: {from_smarte(errors[0]).message}"] if errors else []
    if len(cards) > MAX_WATCHED:
        warnings.append(f"Only the {MAX_WATCHED} most recently updated pipeline companies are watched, to protect SMARTe credits.")
    return {"checked": len(results) - len(errors), "new": fresh, "warnings": warnings}
