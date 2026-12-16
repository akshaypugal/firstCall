"""Dashboard and analytics numbers, computed only from analyses stored in the database.

Nothing here is estimated or invented: every figure is a count or a grouping of stored
SMARTe results and stored AI evaluations. Fields SMARTe does not give (names, scores,
opportunity values) never appear.
"""
from __future__ import annotations

from collections import Counter
from datetime import date, datetime, timedelta, timezone

from .store import PRIORITIES, STAGES, Store


def _sorted_counts(counter: Counter, limit: int | None = None) -> list[dict]:
    rows = [{"label": k, "count": v} for k, v in counter.most_common(limit)]
    return rows


def _day(value) -> str | None:
    if isinstance(value, str) and len(value) >= 10 and value[4] == "-" and value[7] == "-":
        return value[:10]
    return None


def _company_label(p: dict) -> str:
    return (p.get("company") or {}).get("name") or p["domain"]


def overview(store: Store) -> dict:
    latest = store.latest_payloads()
    history = store.list_analyses(limit=8)
    signals_total = sum(len(p.get("signals", [])) for p in latest)
    buyers_total = sum(len(p.get("buyers", [])) for p in latest)
    high = [p for p in latest if any((b.get("ai") or {}).get("priority") == "high" for b in p.get("buyers", []))]

    recent_signals = []
    for p in latest:
        influenced = Counter(ref for b in p.get("buyers", []) for ref in ((b.get("ai") or {}).get("supporting_signals") or []))
        for s in p.get("signals", []):
            recent_signals.append({
                "company": _company_label(p), "domain": p["domain"], "analysis_id": p["id"], "ref": s["ref"], "title": s["title"],
                "category": s.get("category"), "found_at": s.get("found_at"), "description": s.get("description"),
                "linked_buyers": influenced.get(s["ref"], 0), "ai_linked": bool(p.get("ai", {}).get("used")),
            })
    recent_signals.sort(key=lambda s: s["found_at"] or "", reverse=True)

    opportunities = []
    for p in latest:
        buyers = p.get("buyers", [])
        top = next((b for b in buyers if b.get("ai") and b["ai"]["rank"] == 1), None)
        opportunities.append({
            "analysis_id": p["id"], "domain": p["domain"], "company": _company_label(p), "signals": len(p.get("signals", [])),
            "buyers": len(buyers), "high_priority_buyers": sum(1 for b in buyers if (b.get("ai") or {}).get("priority") == "high"),
            "top_buyer_title": top["title"] if top else None, "ai_summary": (p.get("ai") or {}).get("summary"), "ai_used": bool((p.get("ai") or {}).get("used")),
        })
    opportunities.sort(key=lambda o: (o["high_priority_buyers"], o["signals"], o["buyers"]), reverse=True)

    network = []
    for p in latest[:10]:
        network.append({
            "domain": p["domain"], "name": _company_label(p), "analysis_id": p["id"],
            "signals": [{"ref": s["ref"], "title": s["title"], "category": s.get("category"), "found_at": s.get("found_at")} for s in p.get("signals", [])[:8]],
            "buyers": [{"ref": b["ref"], "title": b.get("title"), "priority": (b.get("ai") or {}).get("priority"), "signals": (b.get("ai") or {}).get("supporting_signals", []),
                        "role": (b.get("ai") or {}).get("role")} for b in p.get("buyers", [])[:10]],
        })

    return {
        "kpis": {
            "companies_analysed": len(latest), "signals_detected": signals_total, "buyers_identified": buyers_total,
            "high_priority_opportunities": len(high), "analyses_run": len(store.list_analyses(limit=100000)),
            "last_analysis_at": history[0]["created_at"] if history else None,
        },
        "recent_signals": recent_signals[:8],
        "top_opportunities": opportunities[:6],
        "recent_activity": history,
        "network": network,
        "pipeline": {stage: sum(1 for c in store.list_pipeline() if c["stage"] == stage) for stage in STAGES},
    }


def analytics(store: Store, since: str | None = None, until: str | None = None) -> dict:
    latest = store.latest_payloads(since, until)
    categories, levels, roles, priorities, functions, countries = Counter(), Counter(), Counter(), Counter(), Counter(), Counter()
    signal_days: Counter = Counter()
    for p in latest:
        for s in p.get("signals", []):
            categories[s.get("category") or "Uncategorised"] += 1
            day = _day(s.get("found_at"))
            if day:
                signal_days[day] += 1
        for b in p.get("buyers", []):
            levels[b.get("level") or "Not provided"] += 1
            functions[b.get("function") or "Not provided"] += 1
            countries[b.get("country") or "Not provided"] += 1
            ai = b.get("ai")
            if ai:
                roles[ai["role"].replace("_", " ")] += 1
                priorities[ai["priority"]] += 1

    history = store.list_analyses(limit=200, since=since, until=until)
    runs_by_day: Counter = Counter(h["created_at"][:10] for h in history)
    pipeline = store.list_pipeline()
    stage_counts = Counter(c["stage"] for c in pipeline)
    priority_counts = Counter(c["priority"] for c in pipeline)
    return {
        "companies": len(latest),
        "signal_categories": _sorted_counts(categories),
        "signal_trend": [{"date": d, "count": signal_days[d]} for d in sorted(signal_days)],
        "analysis_trend": [{"date": d, "count": runs_by_day[d]} for d in sorted(runs_by_day)],
        "buyer_levels": _sorted_counts(levels),
        "buyer_functions": _sorted_counts(functions),
        "buyer_countries": _sorted_counts(countries, 8),
        "buyer_roles": _sorted_counts(roles),
        "buyer_priorities": [{"label": p, "count": priorities.get(p, 0)} for p in PRIORITIES],
        "opportunity_distribution": [{"label": s, "count": stage_counts.get(s, 0)} for s in STAGES],
        "pipeline_priorities": [{"label": p, "count": priority_counts.get(p, 0)} for p in PRIORITIES],
        "history": history,
        "notes": {"roles_and_priorities_are_ai_inferred": True},
    }
