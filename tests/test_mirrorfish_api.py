"""First Call backend: signals proxy, buyer analysis, history, pipeline and dashboard numbers.

All data here is placeholder data (example.com companies, job titles only). No names or contacts.
"""
import time

import pytest

from gtm_studio.demo import COMPANIES
from gtm_studio.modules.buyers import clean_evaluation
from gtm_studio.smarte import SmarteError, clean_domain, normalize_news_events

from conftest import post

DOMAIN = COMPANIES[0]["website"]  # a demo company that has demo signals


def wait_for(client, job_id, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        job = client.get(f"/api/jobs/{job_id}").get_json()
        if job["status"] != "running":
            return job
        time.sleep(0.05)
    raise AssertionError("job did not finish")


def scripted_reply(llm):
    llm.replies.append({
        "summary": "Funding points to a revenue leader.",
        "recommendation": {"buyer": "B2", "rationale": "Owns sales growth."},
        "skeptic_summary": "No budget evidence.",
        "buyers": [
            {"ref": "B2", "rank": 1, "priority": "high", "role": "decision_maker", "why": "VP Sales owns growth.", "influence": "High.", "relationship_to_event": "Funding round.",
             "supporting_signals": ["S1", "S99"], "evidence": ["Level is VP"], "uncertainty": ["Tenure unknown"],
             "lenses": {"economic": {"assessment": "strong", "note": "x"}, "technical": {"assessment": "bogus", "note": "y"}}, "counterpoints": ["Not confirmed"]},
            {"ref": "B1", "rank": 2, "priority": "medium", "role": "invented_role", "why": "CRO.", "supporting_signals": []},
            {"ref": "B77", "rank": 3, "priority": "high", "role": "economic_buyer", "why": "ghost"},
        ],
    })


def analyse(client):
    resp = post(client, "/api/analyses", {"domain": DOMAIN})
    assert resp.status_code == 202
    job = wait_for(client, resp.get_json()["job_id"])
    assert job["status"] == "done", job
    return client.get(f"/api/analyses/{job['analysis_id']}").get_json()["analysis"]


# --- signals proxy -----------------------------------------------------------------------------
def test_signals_need_login(client):
    assert client.get(f"/api/signals?domain={DOMAIN}").status_code == 401


def test_signals_returns_events_and_no_key(authed):
    body = authed.get(f"/api/signals?domain={DOMAIN}").get_json()
    assert body["events"] and body["domain"] == DOMAIN
    assert "test-key" not in str(body)


@pytest.mark.edge
@pytest.mark.parametrize("query", ["", "?domain=", "?domain=not a domain", "?domain=localhost", "?domain=ibm.com&from=2026-13-40", "?domain=ibm.com&from=2026-02-01&until=2026-01-01"])
def test_signals_rejects_bad_input(authed, query):
    resp = authed.get("/api/signals" + query)
    assert resp.status_code == 422
    assert resp.get_json()["error"]["message"]


@pytest.mark.edge
def test_signals_upstream_failure_is_a_clear_message(authed, smarte):
    smarte.fail["news_events"] = SmarteError("timeout", "slow")
    resp = authed.get(f"/api/signals?domain={DOMAIN}")
    assert resp.status_code >= 500 or resp.status_code in (429, 502, 504)
    assert resp.get_json()["error"]["message"]


@pytest.mark.edge
@pytest.mark.parametrize("raw,expected", [("https://www.IBM.com/path?x=1", "ibm.com"), ("sub.example.co.uk:8080", "sub.example.co.uk"), ("a b.com", None), ("http://", None), (None, None), (42, None), ("192.168.0.1", None)])
def test_clean_domain(raw, expected):
    assert clean_domain(raw) == expected


@pytest.mark.edge
@pytest.mark.parametrize("data", [None, "x", [], {}, {"data": None}, {"data": {"news_events": "nope"}}, [{"no_title": 1}], [1, 2]])
def test_normalize_news_events_never_crashes(data):
    assert normalize_news_events(data)["events"] == []


def test_normalize_news_events_reads_the_live_shape():
    # Field names as observed from the live endpoint (placeholder values).
    live = {"company_guid": "X", "company_domain": "example.com", "status": "success", "message": "ok",
            "data": {"news_events": [{"id": "1", "title": "Opens office", "description": "d", "category": "Growth & Expansion", "url": "https://example.com/n", "publishedDate": "2026-11-02"}]}}
    out = normalize_news_events(live)
    assert out["events"][0]["found_at"] == "2026-11-02" and out["total_known"] is False and out["message"] == "ok"


def test_live_client_marks_full_pages_as_having_more():
    from gtm_studio.smarte import SmarteClient

    class Resp:
        status_code = 200
        headers = {}
        def json(self):
            return {"data": {"news_events": [{"title": f"t{i}"} for i in range(5)]}}

    class Sess:
        def __init__(self):
            self.headers = None
        def get(self, url, params, headers, timeout):
            self.headers, self.url = headers, url
            return Resp()

    sess = Sess()
    client = SmarteClient("main-key", session=sess, signals_api_key="signals-key", sleep=lambda s: None)
    out = client.news_events("https://www.Example.com/x", None, None, 1, 5)
    assert out["has_more"] is True and len(out["events"]) == 5
    assert sess.headers["Api-Key"] == "signals-key" and "main-key" not in sess.headers.values()
    assert sess.url.endswith("/api/v1/companies/example.com/fetch/news_events")


def test_normalize_news_events_reads_known_shapes():
    nested = {"data": {"news_events": [{"id": 7, "title": "Raises funds", "category": "Funding & IPO", "found_at": "2026-01-02", "url": "https://example.com/a"}]}, "totalCount": 9}
    out = normalize_news_events(nested)
    assert out["total"] == 9 and out["events"][0]["category"] == "Funding & IPO" and out["events"][0]["description"] is None
    assert normalize_news_events([{"headline": "H", "sourceUrl": "https://example.com"}])["events"][0]["url"] == "https://example.com"


# --- evaluation cleaning -----------------------------------------------------------------------
@pytest.mark.edge
def test_clean_evaluation_drops_unknown_refs_and_values():
    raw = {"buyers": [{"ref": "B1", "rank": 5, "priority": "urgent", "role": "king", "supporting_signals": ["S1", "S9"], "lenses": {"economic": {"assessment": "huge"}}},
                      {"ref": "B1", "rank": 1}, {"ref": "ZZ"}, "junk", {"ref": "B2", "rank": 2}]}
    out = clean_evaluation(raw, ["B1", "B2"], ["S1"])
    assert set(out["buyers"]) == {"B1", "B2"}
    b1 = out["buyers"]["B1"]
    assert b1["priority"] == "medium" and b1["role"] == "unclear" and b1["supporting_signals"] == ["S1"]
    assert b1["lenses"]["economic"]["assessment"] == "unclear"
    assert [out["buyers"][r]["rank"] for r in ("B1", "B2")] == [2, 1]  # first B1 kept (rank 5), B2 (rank 2) outranks it


@pytest.mark.edge
@pytest.mark.parametrize("raw", [None, [], {}, {"buyers": "x"}, {"buyers": []}, {"buyers": [{"ref": "Q"}]}])
def test_clean_evaluation_returns_none_when_unusable(raw):
    assert clean_evaluation(raw, ["B1"], []) is None


# --- analysis flow -----------------------------------------------------------------------------
def test_analysis_combines_signals_buyers_and_ai(authed, llm):
    scripted_reply(llm)
    saved = analyse(authed)
    assert saved["signals"] and saved["signals_via"].startswith("SMARTe Signals")
    assert [b["ref"] for b in saved["buyers"]][:2] == ["B2", "B1"]  # AI rank decides the order
    top = saved["buyers"][0]["ai"]
    assert top["supporting_signals"] == ["S1"]  # S99 does not exist and is dropped
    assert saved["ai"]["used"] and saved["ai"]["recommendation"]["ref"] == "B2"
    assert all("name" not in b and "email" not in b for b in saved["buyers"])


def test_analysis_without_ai_still_returns_buyers(authed, llm):
    llm.enabled = False
    saved = analyse(authed)
    assert saved["buyers"] and not saved["ai"]["used"] and all(b["ai"] is None for b in saved["buyers"])
    assert any("AI is not set up" in w for w in saved["warnings"])


@pytest.mark.edge
def test_analysis_survives_ai_failure(authed, llm):
    from gtm_studio.llm import LLMError
    llm.error = LLMError("timeout", "slow")
    saved = analyse(authed)
    assert saved["buyers"] and not saved["ai"]["used"] and saved["warnings"]


@pytest.mark.edge
def test_analysis_falls_back_to_account_signal_api(authed, smarte, llm):
    smarte.fail["news_events"] = SmarteError("upstream", "down")
    saved = analyse(authed)
    assert saved["signals_via"] == "SMARTe Account Signal API"
    assert any("news_events" in w for w in saved["warnings"])


@pytest.mark.edge
def test_analysis_credit_failure_is_reported_on_the_job(authed, smarte):
    smarte.fail["buying_group"] = SmarteError("credits", "no credits")
    job_id = post(authed, "/api/analyses", {"domain": DOMAIN}).get_json()["job_id"]
    job = wait_for(authed, job_id)
    assert job["status"] == "failed" and job["error"]
    assert any(s["state"] == "failed" for s in job["steps"])


@pytest.mark.edge
@pytest.mark.parametrize("body", [{}, {"domain": "   "}, {"domain": "no spaces allowed.com"}, {"name": ""}])
def test_start_analysis_needs_a_company(authed, body):
    assert post(authed, "/api/analyses", body).status_code == 422


def test_job_is_private_to_its_owner(authed):
    assert authed.get("/api/jobs/doesnotexist").status_code == 404


def test_mutations_need_csrf(authed):
    assert authed.post("/api/analyses", json={"domain": DOMAIN}).status_code == 403
    assert authed.patch("/api/pipeline/x.com", json={"stage": "review"}).status_code == 403


# --- pipeline ----------------------------------------------------------------------------------
def test_analysis_creates_pipeline_card_and_keeps_user_edits(authed, llm):
    scripted_reply(llm)
    saved = analyse(authed)
    card = authed.get("/api/pipeline").get_json()["cards"][0]
    assert card["domain"] == DOMAIN and card["stage"] == "discovered" and card["priority"] == "high" and card["analysis_id"] == saved["id"]
    resp = authed.patch(f"/api/pipeline/{DOMAIN}", json={"stage": "qualified", "notes": "Call after the board meeting."}, headers=authed.csrf)
    assert resp.status_code == 200
    analyse(authed)  # re-analysis must not reset the stage or notes
    again = authed.get("/api/pipeline").get_json()["cards"][0]
    assert again["stage"] == "qualified" and again["notes"] == "Call after the board meeting." and again["analysis_id"] != saved["id"]


@pytest.mark.edge
@pytest.mark.parametrize("body", [{"stage": "won"}, {"priority": "urgent"}, {"notes": "x" * 2001}, {"notes": 5}])
def test_pipeline_rejects_bad_values(authed, body):
    post(authed, "/api/pipeline", {"domain": "example.com"})
    assert authed.patch("/api/pipeline/example.com", json=body, headers=authed.csrf).status_code == 422


def test_pipeline_add_remove_and_unknown(authed):
    assert post(authed, "/api/pipeline", {"domain": "example.com", "name": "Example"}).status_code == 201
    assert authed.delete("/api/pipeline/example.com", headers=authed.csrf).status_code == 200
    assert authed.delete("/api/pipeline/example.com", headers=authed.csrf).status_code == 404
    assert authed.patch("/api/pipeline/never.com", json={"stage": "review"}, headers=authed.csrf).status_code == 404


# --- dashboard and analytics -------------------------------------------------------------------
@pytest.mark.edge
def test_overview_and_analytics_work_on_an_empty_database(authed):
    ov = authed.get("/api/overview").get_json()
    assert ov["kpis"]["companies_analysed"] == 0 and ov["recent_signals"] == [] and ov["kpis"]["last_analysis_at"] is None
    an = authed.get("/api/analytics").get_json()
    assert an["companies"] == 0 and all(row["count"] == 0 for row in an["opportunity_distribution"])


def test_overview_and_analytics_count_stored_results(authed, llm):
    scripted_reply(llm)
    saved = analyse(authed)
    ov = authed.get("/api/overview").get_json()
    assert ov["kpis"]["companies_analysed"] == 1
    assert ov["kpis"]["signals_detected"] == len(saved["signals"])
    assert ov["kpis"]["buyers_identified"] == len(saved["buyers"])
    assert ov["kpis"]["high_priority_opportunities"] == 1
    an = authed.get("/api/analytics").get_json()
    assert sum(r["count"] for r in an["buyer_levels"]) == len(saved["buyers"])
    assert {"label": "high", "count": 1} in an["buyer_priorities"]


def test_latest_analysis_lookup(authed, llm):
    assert authed.get(f"/api/analyses/latest?domain={DOMAIN}").get_json() == {"analysis": None}
    saved = analyse(authed)
    assert authed.get(f"/api/analyses/latest?domain={DOMAIN}").get_json()["analysis"]["id"] == saved["id"]
    assert authed.get("/api/analyses/nope").status_code == 404


@pytest.mark.edge
def test_adding_an_analysed_company_again_keeps_its_analysis(authed, app):
    app.extensions["gtm"].store.add_to_pipeline("example.com", "Example", "high", "analysis-1", "judge")
    card = post(authed, "/api/pipeline", {"domain": "example.com"}).get_json()["card"]
    assert card["analysis_id"] == "analysis-1"
    assert card["company_name"] == "Example"
