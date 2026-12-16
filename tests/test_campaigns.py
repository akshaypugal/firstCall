"""Execute stage: campaign plans from pipeline companies, CRM CSV export, and market-size breakdowns."""
import csv
import io
import json
import threading

import pytest

from gtm_studio.llm import LLMError

from conftest import post
from test_messaging import make_analysis, use
from test_mirrorfish_api import DOMAIN, wait_for


class SeqLLM:
    def __init__(self, reply=None, error=None, enabled=True):
        self.enabled, self.reply, self.error, self.lock, self.calls = enabled, reply, error, threading.Lock(), 0

    def complete_json(self, system, user, max_tokens=900):
        facts = json.loads(user[len("<data>"):-len("</data>")])
        if not facts.get("sequence_task"):
            return {}
        with self.lock:
            self.calls += 1
        if self.error:
            raise self.error
        return self.reply(facts) if callable(self.reply) else self.reply


def good_reply(facts):
    return {"steps": [{"day": s["day"], "channel": s["channel"], "subject": "=HYPERLINK(\"x\")" if i == 0 else "Next", "body": f"Hi {{{{first_name}}}}, step {i + 1}"} for i, s in enumerate(facts["plan"])]}


def build(authed, **body):
    spec = {"name": "Q1 fintech", "domains": [DOMAIN], "tone": "direct", "touches": 3, "product": "Revenue analytics", **body}
    resp = post(authed, "/api/campaigns", spec)
    assert resp.status_code == 202, resp.get_json()
    job = wait_for(authed, resp.get_json()["job_id"])
    assert job["status"] == "done", job
    return authed.get(f"/api/campaigns/{job['result_id']}").get_json()["campaign"]


def test_campaign_targets_the_analysed_buyer_with_one_ai_call_per_company(app, authed):
    make_analysis(authed)
    llm = SeqLLM(reply=good_reply)
    use(app, llm)
    c = build(authed)
    item = c["items"][0]
    assert llm.calls == 1 and item["ai_used"] is True
    assert [s["channel"] for s in item["steps"]] == ["email", "linkedin", "email"] and [s["day"] for s in item["steps"]] == [1, 4, 9]
    assert item["steps"][1]["subject"] == ""  # linkedin steps have no subject
    assert item["target"]["method"].startswith("First buyer in SMARTe")  # no AI ranking in this analysis


def test_csv_export_has_no_contact_fields_and_neutralises_formulas(app, authed):
    make_analysis(authed)
    use(app, SeqLLM(reply=good_reply))
    c = build(authed)
    resp = authed.get(f"/api/campaigns/{c['id']}/export")
    assert resp.status_code == 200 and resp.mimetype == "text/csv" and "attachment" in resp.headers["Content-Disposition"]
    rows = list(csv.DictReader(io.StringIO(resp.get_data(as_text=True))))
    assert len(rows) == 3 and rows[0]["Company Domain Name"] == DOMAIN
    assert not any(h.lower() in ("email", "phone", "first name", "last name") for h in rows[0])
    assert rows[0]["Subject"].startswith("'=")


@pytest.mark.edge
def test_without_ai_every_sequence_is_a_template(app, authed):
    make_analysis(authed)
    use(app, SeqLLM(enabled=False))
    c = build(authed, touches=2, tone="formal")
    item = c["items"][0]
    assert item["ai_used"] is False and len(item["steps"]) == 2 and item["steps"][0]["body"].startswith("Hi {{first_name}}")
    assert any("template" in w for w in c["warnings"])


@pytest.mark.edge
def test_ai_failure_or_short_answer_falls_back_to_template(app, authed):
    make_analysis(authed)
    use(app, SeqLLM(reply={"steps": [{"day": 1, "channel": "email", "body": "only one"}]}))
    assert build(authed)["items"][0]["ai_used"] is False
    use(app, SeqLLM(error=LLMError("timeout", "slow")))
    item = build(authed)["items"][0]
    assert item["ai_used"] is False and "Template used" in item["note"]


@pytest.mark.edge
def test_unanalysed_company_is_skipped_with_a_reason(app, authed):
    use(app, SeqLLM(reply=good_reply))
    c = build(authed, domains=["never-analysed.example.com"])
    assert c["items"][0]["skipped"] and "analysed" in c["items"][0]["skipped"]
    assert authed.get(f"/api/campaigns/{c['id']}/export").get_data(as_text=True).count("\n") == 1  # header only


@pytest.mark.edge
@pytest.mark.parametrize("body", [{"name": ""}, {"tone": "loud"}, {"domains": []}, {"domains": ["not a domain"]}, {"touches": 0}, {"touches": "x"},
                                  {"domains": [f"c{i}.example.com" for i in range(11)]}, {"product": 5}])
def test_campaign_rejects_bad_input(authed, body):
    spec = {"name": "x", "domains": [DOMAIN], "tone": "direct", "touches": 1, **body}
    assert post(authed, "/api/campaigns", spec).status_code == 422


def test_campaign_routes_need_login_and_csrf(client, authed):
    assert client.get("/api/campaigns").status_code == 401
    assert client.get("/api/campaigns/x/export").status_code == 401
    assert authed.post("/api/campaigns", json={}).status_code == 403
    assert authed.get("/api/campaigns/nope").status_code == 404


def test_market_size_breakdown_choice(authed, smarte):
    filters = {"company": {"industry": {"include": ["Financial Services"]}}, "person": {}}
    assert post(authed, "/api/icp/size", {"filters": filters, "aggregateBy": "industry"}).get_json()["aggregate_by"] == "industry"
    assert post(authed, "/api/icp/size", {"filters": filters, "aggregateBy": "salary"}).status_code == 422
