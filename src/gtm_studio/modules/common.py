"""Helpers shared by the studio modules: company lists, parallel Enrich calls and company patterns."""
from __future__ import annotations

from collections import Counter
from concurrent.futures import ThreadPoolExecutor

from ..errors import AppError, from_smarte
from ..scoring import parse_range
from ..smarte import SmarteError, clean_domain

SIZE_BANDS = ((1, 50), (51, 200), (201, 500), (501, 1000), (1001, 5000), (5001, 10_000), (10_001, float("inf")))


def text(value, size: int) -> str:
    return str(value).strip()[:size] if isinstance(value, (str, int, float)) and not isinstance(value, bool) else ""


def texts(value, limit: int, size: int) -> list[str]:
    return [t for t in (text(v, size) for v in value) if t][:limit] if isinstance(value, list) else []


def csv_safe(value) -> str:
    """Stops spreadsheet apps from running a cell as a formula."""
    value = "" if value is None else str(value)
    return "'" + value if value[:1] in ("=", "+", "-", "@", "\t", "\r") else value


def domain_list(raw, limit: int, what: str = "companies") -> list[str]:
    """A list, or text separated by commas, spaces or new lines, as unique clean domains."""
    if isinstance(raw, str):
        raw = raw.replace(",", " ").replace(";", " ").split()
    domains = list(dict.fromkeys(d for d in (clean_domain(x) for x in raw) if d)) if isinstance(raw, list) else []
    if not domains:
        raise AppError("no_companies", f"Enter the website of at least one of your {what}, such as ibm.com.", 422)
    if len(domains) > limit:
        raise AppError("too_many_companies", f"Use at most {limit} {what} at a time, to protect SMARTe credits.", 422)
    return domains


def enrich_many(smarte, refs: list[dict], tech: bool = False) -> tuple[list[dict], list[dict]]:
    """Enrich each {domain, name, company_id} in parallel. Returns (found, missing), both in input order.

    One company failing never fails the others. If every call failed for a reason other than
    "no match" (no key, no credits), that reason is raised so the user sees it.
    """

    def one(ref: dict):
        try:
            company = smarte.enrich_company(ref.get("company_id"), ref.get("name"), ref.get("domain"))
        except SmarteError as exc:
            return ref, None, exc
        company = {**company, "domain": ref.get("domain") or clean_domain(company.get("website"))}
        if tech:
            try:
                company["technologies"] = smarte.enrich_technographics(company.get("company_id"), company.get("name"), company.get("website"))
            except SmarteError:
                company["technologies"] = None
        return ref, company, None

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(one, refs))
    errors = [e for _, _, e in results if e]
    if errors and len(errors) == len(results):
        serious = next((e for e in errors if e.kind != "no_data"), None)
        if serious:
            raise from_smarte(serious) from serious
    found = [c for _, c, _ in results if c]
    missing = [{**ref, "reason": "SMARTe has no match" if e.kind == "no_data" else from_smarte(e).message.rstrip(".")} for ref, _, e in results if e]
    return found, missing


def headcount(company: dict) -> float | None:
    count = company.get("employee_count")
    if isinstance(count, (int, float)) and count > 0:
        return float(count)
    rng = parse_range(company.get("employee_range"))
    if not rng:
        return None
    return rng[0] if rng[1] == float("inf") else (rng[0] + rng[1]) / 2


def size_band(value: float | None) -> str | None:
    if value is None:
        return None
    low, high = next(band for band in SIZE_BANDS if value <= band[1])
    return f"{low:,}+" if high == float("inf") else f"{low:,} to {high:,}"


def pattern(companies: list[dict]) -> dict:
    """What a set of companies has in common, as plain counts."""
    total = len(companies)

    def top(counter: Counter, limit: int) -> list[dict]:
        return [{"label": k, "count": n, "share": round(n / total, 2)} for k, n in counter.most_common(limit)]

    sizes = [s for s in (headcount(c) for c in companies) if s]
    tech: Counter = Counter()
    for company in companies:
        tech.update({t["product"] for t in company.get("technologies") or [] if t.get("product")})
    return {
        "companies": total,
        "industries": top(Counter(c["industry"] for c in companies if c.get("industry")), 5),
        "countries": top(Counter(c["country"] for c in companies if c.get("country")), 5),
        "size": {"min": int(min(sizes)), "max": int(max(sizes))} if sizes else None,
        "technologies": [t for t in top(tech, 8) if t["count"] >= 2 or total == 1],
    }


def pattern_filters(found: dict) -> dict:
    """Turn a pattern into SMARTe Discover company filters."""
    filters: dict = {}
    if found["industries"]:
        filters["industry"] = {"include": [i["label"] for i in found["industries"][:3]]}
    if found["countries"]:
        filters["country"] = {"include": [c["label"] for c in found["countries"][:3]]}
    if found["size"]:
        filters["globalHeadCount"] = {"custom": {"min": max(1, int(found["size"]["min"] * 0.5)), "max": int(found["size"]["max"] * 2)}}
    return filters
