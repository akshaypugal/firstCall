"""Deterministic account scoring: how well an account fits the ICP, and how hot its signals are.

No AI is used here, so the same inputs always give the same ranking and every
point can be explained to the user.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any

FIT_WEIGHT = 0.6
SIGNAL_WEIGHT = 0.4

CATEGORY_WEIGHTS = {
    "funding & ipo": 1.0,
    "growth & expansion": 0.9,
    "mergers & acquisitions": 0.8,
    "job change": 0.7,
    "new offering": 0.7,
    "partnership": 0.6,
    "layoffs": 0.4,
    "compliance": 0.3,
    "events": 0.3,
    "recognition": 0.2,
}
DEFAULT_CATEGORY_WEIGHT = 0.3


def parse_range(text: Any) -> tuple[float, float] | None:
    """'201 to 500', '201-500' or '1,000+' to (low, high)."""
    if not isinstance(text, str):
        return None
    nums = [float(n.replace(",", "")) for n in re.findall(r"\d[\d,]*", text)]
    if not nums:
        return None
    if len(nums) == 1:
        return (nums[0], float("inf")) if "+" in text or "over" in text.lower() else (nums[0], nums[0])
    return (min(nums[0], nums[1]), max(nums[0], nums[1]))


def _headcount_value(account: dict) -> float | None:
    count = account.get("employee_count")
    if isinstance(count, (int, float)) and count > 0:
        return float(count)
    rng = parse_range(account.get("employee_range"))
    if rng:
        low, high = rng
        return low if high == float("inf") else (low + high) / 2
    return None


def _includes(criteria: dict | None) -> list[str]:
    if isinstance(criteria, dict):
        return [str(v).lower() for v in criteria.get("include", [])]
    return []


def _text_match(wanted: list[str], actual: str | None) -> bool:
    if not actual:
        return False
    actual = actual.lower()
    return any(w in actual or actual in w for w in wanted)


def fit_score(account: dict, criteria: dict) -> dict:
    """Compare an account with the ICP's company filters. Unknown data is skipped, not penalised."""
    earned = 0.0
    possible = 0.0
    reasons: list[str] = []
    gaps: list[str] = []

    def component(weight: float, matched: bool | None, good: str, bad: str, unknown: str) -> None:
        nonlocal earned, possible
        if matched is None:
            gaps.append(unknown)
            return
        possible += weight
        if matched:
            earned += weight
            reasons.append(good)
        else:
            gaps.append(bad)

    # Only the broad industry filter is compared. Keyword filters were already applied by the
    # Discover search, and Enrich data carries no keywords to compare them with.
    industries = _includes(criteria.get("industry"))
    if industries:
        actual = account.get("industry")
        if actual:
            component(30, _text_match(industries, actual), f"Industry fits ({actual})", f"Industry differs ({actual})", "")
        else:
            component(30, None, "", "", "Industry unknown")

    head = criteria.get("globalHeadCount")
    if isinstance(head, dict):
        value = _headcount_value(account)
        custom = head.get("custom")
        if value is None:
            component(25, None, "", "", "Company size unknown")
        elif isinstance(custom, dict):
            ok = custom.get("min", 0) <= value <= custom.get("max", float("inf"))
            label = account.get("employee_range") or f"about {int(value):,} staff"
            component(25, ok, f"Size fits ({label})", f"Size is outside the range ({label})", "")
        else:
            labels = [str(p).lower() for p in head.get("predefined", [])]
            ok = any(lbl.replace(" to ", "-") == str(account.get("employee_range", "")).lower().replace(" to ", "-") for lbl in labels)
            component(25, ok, "Size fits", "Size is outside the range", "")

    countries = _includes(criteria.get("country"))
    if countries:
        actual = account.get("country")
        if actual:
            component(15, _text_match(countries, actual), f"Based in {actual}", f"Based in {actual}, outside the target", "")
        else:
            component(15, None, "", "", "Location unknown")

    tech = criteria.get("technographics")
    if isinstance(tech, dict):
        wanted = [str(v).lower() for key in ("product", "vendor", "category") for v in tech.get(key, [])]
        stack = account.get("technologies")
        if stack is None:
            component(20, None, "", "", "Technology data not loaded")
        else:
            blob = " ".join(f"{t.get('product','')} {t.get('vendor','')} {t.get('category','')}" for t in stack).lower()
            hit = [w for w in wanted if w in blob]
            component(20, bool(hit), f"Uses {', '.join(hit[:3])}", "None of the wanted technologies found", "")

    funding = criteria.get("totalFundingAmount")
    if isinstance(funding, dict):
        total = account.get("total_funding")
        if total is None:
            component(10, None, "", "", "Funding unknown")
        else:
            component(10, funding.get("min", 0) <= total <= funding.get("max", float("inf")), f"Funding ${total:,.0f}", "Funding is outside the range", "")

    gaps = [g for g in gaps if g]
    if possible == 0:
        return {"score": 50, "reasons": reasons, "gaps": gaps, "basis": "no comparable criteria"}
    return {"score": round(100 * earned / possible), "reasons": reasons, "gaps": gaps, "basis": "icp"}


def parse_timestamp(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    text = value.strip().replace("T", " ")
    for fmt, size in (("%Y-%m-%d %H:%M:%S", 19), ("%Y-%m-%d", 10)):
        try:
            return datetime.strptime(text[:size], fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            continue
    return None


def _recency(age_days: float) -> float:
    if age_days <= 30:
        return 1.0
    if age_days >= 180:
        return 0.0
    return 1.0 - (age_days - 30) / 150


def signal_score(signals: list[dict], now: datetime | None = None) -> dict:
    """0-100 heat from recent, high-value signals. Each signal adds to the heat with diminishing returns."""
    now = now or datetime.now(timezone.utc)
    scored: list[dict] = []
    for sig in signals:
        category = str(sig.get("category") or "").lower()
        weight = CATEGORY_WEIGHTS.get(category, DEFAULT_CATEGORY_WEIGHT)
        stamp = parse_timestamp(sig.get("timestamp"))
        age = (now - stamp).total_seconds() / 86400 if stamp else 90.0
        contribution = weight * _recency(max(age, 0)) * 0.8
        scored.append({**sig, "age_days": None if not stamp else max(int(age), 0), "contribution": round(contribution, 3)})
    scored.sort(key=lambda s: s["contribution"], reverse=True)
    remaining = 1.0
    for item in scored[:5]:
        remaining *= 1 - item["contribution"]
    recent = sum(1 for s in scored if s["age_days"] is not None and s["age_days"] <= 30)
    return {"score": round(100 * (1 - remaining)), "top": scored[:3], "recent_30d": recent, "total": len(signals)}


def tier(score: int) -> str:
    return "Hot" if score >= 70 else "Warm" if score >= 45 else "Cold"


def combine(fit: dict, signals: dict | None) -> dict:
    """signals=None means Signals could not be reached: rank on fit alone."""
    if signals is None:
        score = fit["score"]
    else:
        score = round(FIT_WEIGHT * fit["score"] + SIGNAL_WEIGHT * signals["score"])
    return {"score": score, "tier": tier(score)}
