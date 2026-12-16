"""Turns untrusted filter objects (from the AI model or the user's edits) into valid Discover filters.

Only allow-listed fields survive, values are length- and count-limited, and every
dropped field is reported back so the user can see what was ignored.
"""
from __future__ import annotations

import re
from typing import Any

MAX_VALUES = 10
MAX_TEXT = 80

# Fields that take {"include": [...], "exclude": [...]}.
COMPANY_LIST_FIELDS = (
    "industry", "country", "state", "city", "region", "metroArea", "postalCode",
    "companyKeywords", "naics", "sic", "lastFundingRound",
)
PERSON_LIST_FIELDS = ("seniorityLevel", "department", "subDepartment", "workCountry", "workState", "workCity")
MIN_MAX_FIELDS = ("totalFundingAmount", "totalFundingRounds")
YES_NO_FIELDS = ("multiNationalCompany", "isSubsidiary")

COUNTRY_ALIASES = {
    "us": "United States", "usa": "United States", "u.s.": "United States", "u.s.a.": "United States",
    "united states": "United States", "america": "United States", "uk": "United Kingdom",
    "u.k.": "United Kingdom", "united kingdom": "United Kingdom", "britain": "United Kingdom",
    "germany": "Germany", "france": "France", "india": "India", "canada": "Canada",
    "australia": "Australia", "netherlands": "Netherlands", "spain": "Spain", "italy": "Italy",
    "singapore": "Singapore", "ireland": "Ireland", "brazil": "Brazil", "japan": "Japan",
    "sweden": "Sweden", "switzerland": "Switzerland", "mexico": "Mexico",
}


def _text(value: Any) -> str | None:
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        value = str(value)
    if not isinstance(value, str):
        return None
    value = re.sub(r"\s+", " ", value).strip()
    return value[:MAX_TEXT] if value else None


def _string_list(value: Any) -> list[str]:
    if isinstance(value, str):
        value = [part for part in value.split(",")]
    if not isinstance(value, list):
        return []
    out: list[str] = []
    for item in value:
        text = _text(item)
        if text and text not in out:
            out.append(text)
        if len(out) >= MAX_VALUES:
            break
    return out


def _include_exclude(value: Any) -> dict | None:
    if isinstance(value, dict):
        include = _string_list(value.get("include"))
        exclude = _string_list(value.get("exclude"))
    else:
        include, exclude = _string_list(value), []
    if not include and not exclude:
        return None
    out: dict[str, list[str]] = {}
    if include:
        out["include"] = include
    if exclude:
        out["exclude"] = exclude
    return out


def _int(value: Any, low: int, high: int) -> int | None:
    if isinstance(value, bool):
        return None
    try:
        number = int(float(str(value).replace(",", "")))
    except (TypeError, ValueError):
        return None
    return number if low <= number <= high else None


def _min_max(value: Any, high: int = 10_000_000_000) -> dict | None:
    """Both bounds are always sent because SMARTe treats a missing bound as 0."""
    if not isinstance(value, dict):
        return None
    low = _int(value.get("min"), 0, high)
    top = _int(value.get("max"), 0, high)
    if low is None and top is None:
        return None
    low = 0 if low is None else low
    top = high if top is None else top
    if low > top:
        low, top = top, low
    return {"min": low, "max": top}


def _sized(value: Any, high: int) -> dict | None:
    """Head count or revenue: either a custom range or a list of predefined range labels."""
    if not isinstance(value, dict):
        return None
    out: dict[str, Any] = {}
    custom = _min_max(value.get("custom") if "custom" in value else value, high)
    if custom:
        out["custom"] = custom
    predefined = _string_list(value.get("predefined"))
    if predefined and not custom:
        out["predefined"] = predefined
    return out or None


def sanitize_company_filters(raw: Any) -> tuple[dict, list[str]]:
    clean: dict[str, Any] = {}
    dropped: list[str] = []
    if not isinstance(raw, dict):
        return clean, ["companyFilters"] if raw else []
    for key, value in raw.items():
        result: Any = None
        if key in COMPANY_LIST_FIELDS:
            result = _include_exclude(value)
            if key == "country" and result:
                for side in result:
                    result[side] = [COUNTRY_ALIASES.get(v.lower(), v) for v in result[side]]
        elif key == "globalHeadCount":
            result = _sized(value, 10_000_000)
        elif key == "globalRevenue":
            result = _sized(value, 1_000_000)  # millions of USD
        elif key == "foundingYear" and isinstance(value, dict):
            since, till = _int(value.get("since"), 1800, 2100), _int(value.get("till"), 1800, 2100)
            if since or till:
                result = {"since": since or 1800, "till": till or 2100}
        elif key in MIN_MAX_FIELDS:
            result = _min_max(value)
        elif key in YES_NO_FIELDS:
            result = value if value in ("Yes", "No") else None
        elif key == "locationWithinMiles":
            result = _int(value, 1, 100)
        elif key == "technographics" and isinstance(value, dict):
            tech = {k: _string_list(value.get(k)) for k in ("vendor", "category", "product")}
            result = {k: v for k, v in tech.items() if v} or None
        if result in (None, {}, []):
            dropped.append(str(key)[:40])
        else:
            clean[key] = result
    return clean, dropped


def sanitize_person_filters(raw: Any) -> tuple[dict, list[str]]:
    clean: dict[str, Any] = {}
    dropped: list[str] = []
    if not isinstance(raw, dict):
        return clean, ["personFilters"] if raw else []
    for key, value in raw.items():
        result = None
        if key in PERSON_LIST_FIELDS:
            result = _include_exclude(value)
        elif key == "jobTitleKeywords":
            result = _include_exclude(value)
        if result in (None, {}, []):
            dropped.append(str(key)[:40])
        else:
            clean[key] = result
    return clean, dropped


def sanitize_filters(raw: Any) -> tuple[dict, list[str]]:
    """Accepts {"company": {...}, "person": {...}} and returns the same shape, cleaned."""
    raw = raw if isinstance(raw, dict) else {}
    company, dropped_c = sanitize_company_filters(raw.get("company"))
    person, dropped_p = sanitize_person_filters(raw.get("person"))
    return {"company": company, "person": person}, dropped_c + dropped_p


# -- rules-based fallback when the AI model is unavailable ------------------
_RANGE = re.compile(r"(\d[\d,]*)\s*(k\b)?\s*(?:to|-|–|and)\s*(\d[\d,]*)\s*(k\b)?\s*(?:\+)?\s*(?:staff|employees|people|headcount|FTE)?", re.I)
_PLUS = re.compile(r"(?:over|more than|above|at least)\s+(\d[\d,]*)\s*(k\b)?\s*(?:staff|employees|people)?|(\d[\d,]*)\s*(k\b)?\+\s*(?:staff|employees|people)?", re.I)
_STOP = {"in", "the", "and", "with", "for", "that", "are", "companies", "company", "firms", "firm", "based", "hiring", "staff", "employees", "people", "to", "of", "a", "an", "mid", "size", "sized", "large", "small", "enterprise", "from", "over", "more", "than"}
_KEYWORD_HINTS = ("fintech", "saas", "software", "healthcare", "cybersecurity", "ecommerce", "e-commerce", "logistics", "insurance", "banking", "manufacturing", "retail", "biotech", "edtech", "ai", "cloud", "payments", "telecom")


def _scale(number: str, k: str | None) -> int:
    value = int(number.replace(",", ""))
    return value * 1000 if k else value


def countries_in(text: str) -> list[str]:
    """Countries named in the text. Two-letter "US" must be in capitals, so "companies like us" is not a country."""
    found: list[str] = []
    for alias, canonical in COUNTRY_ALIASES.items():
        pattern = rf"(?<![A-Za-z]){re.escape(alias.upper() if alias == 'us' else alias)}(?![A-Za-z])"
        if re.search(pattern, text, 0 if alias == "us" else re.I) and canonical not in found:
            found.append(canonical)
    return found[:MAX_VALUES]


def heuristic_icp(text: str) -> dict:
    """A small keyword parser: countries, head count and industry words."""
    text = text or ""
    company: dict[str, Any] = {}
    lower = text.lower()

    countries = []
    for alias, canonical in COUNTRY_ALIASES.items():
        if re.search(rf"(?<![a-z]){re.escape(alias)}(?![a-z])", lower) and canonical not in countries:
            countries.append(canonical)
    if countries:
        company["country"] = {"include": countries[:MAX_VALUES]}

    match = _RANGE.search(text)
    if match:
        low = _scale(match.group(1), match.group(2))
        high = _scale(match.group(3), match.group(4))
        company["globalHeadCount"] = {"custom": {"min": min(low, high), "max": max(low, high)}}
    else:
        plus = _PLUS.search(text)
        if plus:
            number = plus.group(1) or plus.group(3)
            k = plus.group(2) or plus.group(4)
            company["globalHeadCount"] = {"custom": {"min": _scale(number, k), "max": 10_000_000}}

    words = [w for w in re.findall(r"[a-z][a-z\-]+", lower)]
    hints = [w for w in words if w in _KEYWORD_HINTS]
    if hints:
        company["companyKeywords"] = {"include": list(dict.fromkeys(hints))[:MAX_VALUES]}
    clean, _ = sanitize_company_filters(company)
    return {"company": clean, "person": {}}
