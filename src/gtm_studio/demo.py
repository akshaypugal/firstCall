"""Clearly labelled placeholder data for local development (SMARTE_MOCK=1).

This is never the default. When it is on, every page shows a "demo data" banner and
/health reports data_source=demo, so nobody mistakes it for SMARTe results.
All names and addresses are fictional and use example.com.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from .industries import match_industries
from .smarte import SmarteError

SOURCE_DEMO = "demo"


def _co(i, name, industry, keywords, country, employees, revenue_range, funding, round_, tech):
    return {
        "id": f"DEMO{i:04d}", "name": name, "website": f"{name.split()[0].lower()}.example.com",
        "industry": industry, "keywords": keywords, "country": country, "employees": employees,
        "revenue_range": revenue_range, "funding": funding, "round": round_, "tech": tech,
    }


COMPANIES = [
    _co(1, "Northwind Payments (demo)", "Financial Services", "fintech payments", "United States", 420, "$50M to $100M", 85_000_000, "Series C", [("HubSpot", "HubSpot", "CRM"), ("Snowflake", "Snowflake", "Data Warehouse")]),
    _co(2, "Lumen Ledger (demo)", "Financial Services", "fintech banking", "United States", 760, "$100M to $250M", 140_000_000, "Series D", [("Salesforce Sales Cloud", "Salesforce", "CRM"), ("AWS", "Amazon", "Cloud")]),
    _co(3, "Harbor Cover (demo)", "Insurance", "insurance fintech", "United States", 310, "$25M to $50M", 40_000_000, "Series B", [("HubSpot", "HubSpot", "CRM")]),
    _co(4, "Quill Bank Tech (demo)", "Financial Services", "fintech banking", "United Kingdom", 540, "$50M to $100M", 62_000_000, "Series C", [("Salesforce Sales Cloud", "Salesforce", "CRM")]),
    _co(5, "Brightpath Health (demo)", "Healthcare", "healthcare software", "United States", 880, "$100M to $250M", 120_000_000, "Series D", [("Epic", "Epic", "EHR")]),
    _co(6, "Cinder Security (demo)", "Software", "cybersecurity saas", "United States", 230, "$25M to $50M", 55_000_000, "Series B", [("HubSpot", "HubSpot", "CRM"), ("Okta", "Okta", "Identity")]),
    _co(7, "Meridian Freight (demo)", "Logistics", "logistics supply chain", "Germany", 1500, "$250M to $500M", 0, None, [("SAP", "SAP", "ERP")]),
    _co(8, "Alder Analytics (demo)", "Software", "saas analytics", "United States", 180, "$10M to $25M", 22_000_000, "Series A", [("HubSpot", "HubSpot", "CRM"), ("Snowflake", "Snowflake", "Data Warehouse")]),
    _co(9, "Vela Commerce (demo)", "Retail", "ecommerce retail", "India", 640, "$50M to $100M", 48_000_000, "Series C", [("Shopify", "Shopify", "Commerce")]),
    _co(10, "Orbit Treasury (demo)", "Financial Services", "fintech treasury", "United States", 295, "$25M to $50M", 33_000_000, "Series B", [("Salesforce Sales Cloud", "Salesforce", "CRM")]),
    _co(11, "Tidewater Insure (demo)", "Insurance", "insurance", "Canada", 1100, "$250M to $500M", 0, None, [("Guidewire", "Guidewire", "Insurance Platform")]),
    _co(12, "Pixel Forge (demo)", "Software", "saas gaming", "United States", 95, "$5M to $10M", 9_000_000, "Seed", [("HubSpot", "HubSpot", "CRM")]),
]

# days ago, category, title
SIGNALS = {
    "DEMO0001": [(6, "Funding & IPO", "Northwind Payments (demo) opens a new round to expand lending"), (18, "Growth & Expansion", "Opens a second office to hire 80 sales staff")],
    "DEMO0002": [(25, "Partnership", "Announces an integration partnership with a major card network")],
    "DEMO0004": [(70, "New Offering", "Launches a business account product in two new markets")],
    "DEMO0006": [(9, "Job Change", "Appoints a new VP of Sales"), (30, "Growth & Expansion", "Doubles the size of its security research team")],
    "DEMO0010": [(14, "Mergers & Acquisitions", "Agrees to acquire a small payments start-up")],
}
REGIONS = {"United States": "North America", "Canada": "North America", "United Kingdom": "EMEA", "Germany": "EMEA", "India": "APAC"}
UNTRACKED = {"DEMO0003", "DEMO0009"}
TITLES = [("VP Sales", ["VP"], ["Sales"]), ("Head of Revenue Operations", ["Director"], ["Operations"]), ("Director of Marketing", ["Director"], ["Marketing"]), ("Chief Revenue Officer", ["C-Level"], ["Sales"]), ("Sales Operations Manager", ["Manager"], ["Sales"]), ("VP Marketing", ["VP"], ["Marketing"])]


def _include(filters: dict, key: str) -> list[str]:
    value = filters.get(key) or {}
    return [str(v).lower() for v in value.get("include", [])] if isinstance(value, dict) else []


def _matches(company: dict, filters: dict) -> bool:
    countries = _include(filters, "country")
    if countries and company["country"].lower() not in countries:
        return False
    words = _include(filters, "industry") + _include(filters, "companyKeywords")
    smarte_names = [name.lower() for name in match_industries([company["industry"]])[0]]
    haystack = f"{company['industry']} {company['keywords']}".lower()
    if words and not any(w in smarte_names or w in haystack or haystack in w for w in words):
        return False
    head = (filters.get("globalHeadCount") or {}).get("custom")
    if head and not head["min"] <= company["employees"] <= head["max"]:
        return False
    tech = filters.get("technographics") or {}
    for index, key in enumerate(("product", "vendor", "category")):
        wanted = [str(v).lower() for v in tech.get(key, [])]
        if wanted and not any(w in t[index].lower() for w in wanted for t in company["tech"]):
            return False
    if company["website"] in (filters.get("website") or {}).get("exclude", []):
        return False
    return True


def _range(employees: int) -> str:
    for low, high in ((1, 50), (51, 200), (201, 500), (501, 1000), (1001, 5000)):
        if low <= employees <= high:
            return f"{low} to {high}"
    return "5001+"


class DemoLLM:
    """Synthetic stand-in for the AI model, used only with SMARTE_MOCK=1.

    It builds a buyer evaluation from the facts it is given using fixed rules, so the
    screens can be exercised without an OpenAI key. It is not an AI model, and every
    text it writes starts with "Demo:".
    """

    enabled = True
    model = "demo-rules"
    _LEVEL = {"c-level": 0, "vp": 1, "director": 2, "manager": 3}

    def complete_json(self, system, user, max_tokens=900):
        import json
        import re

        match = re.search(r"<data>(.*)</data>", user, re.S)
        try:
            facts = json.loads(match.group(1)) if match else {}
        except ValueError:
            facts = {}
        if facts.get("persona_task"):
            about = f"\"{facts['signal']}\"" if facts.get("signal") else "your fit"
            return {"hypothesis": f"Demo: {facts.get('company')} may need {facts.get('seller_product')} because of {about}.",
                    "personas": [{"ref": p["ref"], "cares_about": f"Demo: {p.get('function')} results.", "message": f"Demo: {facts.get('seller_product')} could help your {p.get('function')} team after {about}.",
                                  "question": f"Demo: what changes for {p.get('function')} this quarter?"} for p in facts.get("people") or []]}
        if facts.get("sequence_task"):
            rec = facts.get("recipient") or {}
            sig = (facts.get("signals") or [None])[0]
            steps = []
            for i, st in enumerate(facts.get("plan") or []):
                lead = f"Demo: about \"{sig['title']}\". " if sig and i == 0 else "Demo: following up. "
                body = f"Talking points for the {rec.get('title')}: demo only." if st["channel"] == "call" else f"Hi {{{{first_name}}}}, {lead}As {rec.get('title')}, {facts.get('seller_product')} may help."
                steps.append({"day": st["day"], "channel": st["channel"], "subject": f"Demo step {i + 1}" if st["channel"] == "email" else "", "body": body})
            return {"steps": steps, "angle": "Demo sequence."}
        if facts.get("message_task"):
            rec = facts.get("recipient") or {}
            sig = (facts.get("signals") or [None])[0]
            opener = f"I noticed \"{sig['title']}\"." if sig else "I have been looking at your team."
            return {"subject": "Demo: a question about your plans", "angle": f"Demo: speaks to a {rec.get('title')} about a recent event.",
                    "used_signals": [sig["ref"]] if sig else [],
                    "body": f"Hi {{{{first_name}}}},\n\nDemo: {opener} As {rec.get('title')}, this may change what you deliver this quarter, and {facts.get('seller_product')} could help.\n\nOpen to a short call next week?"}
        if facts.get("panel_lens"):
            cands = facts.get("candidates") or []
            lens = facts["panel_lens"]
            want = {"budget_owner": ("c-level", "vp"), "champion": ("director", "manager"), "signal_timing": ("vp", "director")}[lens]
            pick = next((c for c in cands if str(c.get("level", "")).lower() in want), cands[0] if cands else None)
            sigs = facts.get("signals") or []
            return {"pick": pick["ref"] if pick else None, "signal": sigs[0]["ref"] if sigs else None, "reason": f"Demo: picked by level for the {lens.replace('_', ' ')} lens."}
        if "candidates" not in facts:
            return {}
        signals = facts.get("signals", [])
        ranked = sorted(facts["candidates"], key=lambda c: self._LEVEL.get(str(c.get("level", "")).lower(), 4))
        out = []
        for i, cand in enumerate(ranked):
            refs = [s["ref"] for s in signals[i % max(len(signals), 1):][:2]] if signals else []
            top = signals[i % len(signals)]["title"] if signals else "no recent signal"
            fn = str(cand.get("function") or "this function")
            level = str(cand.get("level") or "").lower()
            out.append({
                "ref": cand["ref"], "rank": i + 1, "priority": "high" if i < 2 else "medium" if i < 4 else "low",
                "role": "economic_buyer" if level in ("c-level",) else "decision_maker" if level == "vp" else "technical_evaluator" if fn.lower() == "it" else "business_champion" if i < 4 else "influencer",
                "why": f"Demo: a {cand.get('title')} owns {fn} decisions and is close to the event \"{top}\".",
                "influence": f"Demo: {cand.get('level') or 'Unknown'} level in {fn}.",
                "relationship_to_event": f"Demo: the event \"{top}\" is likely to touch {fn} priorities.",
                "supporting_signals": refs,
                "evidence": [f"Demo: signal {r} concerns this area." for r in refs] or ["Demo: no signal evidence available."],
                "uncertainty": ["Demo: the person's name and tenure are not provided by SMARTe."],
                "lenses": {
                    "economic": {"assessment": "strong" if level in ("c-level", "vp") else "moderate" if level == "director" else "weak", "note": "Demo: based on level only."},
                    "technical": {"assessment": "strong" if fn.lower() == "it" else "unclear", "note": "Demo: based on function only."},
                    "champion": {"assessment": "moderate" if fn.lower() in ("sales", "marketing", "operations") else "unclear", "note": "Demo: based on function only."},
                    "signal_fit": {"assessment": "strong" if refs else "weak", "note": "Demo: signals are matched by position, not by meaning."},
                },
                "counterpoints": ["Demo: seniority alone does not show budget ownership."],
            })
        return {
            "summary": f"Demo: {len(out)} candidates ranked by seniority with the signals attached in order. This is synthetic output for testing the interface.",
            "recommendation": {"buyer": out[0]["ref"] if out else None, "rationale": "Demo: the most senior candidate is recommended first."},
            "buyers": out,
            "skeptic_summary": "Demo: with level and function only, ownership of budget cannot be confirmed.",
        }


class DemoClient:
    source = SOURCE_DEMO
    api_key = "demo"

    def _find(self, company_id=None, name=None, website=None):
        for company in COMPANIES:
            if company_id and company["id"] == company_id:
                return company
            if website and company["website"] == website:
                return company
            if name and company["name"].lower() == name.lower():
                return company
        return None

    def discover_companies(self, company_filters, page=1, page_size=10, max_records=None, sort_by=None, sort_order="asc"):
        rows = [c for c in COMPANIES if _matches(c, company_filters)]
        if sort_by == "companyName":
            rows.sort(key=lambda c: c["name"], reverse=sort_order == "desc")
        elif sort_by == "companyCountry":
            rows.sort(key=lambda c: c["country"], reverse=sort_order == "desc")
        elif sort_by in ("companyEmpRange", "companyEmpCount"):
            rows.sort(key=lambda c: c["employees"], reverse=sort_order == "desc")
        start = (page - 1) * page_size
        chunk = rows[start:start + page_size]
        return {
            "total": len(rows), "page": page, "pages": max(1, -(-len(rows) // page_size)) if rows else 0,
            "items": [{"company_id": c["id"], "name": c["name"], "country": c["country"], "revenue_range": c["revenue_range"], "employee_range": _range(c["employees"])} for c in chunk],
            "transaction_id": "demo",
        }

    def discover_stats(self, company_filters=None, person_filters=None, aggregate_by=None):
        rows = [c for c in COMPANIES if _matches(c, company_filters or {})]
        field = {"companyCountry": "country", "industry": "industry", "globalHeadcount": "employee_range", "globalRevenue": "revenue_range", "companyRegion": "region"}.get((aggregate_by or ["companyCountry"])[0])
        if field:
            groups: dict[str, int] = {}
            for c in rows:
                key = _range(c["employees"]) if field == "employee_range" else REGIONS.get(c["country"], "Other") if field == "region" else str(c.get(field) or "Unknown")
                groups[key] = groups.get(key, 0) + 140
        else:  # people aggregates: a fixed synthetic split of the demo people total
            split = {"seniorityLevel": (("C-Level", 6), ("VP", 14), ("Director", 30), ("Manager", 50)),
                     "department": (("Sales", 35), ("Finance", 20), ("Operations", 25), ("IT", 20))}.get((aggregate_by or [""])[0], ())
            groups = {label: len(rows) * 52 * pct for label, pct in split}
        return {
            "companies": len(rows) * 140, "persons": len(rows) * 5200,
            "breakdown": sorted(({"label": k, "count": v} for k, v in groups.items()), key=lambda r: -r["count"]),
            "transaction_id": "demo",
        }

    def discover_people(self, company_filters, person_filters, page_size=25):
        return [{"title": t, "seniority": s, "department": d, "country": "United States", "has_email": "yes", "has_mobile": "maybe"} for t, s, d in TITLES][:page_size]

    def enrich_company(self, company_id=None, name=None, website=None):
        c = self._find(company_id, name, website)
        if not c:
            raise SmarteError("no_data", "SMARTe has no match for that company.")
        return {
            "company_id": c["id"], "name": c["name"], "website": c["website"], "industry": c["industry"],
            "employee_count": float(c["employees"]), "employee_range": _range(c["employees"]),
            "revenue_range": c["revenue_range"], "revenue": None, "country": c["country"], "state": None, "city": None,
            "founded": 2012.0, "total_funding": float(c["funding"]) if c["funding"] else None,
            "funding_rounds": 3.0 if c["funding"] else None, "last_funding_round": c["round"], "last_funding_date": None,
            "stock_symbol": None, "parent": None, "transaction_id": "demo",
        }

    def enrich_technographics(self, company_id=None, name=None, website=None):
        c = self._find(company_id, name, website)
        return [{"product": p, "vendor": v, "category": cat} for p, v, cat in (c["tech"] if c else [])]

    def news_events(self, domain, found_from=None, found_until=None, page=1, size=20):
        from .smarte import clean_domain

        host = clean_domain(domain)
        if not host:
            raise SmarteError("bad_request", "Enter a company domain such as ibm.com.")
        c = self._find(website=host)
        now = datetime.now(timezone.utc)
        rows = []
        for i, (days, cat, title) in enumerate(SIGNALS.get(c["id"], []) if c else []):
            stamp = now - timedelta(days=days)
            day = stamp.strftime("%Y-%m-%d")
            if (found_from and day < found_from) or (found_until and day > found_until):
                continue
            rows.append({
                "id": f"{c['id']}-S{i + 1}", "title": title, "description": f"{title}. This is demo text, not a real news item. It exists so the interface can be tested without SMARTe credits.",
                "category": cat, "source": "Demo wire", "url": "https://example.com/news", "found_at": stamp.strftime("%Y-%m-%d %H:%M:%S"), "company": c["name"],
            })
        start = (page - 1) * size
        return {"events": rows[start:start + size], "total": len(rows), "total_known": True, "has_more": len(rows) > start + size,
                "message": None if c else "Demo mode: only the synthetic example.com companies have signals. Run the server with SMARTE_MOCK off for real SMARTe data.", "domain": host, "company_guid": c["id"] if c else None}

    def people_at_company(self, company_id, page_size=20):
        c = self._find(company_id=company_id) if hasattr(self, "_find") else None
        if not c:
            return {"buyers": [], "total": 0}
        rows = [("VP of Finance", "VP", "Finance"), ("Head of Revenue Operations", "Head", "Sales"), ("Director of IT", "Director", "Information Technology")]
        return {"buyers": [{"id": f"{c['id']}-EXP{i + 1}", "title": t, "level": lvl, "function": fn, "sub_function": None, "country": c["country"], "has_email": "yes", "has_mobile": "maybe"}
                           for i, (t, lvl, fn) in enumerate(rows[:page_size])], "total": len(rows)}

    def enrich_person(self, experience_id):
        from .smarte import SmarteError

        if not str(experience_id or "").startswith("DEMO"):
            raise SmarteError("no_data", "SMARTe has no contact details for this person.")
        n = str(experience_id)[-1]
        return {"full_name": f"Demo Person {n}", "first_name": "Demo", "last_name": f"Person {n}", "linkedin_url": None,
                "email": f"demo.person{n}@example.com", "work_phone": "+1 555 0100", "mobile": None, "direct_dial": None,
                "job_title": "Demo title", "company": "Demo company", "status": "demo"}

    def subscribe_signals(self, domain, company_guid):
        from .smarte import clean_domain

        return {"domain": clean_domain(domain), "status": "already_subscribed", "message": "Demo mode: no real SMARTe subscription was made."}

    def buying_group(self, company_id=None, name=None, website=None, page_size=20):
        c = self._find(company_id, name, website)
        if not c:
            return {"buyers": [], "total": 0}
        rows = [
            ("Chief Revenue Officer", "C-Level", "Sales", "Revenue Leadership"),
            ("VP Sales", "VP", "Sales", "Sales Leadership"),
            ("Head of Revenue Operations", "Director", "Operations", "Revenue Operations"),
            ("Director of Marketing", "Director", "Marketing", "Demand Generation"),
            ("VP Engineering", "VP", "IT", "Software Engineering"),
            ("Sales Operations Manager", "Manager", "Sales", "Sales Operations"),
        ]
        buyers = [{"id": f"DEMOBG-{c['id']}-{i + 1}", "title": t, "level": lvl, "function": fn, "sub_function": sub, "country": c["country"]} for i, (t, lvl, fn, sub) in enumerate(rows)]
        return {"buyers": buyers[:page_size], "total": len(buyers), "transaction_id": "demo"}

    def account_signals(self, company_id=None, name=None, website=None, page_size=20):
        c = self._find(company_id, name, website)
        if not c:
            raise SmarteError("no_data", "No matching records.")
        if c["id"] in UNTRACKED:
            return {"signals": [], "total": 0, "tracked": False, "message": "Account not tracked. Please track an account to receive signals"}
        now = datetime.now(timezone.utc)
        sigs = [
            {"id": f"{c['id']}-{i}", "title": title, "description": f"{title}. (Demo signal.)", "category": cat, "url": "https://example.com/news", "timestamp": (now - timedelta(days=days)).strftime("%Y-%m-%d %H:%M:%S.0")}
            for i, (days, cat, title) in enumerate(SIGNALS.get(c["id"], []))
        ]
        return {"signals": sigs, "total": len(sigs), "tracked": True, "message": ""}
