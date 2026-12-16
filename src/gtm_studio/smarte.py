"""Server-side client for the SMARTe Discover, Enrich and Signals APIs.

The API key is only ever sent from the server. Every method returns small,
normalised dicts so the rest of the app does not depend on the exact response
shapes. Errors are raised as :class:`SmarteError` with a ``kind`` the web layer
turns into a clear message.
"""
from __future__ import annotations

import logging
import re
import time
from typing import Any

import requests

from .limits import Pacer

log = logging.getLogger("gtm.smarte")

SOURCE_LIVE = "live"


class SmarteError(Exception):
    """kind: not_configured, auth, forbidden, credits, rate_limit, bad_request, no_data, timeout, upstream."""

    def __init__(self, kind: str, message: str, status: int | None = None, transaction_id: str | None = None):
        super().__init__(message)
        self.kind = kind
        self.status = status
        self.transaction_id = transaction_id


def _num(value: Any) -> float | None:
    if value is None or value == "" or isinstance(value, bool):
        return None
    try:
        return float(str(value).replace(",", "").replace("$", "").strip())
    except ValueError:
        return None


def _first_dict(data: Any) -> dict | None:
    if isinstance(data, list):
        for item in data:
            if isinstance(item, dict):
                return item
        return None
    return data if isinstance(data, dict) else None


def _joined(value: Any) -> str | None:
    """Discover returns some person fields as lists; show them as one short label."""
    items = value if isinstance(value, list) else [value]
    text = " / ".join(str(v).strip() for v in items if isinstance(v, (str, int)) and str(v).strip())
    return text[:120] or None


def _clean(value: Any) -> Any:
    return value if value not in ("", [], {}) else None


def flatten_counts(stats: Any, prefix: str = "", limit: int = 12) -> list[dict]:
    """Turn the nested ``stats`` object of Discover Stats into [{label, count}] rows."""
    rows: list[dict] = []

    def walk(node: Any, path: list[str]) -> None:
        if len(rows) >= limit * 4:
            return
        if isinstance(node, dict):
            for key, value in node.items():
                walk(value, path + [str(key)])
        elif isinstance(node, list):
            for item in node:
                if isinstance(item, dict):
                    count = next((item[k] for k in ("count", "total", "companies", "value") if isinstance(item.get(k), (int, float))), None)
                    label = next((str(item[k]) for k in ("name", "label", "key", "value") if isinstance(item.get(k), str)), None)
                    if count is not None and label:
                        rows.append({"label": " / ".join(path[-1:] + [label]) if path else label, "count": int(count)})
                        continue
                walk(item, path)
        elif isinstance(node, (int, float)) and not isinstance(node, bool) and path:
            rows.append({"label": " / ".join(path[1:] or path), "count": int(node)})

    walk(stats, [prefix] if prefix else [])
    rows.sort(key=lambda r: r["count"], reverse=True)
    return rows[:limit]


_DOMAIN = re.compile(r"^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$")


def clean_domain(value: Any) -> str | None:
    """'https://www.IBM.com/path' -> 'ibm.com'. Returns None unless it is a plain hostname."""
    if not isinstance(value, str):
        return None
    text = value.strip().lower()
    text = re.sub(r"^[a-z]+://", "", text)
    text = text.split("/")[0].split("?")[0].split("#")[0].split(":")[0]
    if text.startswith("www."):
        text = text[4:]
    return text if _DOMAIN.match(text) else None


def _pick(row: dict, *keys: str) -> Any:
    for key in keys:
        value = row.get(key)
        if value not in (None, "", [], {}):
            return value
    return None


def normalize_news_events(data: Any) -> dict:
    """Read a news_events answer without assuming one exact shape.

    The public docs do not describe this endpoint's response. The list is looked for in
    data.news_events, news_events, data or the body itself, and each item's fields are read
    under the names used by other SMARTe signal payloads (id/title/description/category/url/
    publishDate). Anything not found stays None and the UI shows it as unavailable.
    """
    rows: Any = None
    total: Any = None
    if isinstance(data, list):
        rows = data
    elif isinstance(data, dict):
        inner = data.get("data")
        total = _pick(data, "totalCount", "total_count", "total") or (inner.get("totalCount") if isinstance(inner, dict) else None)
        for candidate in (inner.get("news_events") if isinstance(inner, dict) else None, data.get("news_events"), inner, data.get("results"), data.get("items")):
            if isinstance(candidate, list):
                rows = candidate
                break
    events = []
    for row in rows or []:
        if not isinstance(row, dict):
            continue
        title = _pick(row, "title", "headline", "name")
        if not title:
            continue
        events.append(
            {
                "id": str(_pick(row, "id", "signalId", "signal_id", "event_id") or ""),
                "title": str(title)[:300],
                "description": str(_pick(row, "description", "summary", "content") or "")[:4000] or None,
                "category": _pick(row, "category", "signalCategory", "signal_category", "type"),
                "source": _pick(row, "source", "sourceName", "source_name", "publisher"),
                "url": _pick(row, "url", "sourceUrl", "source_url", "link"),
                "found_at": _pick(row, "found_at", "foundAt", "found_date", "publishedDate", "publishDate", "publish_date", "published_at", "timestamp"),
                "company": _pick(row, "company_name", "companyName", "company", "company_domain", "companyDomain"),
            }
        )
    count = _num(total)
    message = data.get("message") if isinstance(data, dict) and isinstance(data.get("message"), str) else None
    return {"events": events, "total": int(count) if count is not None else len(events), "total_known": count is not None, "message": message}


class SmarteClient:
    source = SOURCE_LIVE

    def __init__(
        self,
        api_key: str,
        base_url: str = "https://api.smarte.pro",
        session: requests.Session | None = None,
        timeout: tuple[float, float] = (5, 25),
        max_retries: int = 2,
        pacer: Pacer | None = None,
        sleep=time.sleep,
        signals_url: str = "https://signals.smarte.pro",
        signals_api_key: str = "",
    ):
        self.api_key = api_key
        self.signals_api_key = signals_api_key or api_key
        self.base_url = base_url.rstrip("/")
        self.signals_url = signals_url.rstrip("/")
        self._session = session or requests.Session()
        self.timeout = timeout
        self.max_retries = max_retries
        self._pacer = pacer or Pacer(4)
        self._sleep = sleep

    # -- transport -----------------------------------------------------
    def _headers(self, signals_host: bool = False) -> dict[str, str]:
        # The docs name the header "apikey" for Discover/Enrich and "Api-key" for Signals.
        # The Signals host may use its own key (SMARTE_SIGNALS_API_KEY); it is sent only there.
        key = self.signals_api_key if signals_host else self.api_key
        return {
            "apikey": key,
            "Api-Key": key,
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

    @staticmethod
    def _body(resp: requests.Response) -> Any:
        try:
            return resp.json()
        except ValueError:
            return {}

    @staticmethod
    def _error_parts(data: Any) -> tuple[str, str, str | None]:
        if not isinstance(data, dict):
            return "", "", None
        nested = data.get("error") if isinstance(data.get("error"), dict) else {}
        code = str(data.get("errorCode") or nested.get("code") or "")
        message = str(data.get("message") or nested.get("message") or "")
        txn = data.get("smarteTransactionId") or data.get("transactionId")
        return code, message, str(txn) if txn else None

    def _post(self, path: str, body: dict) -> Any:
        url = f"{self.base_url}{path}"
        return self._execute(path, lambda: self._session.post(url, json=body, headers=self._headers(), timeout=self.timeout))

    def _get(self, url: str, params: dict) -> Any:
        return self._execute(url.split("?")[0].replace(self.signals_url, ""), lambda: self._session.get(url, params=params, headers=self._headers(signals_host=True), timeout=self.timeout), signals=True)

    def _execute(self, path: str, send, signals: bool = False) -> Any:
        if not (self.signals_api_key if signals else self.api_key):
            raise SmarteError("not_configured", "SMARTE_SIGNALS_API_KEY is not set on the server." if signals else "SMARTE_API_KEY is not set on the server.")
        attempt = 0
        while True:
            self._pacer.wait()
            try:
                resp = send()
            except requests.Timeout as exc:
                raise SmarteError("timeout", "SMARTe took too long to answer.") from exc
            except requests.RequestException as exc:
                raise SmarteError("upstream", "Could not reach SMARTe.") from exc

            status = resp.status_code
            data = self._body(resp)
            if status == 429 and attempt < self.max_retries:
                retry = _num(resp.headers.get("Retry-After")) or _num((data or {}).get("retryAfter") if isinstance(data, dict) else None) or 1
                attempt += 1
                self._sleep(min(retry, 5))
                continue
            if status >= 500 and attempt < 1:
                attempt += 1
                self._sleep(0.5)
                continue
            if status < 400:
                if status == 204:
                    raise SmarteError("no_data", "No matching records.", status)
                return data

            code, message, txn = self._error_parts(data)
            log.warning("smarte call failed path=%s status=%s code=%s txn=%s", path, status, code, txn)
            if status == 401:
                raise SmarteError("auth", "SMARTe rejected the API key.", status, txn)
            if status == 402:
                raise SmarteError("credits", "SMARTe credits are used up for this key.", status, txn)
            if status == 403:
                raise SmarteError("forbidden", message or "This key cannot use that SMARTe feature.", status, txn)
            if status == 404:
                raise SmarteError("no_data", "No matching records.", status, txn)
            if status == 429:
                raise SmarteError("rate_limit", "SMARTe rate limit reached. Try again in a minute.", status, txn)
            if status >= 500:
                raise SmarteError("upstream", "SMARTe had an internal error.", status, txn)
            raise SmarteError("bad_request", message or "SMARTe did not accept that request.", status, txn)

    # -- Discover ------------------------------------------------------
    SORT_FIELDS = ("companyName", "companyCountry", "companyEmpRange", "companyRevRange", "companyEmpCount", "foundingYear")

    def discover_companies(self, company_filters: dict, page: int = 1, page_size: int = 10, max_records: int | None = None, sort_by: str | None = None, sort_order: str = "asc") -> dict:
        body: dict[str, Any] = {
            "companyFilters": company_filters,
            "pagination": {"pageNumber": page, "pageSize": page_size},
        }
        if max_records:
            body["maxRecords"] = max_records
        if sort_by in self.SORT_FIELDS:
            body["sortInfo"] = {"sortBy": sort_by, "sortOrder": "desc" if sort_order == "desc" else "asc"}
        try:
            data = self._post("/v2/discover/company", body)
        except SmarteError as exc:
            if exc.kind == "no_data":
                return {"total": 0, "page": page, "pages": 0, "items": [], "transaction_id": exc.transaction_id}
            raise
        data = data if isinstance(data, dict) else {}
        items = []
        for row in data.get("data") or []:
            company = row.get("company") if isinstance(row, dict) else None
            if not isinstance(company, dict):
                continue
            items.append(
                {
                    "company_id": company.get("companyId"),
                    "name": company.get("companyName"),
                    "country": company.get("companyCountry"),
                    "revenue_range": company.get("companyRevRange"),
                    "employee_range": company.get("companyEmpRange"),
                }
            )
        return {
            "total": int(_num(data.get("totalRecords")) or len(items)),
            "page": int(_num(data.get("currentPage")) or page),
            "pages": int(_num(data.get("totalPages")) or 1),
            "items": items,
            "transaction_id": data.get("smarteTransactionId"),
        }

    def discover_stats(self, company_filters: dict | None = None, person_filters: dict | None = None, aggregate_by: list[str] | None = None) -> dict:
        body: dict[str, Any] = {}
        if company_filters:
            body["companyFilters"] = company_filters
        if person_filters:
            body["personFilters"] = person_filters
        if aggregate_by:
            body["aggregateBy"] = aggregate_by[:2]
        try:
            data = self._post("/v2/discover/stats", body)
        except SmarteError as exc:
            if exc.kind == "no_data":
                return {"companies": 0, "persons": 0, "breakdown": [], "transaction_id": exc.transaction_id}
            raise
        data = data if isinstance(data, dict) else {}
        return {
            "companies": int(_num(data.get("totalCompanies")) or 0),
            "persons": int(_num(data.get("totalPersons")) or 0),
            "breakdown": flatten_counts(data.get("stats")) if data.get("stats") else [],
            "transaction_id": data.get("smarteTransactionId"),
        }

    def discover_people(self, company_filters: dict | None, person_filters: dict, page_size: int = 25) -> list[dict]:
        """Preview people: titles and flags only (the preview carries no names or contact data)."""
        body: dict[str, Any] = {"personFilters": person_filters, "pagination": {"pageNumber": 1, "pageSize": page_size}}
        if company_filters:
            body["companyFilters"] = company_filters
        try:
            data = self._post("/v2/discover/person", body)
        except SmarteError as exc:
            if exc.kind == "no_data":
                return []
            raise
        out = []
        for row in (data or {}).get("data") or []:
            person = row.get("person") if isinstance(row, dict) else None
            if not isinstance(person, dict):
                continue
            out.append(
                {
                    "title": person.get("jobTitle"),
                    "seniority": person.get("seniorityLevel") or [],
                    "department": person.get("department") or [],
                    "country": person.get("workCountry"),
                    "has_email": person.get("hasEmail"),
                    "has_mobile": person.get("hasMobile"),
                }
            )
        return out

    # -- Enrich --------------------------------------------------------
    @staticmethod
    def _company_ids(company_id: str | None, name: str | None, website: str | None) -> dict:
        body = {"companyId": company_id, "companyName": name, "companyWebsite": website}
        body = {k: v for k, v in body.items() if v}
        if not body:
            raise SmarteError("bad_request", "A company id, name or website is needed.")
        return body

    def enrich_company(self, company_id: str | None = None, name: str | None = None, website: str | None = None) -> dict:
        data = self._post("/v8/enrich/company", self._company_ids(company_id, name, website))
        row = _first_dict(data)
        # The live v8 response nests the fields: {"enrichmentStatus": ..., "company": {"companyId": ...}}.
        if isinstance(row, dict) and isinstance(row.get("company"), dict) and not row.get("companyName"):
            row = {**row["company"], "smarteTransactionId": row.get("smarteTransactionId")}
        if not row or not (row.get("companyName") or row.get("companyId")):
            raise SmarteError("no_data", "SMARTe has no match for that company.")
        return {
            "company_id": row.get("companyId") or company_id,
            "name": row.get("companyName") or name,
            "website": row.get("companyWebsite") or website,
            "industry": _clean(row.get("companyIndustry")),
            "employee_count": _num(row.get("companyEmpCount")),
            "employee_range": _clean(row.get("companyEmpRange")),
            "revenue_range": _clean(row.get("companyRevRange")),
            "revenue": _num(row.get("companyRevenue")),
            "country": _clean(row.get("companyHqCountry") or row.get("companyCountry")),
            "state": _clean(row.get("companyState")),
            "city": _clean(row.get("companyCity")),
            "founded": _num(row.get("companyFoundingYear")),
            "total_funding": _num(row.get("companyTotalFunding")),
            "funding_rounds": _num(row.get("companyTotalFundingRounds")),
            "last_funding_round": _clean(row.get("companyLastFundingRound")),
            "last_funding_date": _clean(row.get("companyLastFundingDate")),
            "stock_symbol": _clean(row.get("companyStockSymbol")),
            "parent": _clean(row.get("companyParentName")),
            "transaction_id": row.get("smarteTransactionId"),
        }

    def enrich_technographics(self, company_id: str | None = None, name: str | None = None, website: str | None = None) -> list[dict]:
        try:
            data = self._post("/v8/enrich/technographics", self._company_ids(company_id, name, website))
        except SmarteError as exc:
            if exc.kind == "no_data":
                return []
            raise
        rows = data if isinstance(data, list) else [data]
        out: list[dict] = []
        for row in rows:
            if not isinstance(row, dict):
                continue
            candidates = [row] + [t for t in (row.get("technographics") or []) if isinstance(t, dict)]
            for cand in candidates:
                product = cand.get("productName") or cand.get("product")
                if product:
                    out.append({"product": product, "vendor": cand.get("vendorName") or cand.get("vendor"), "category": cand.get("categoryName") or cand.get("category")})
        return out[:50]

    # -- Signals -------------------------------------------------------
    def account_signals(self, company_id: str | None = None, name: str | None = None, website: str | None = None, page_size: int = 20) -> dict:
        body = {"companyGuid": company_id, "companyName": name, "companyWebsite": website, "pageNo": 1, "pageSize": min(page_size, 100)}
        body = {k: v for k, v in body.items() if v}
        if not any(k in body for k in ("companyGuid", "companyName", "companyWebsite")):
            raise SmarteError("bad_request", "A company id, name or website is needed.")
        try:
            data = self._post("/v1/account-signal", body)
        except SmarteError as exc:
            if exc.kind == "no_data":
                return {"signals": [], "total": 0, "tracked": True, "message": "No signals found."}
            raise
        data = data if isinstance(data, dict) else {}
        message = str(data.get("message") or "")
        signals = []
        for sig in data.get("signals") or []:
            if isinstance(sig, dict) and sig.get("title"):
                signals.append(
                    {
                        "id": sig.get("signalId"),
                        "title": sig.get("title"),
                        "description": sig.get("description"),
                        "category": sig.get("category") or "Other",
                        "url": sig.get("sourceUrl"),
                        "timestamp": sig.get("timestamp"),
                    }
                )
        return {
            "signals": signals,
            "total": int(_num(data.get("totalCount")) or len(signals)),
            "tracked": "not tracked" not in message.lower(),
            "message": message,
        }

    def news_events(self, domain: str, found_from: str | None = None, found_until: str | None = None, page: int = 1, size: int = 20) -> dict:
        """GET {signals}/api/v1/companies/{domain}/fetch/news_events (Api-Key header, server side only)."""
        host = clean_domain(domain)
        if not host:
            raise SmarteError("bad_request", "Enter a company domain such as ibm.com.")
        params: dict[str, Any] = {"page": page, "size": size}
        if found_from:
            params["found_at_from"] = found_from
        if found_until:
            params["found_at_until"] = found_until
        url = f"{self.signals_url}/api/v1/companies/{host}/fetch/news_events"
        try:
            data = self._get(url, params)
        except SmarteError as exc:
            if exc.kind == "no_data":
                return {"events": [], "total": 0, "domain": host}
            raise
        out = normalize_news_events(data)
        out["domain"] = host
        out["company_guid"] = str(data.get("company_guid") or "")[:40] or None if isinstance(data, dict) else None
        # The live endpoint returns no total count, so a full page means there may be more.
        out["has_more"] = out["total"] > page * size if out["total_known"] else len(out["events"]) >= size
        return out

    def subscribe_signals(self, domain: str, company_guid: str) -> dict:
        """POST {signals}/signals/v1/domains/subscribe. SMARTe then tracks the company for new signals.

        The docs' sample body uses company_guid/company_domain (verified live). 409 means it is already
        subscribed, which is treated as success.
        """
        host = clean_domain(domain)
        guid = str(company_guid or "").strip()
        if not host or not guid:
            raise SmarteError("bad_request", "A company domain and SMARTe company id are needed to subscribe.")
        url = f"{self.signals_url}/signals/v1/domains/subscribe"
        body = {"company_guid": guid[:40], "company_domain": host}
        try:
            data = self._execute("/signals/v1/domains/subscribe", lambda: self._session.post(url, json=body, headers={**self._headers(signals_host=True), "Content-Type": "application/json"}, timeout=self.timeout), signals=True)
        except SmarteError as exc:
            if exc.status == 409:
                return {"domain": host, "status": "already_subscribed", "message": f"{host} is already tracked in SMARTe Signals."}
            raise
        msg = data.get("message") if isinstance(data, dict) else None
        return {"domain": host, "status": "subscribed", "message": str(msg or f"{host} is now tracked in SMARTe Signals.")[:200]}

    PEOPLE_LEVELS = ("VP", "Head", "Director")

    def people_at_company(self, company_id: str, page_size: int = 20) -> dict:
        """Discover person preview at one company (VP, Head, Director). Titles and ids only; no names."""
        if not company_id:
            raise SmarteError("bad_request", "A SMARTe company id is needed.")
        body = {"companyFilters": {"companyId": {"include": [company_id]}},
                "personFilters": {"seniorityLevel": {"include": list(self.PEOPLE_LEVELS)}},
                "pagination": {"pageNumber": 1, "pageSize": min(page_size, 50)}}
        try:
            data = self._post("/v2/discover/person", body)
        except SmarteError as exc:
            if exc.kind == "no_data":
                return {"buyers": [], "total": 0}
            raise
        buyers = []
        for row in (data or {}).get("data") or []:
            person = row.get("person") if isinstance(row, dict) else None
            if not isinstance(person, dict) or not person.get("jobTitle"):
                continue
            buyers.append({
                "id": str(person.get("experienceId") or "")[:64] or None,
                "title": str(person.get("jobTitle"))[:200],
                "level": _joined(person.get("seniorityLevel")),
                "function": _joined(person.get("department")),
                "sub_function": None,
                "country": _clean(person.get("workCountry")),
                "has_email": person.get("hasEmail"),
                "has_mobile": person.get("hasMobile"),
            })
        return {"buyers": buyers, "total": int(_num((data or {}).get("totalRecords")) or len(buyers)), "transaction_id": (data or {}).get("smarteTransactionId")}

    def enrich_person(self, experience_id: str) -> dict:
        """POST /v8/enrich/person by experienceId: name, LinkedIn, work email and phones for one person.

        This is contact data: callers must not store it, log it or send it to an AI model.
        """
        exp = str(experience_id or "").strip()
        if not exp or len(exp) > 64 or not exp.replace("-", "").isalnum():
            raise SmarteError("bad_request", "That person reference is not valid.")
        data = self._post("/v8/enrich/person", {"experienceId": exp})
        row = _first_dict(data)
        if not row or not (row.get("fullName") or row.get("firstName")):
            raise SmarteError("no_data", "SMARTe has no contact details for this person.")
        current = next((e for e in row.get("currentExperience") or [] if isinstance(e, dict) and str(e.get("experienceId") or "") == exp), None)
        current = current or next((e for e in row.get("currentExperience") or [] if isinstance(e, dict)), {})
        def txt(v, n=200):
            return str(v).strip()[:n] if isinstance(v, (str, int)) and str(v).strip() else None
        return {
            "full_name": txt(row.get("fullName")), "first_name": txt(row.get("firstName"), 80), "last_name": txt(row.get("lastName"), 80),
            "linkedin_url": txt(row.get("linkedinUrl"), 300) if str(row.get("linkedinUrl") or "").startswith(("https://", "http://", "www.", "linkedin.com")) else None,
            "email": txt(current.get("email"), 200), "work_phone": txt(current.get("workPhone"), 40),
            "mobile": txt(row.get("mobileNumber"), 40), "direct_dial": txt(row.get("directDial") or row.get("directDial1"), 40),
            "job_title": txt(current.get("jobTitle")), "company": txt(current.get("companyName")),
            "status": txt(row.get("enrichmentStatus"), 40),
        }

    def buying_group(self, company_id: str | None = None, name: str | None = None, website: str | None = None, page_size: int = 20) -> dict:
        """POST /v1/buying-group: SMARTe's own buying-group agent. Returns titles, levels and functions only."""
        body = {"companyGuid": company_id, "companyName": name, "companyWebsite": website, "pageNo": 1, "pageSize": min(page_size, 100)}
        body = {k: v for k, v in body.items() if v}
        if not any(k in body for k in ("companyGuid", "companyName", "companyWebsite")):
            raise SmarteError("bad_request", "A company id, name or website is needed.")
        try:
            data = self._post("/v1/buying-group", body)
        except SmarteError as exc:
            if exc.kind == "no_data":
                return {"buyers": [], "total": 0}
            raise
        data = data if isinstance(data, dict) else {}
        buyers = []
        for row in data.get("buyingGroup") or []:
            if isinstance(row, dict) and (row.get("conJobTitle") or row.get("conGUID")):
                buyers.append(
                    {
                        "id": str(row.get("conGUID") or ""),
                        "title": str(row.get("conJobTitle") or "")[:200] or None,
                        "level": _clean(row.get("conLevels")),
                        "function": _clean(row.get("conFunctions")),
                        "sub_function": _clean(row.get("conSubFunctions")),
                        "country": _clean(row.get("conWorkLocCountry")),
                    }
                )
        return {"buyers": buyers, "total": int(_num(data.get("totalCount")) or len(buyers)), "transaction_id": data.get("transactionId")}
