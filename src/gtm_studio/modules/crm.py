"""CRM data-quality checker (Measure) and gap filling from SMARTe Enrich (Execute).

The uploaded file is read in memory and never stored. The check uses fixed rules and no credits.
Only the company name and website of the rows the user picks are sent to SMARTe.
"""
from __future__ import annotations

import csv
import io
import re
from collections import Counter

from ..errors import AppError
from ..smarte import clean_domain
from .common import csv_safe, enrich_many, headcount, text

MAX_ROWS = 500
MAX_ENRICH = 25
MAX_UPLOAD = 1024 * 1024
COLUMNS = {
    "company": ("company", "company name", "account", "account name", "organization", "organisation", "name"),
    "domain": ("domain", "website", "company domain name", "company domain", "company website", "web site", "url"),
    "industry": ("industry", "sector", "vertical"),
    "employees": ("employees", "number of employees", "employee count", "headcount", "company size", "numberofemployees"),
    "country": ("country", "country/region", "billing country", "hq country"),
    "email": ("email", "email address", "work email", "contact email"),
}
CORE = ("company", "domain", "industry", "employees", "country")
LABEL = {"company": "company name", "domain": "website", "industry": "industry", "employees": "employee count", "country": "country"}
FREE_MAIL = {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "aol.com"}
COUNTRY_ALIAS = {"us": "united states", "usa": "united states", "u.s.": "united states", "united states of america": "united states", "uk": "united kingdom", "great britain": "united kingdom", "uae": "united arab emirates"}
_EMAIL = re.compile(r"^[^@\s]+@([^@\s]+\.[^@\s]+)$")
_SUFFIX = re.compile(r"\b(inc|llc|ltd|limited|corp|corporation|co|gmbh|plc|pvt|sa|bv)\b\.?", re.I)


def _read(raw_csv) -> tuple[list[str], dict[str, str | None], list[dict]]:
    """Returns (headers, our field -> their column, the rows that are not blank)."""
    if not isinstance(raw_csv, str) or not raw_csv.strip():
        raise AppError("empty_file", "That file is empty. Upload a CSV with a header row.", 422)
    raw_csv = raw_csv.lstrip("﻿").lstrip()
    first = raw_csv.splitlines()[0]
    try:
        reader = csv.DictReader(io.StringIO(raw_csv, newline=""), delimiter=max(",;\t", key=first.count), restkey="_extra", restval="")
        headers = list(reader.fieldnames or [])
        rows = []
        for raw in reader:
            if any(str(v).strip() for v in raw.values()):
                rows.append(raw)
            if len(rows) > MAX_ROWS:
                raise AppError("too_many_rows", f"Check at most {MAX_ROWS} rows at a time.", 422)
    except csv.Error as exc:
        raise AppError("bad_csv", "That file could not be read as CSV. Save it again as CSV and retry.", 422) from exc
    used = {field: next((h for alias in names for h in headers if h.strip().lower() == alias), None) for field, names in COLUMNS.items()}
    if not used["company"] and not used["domain"]:
        raise AppError("no_columns", "I could not find a company name or website column. Name one of the columns \"Company\" or \"Website\".", 422)
    if not rows:
        raise AppError("empty_file", "That file has a header but no rows.", 422)
    return headers, used, rows


def _issues(row: dict) -> list[dict]:
    issues = [{"type": "missing", "field": f, "text": f"No {LABEL[f]}"} for f in CORE if not row[f]]
    host = clean_domain(row["domain"])
    if row["domain"] and not host:
        issues.append({"type": "invalid", "field": "domain", "text": "The website is not a valid address"})
    if row["email"]:
        mail = _EMAIL.match(row["email"])
        mail_host = mail.group(1).lower() if mail else ""
        if not mail:
            issues.append({"type": "invalid", "field": "email", "text": "The email address is not valid"})
        elif mail_host in FREE_MAIL:
            issues.append({"type": "warning", "field": "email", "text": "Personal email address"})
        elif host and mail_host != host and not mail_host.endswith("." + host):
            issues.append({"type": "warning", "field": "email", "text": "The email domain differs from the website"})
    return issues


def audit(raw_csv) -> dict:
    _, used, raw_rows = _read(raw_csv)
    seen: dict[str, int] = {}
    counts: Counter = Counter()
    rows, missing_cells, invalid_rows, duplicates = [], 0, 0, 0
    for number, raw in enumerate(raw_rows, start=1):
        row = {f: text(raw.get(h), 200) if h else "" for f, h in used.items()}
        issues = _issues(row)
        # Several contacts at one company are normal, so rows with different emails are not duplicates.
        key = f"{clean_domain(row['domain']) or re.sub(r'[^a-z0-9]', '', _SUFFIX.sub('', row['company'].lower()))}|{row['email'].lower()}"
        if key in seen:
            issues.append({"type": "duplicate", "field": "company", "text": f"Same as row {seen[key]}"})
            duplicates += 1
        elif key != "|":
            seen[key] = number
        missing_cells += sum(i["type"] == "missing" for i in issues)
        invalid_rows += any(i["type"] == "invalid" for i in issues)
        counts.update({(i["type"], i["field"]) for i in issues})
        rows.append({**row, "row": number, "issues": issues})
    total = len(rows)
    complete, valid, unique = 1 - missing_cells / (total * len(CORE)), 1 - invalid_rows / total, 1 - duplicates / total
    return {
        "rows": rows, "total": total, "columns": {f: h for f, h in used.items() if h}, "score": round(100 * (0.5 * complete + 0.25 * valid + 0.25 * unique)),
        "complete": round(100 * complete), "valid": round(100 * valid), "unique": round(100 * unique), "clean_rows": sum(not r["issues"] for r in rows),
        "top_issues": [{"type": t, "field": f, "count": n} for (t, f), n in counts.most_common(8)],
    }


def _differs(field: str, current: str, value: str, company: dict) -> bool:
    """True only for a real difference, so "USA" against "United States" is not reported."""
    if field == "employees":
        ours, theirs = headcount({"employee_range": current}), headcount(company)
        return bool(theirs) and (not ours or abs(ours - theirs) / theirs > 0.25)
    a, b = current.lower(), value.lower()
    if field == "country":
        return COUNTRY_ALIAS.get(a, a) != COUNTRY_ALIAS.get(b, b)
    return a not in b and b not in a


def enrich_rows(smarte, raw_rows) -> dict:
    if not isinstance(raw_rows, list) or not raw_rows:
        raise AppError("no_rows", "Pick at least one row to fill from SMARTe.", 422)
    if len(raw_rows) > MAX_ENRICH:
        raise AppError("too_many_rows", f"Fill at most {MAX_ENRICH} rows at a time, to protect SMARTe credits.", 422)
    refs: dict[str, dict] = {}
    rows = []
    for raw in raw_rows:
        if not isinstance(raw, dict) or not isinstance(raw.get("row"), int):
            continue
        row = {"row": raw["row"], **{f: text(raw.get(f), 200) for f in CORE}}
        host = clean_domain(row["domain"])
        row["ref"] = host or row["company"].lower()
        if row["ref"]:
            refs.setdefault(row["ref"], {"key": row["ref"], "domain": host, "name": row["company"] or None})
            rows.append(row)
    if not rows:
        raise AppError("no_rows", "Those rows have no company name or website to look up.", 422)
    found, missing = enrich_many(smarte, list(refs.values()))
    missed = {m["key"] for m in missing}
    by_ref = dict(zip([key for key in refs if key not in missed], found))

    changes = []
    for row in rows:
        company = by_ref.get(row["ref"])
        if not company:
            continue
        count = company.get("employee_count")
        facts = {"company": company.get("name"), "domain": company.get("domain"), "industry": company.get("industry"), "country": company.get("country"),
                 "employees": int(count) if count else company.get("employee_range")}
        for field in CORE:
            value, current = text(facts[field], 200), row[field]
            if not value:
                continue
            if not current or (field == "domain" and not clean_domain(current)):
                changes.append({"row": row["row"], "field": field, "from": current or None, "to": value, "kind": "fill"})
            elif field in ("industry", "employees", "country") and _differs(field, current, value, company):
                changes.append({"row": row["row"], "field": field, "from": current, "to": value, "kind": "update"})
    return {"changes": changes, "looked_up": len(refs), "matched": len(found), "missing": [{"name": m["domain"] or m["name"], "reason": m["reason"]} for m in missing]}


def apply_changes(raw_csv, raw_changes) -> str:
    """The user's own file with only the accepted changes written in. Every other column is kept."""
    headers, used, rows = _read(raw_csv)
    if not isinstance(raw_changes, list):
        raise AppError("no_changes", "Choose the changes to keep first.", 422)
    used = dict(used)
    for change in raw_changes:
        if not isinstance(change, dict) or change.get("field") not in CORE or not isinstance(change.get("row"), int) or not 1 <= change["row"] <= len(rows):
            raise AppError("bad_change", "One of the changes does not belong to this file. Check the file again.", 422)
        field = change["field"]
        if not used[field]:
            used[field] = LABEL[field].capitalize()
            headers.append(used[field])
        rows[change["row"] - 1][used[field]] = csv_safe(text(change.get("to"), 200))
    buf = io.StringIO()
    out = csv.DictWriter(buf, headers, restval="", extrasaction="ignore")
    out.writeheader()
    out.writerows(rows)
    return buf.getvalue()
