"""Buyer-targeted message drafts: First Call panel targeting, fallbacks, validation. Placeholder data only."""
import json
import threading
import time

import pytest

from gtm_studio.llm import LLMError
from gtm_studio.modules.messaging import PANEL_SYSTEM

from conftest import post
from test_mirrorfish_api import DOMAIN, wait_for


class RoutedLLM:
    """Answers panel votes and drafts by prompt type, safe when the panel runs in parallel."""

    def __init__(self, picks=None, draft=None, error=None, enabled=True):
        self.enabled = enabled
        self.picks = picks or {}
        self.draft = draft
        self.error = error
        self.calls = []
        self.lock = threading.Lock()

    def complete_json(self, system, user, max_tokens=900):
        with self.lock:
            self.calls.append(system)
        if self.error:
            raise self.error
        facts = json.loads(user[len("<data>"):-len("</data>")])
        if "panel_lens" in facts:
            return self.picks.get(facts["panel_lens"], {"pick": "nope"})
        if facts.get("message_task"):
            return self.draft if self.draft is not None else {}
        return {}  # analysis evaluation: none, so buyers stay unranked


def make_analysis(authed):
    job_id = post(authed, "/api/analyses", {"domain": DOMAIN}).get_json()["job_id"]
    job = wait_for(authed, job_id)
    assert job["status"] == "done", job
    return job["analysis_id"]


def use(app, llm):
    app.extensions["gtm"].evaluator = llm


def message(authed, analysis_id, **body):
    return post(authed, f"/api/analyses/{analysis_id}/message", body)


DRAFT = {"subject": "Your new round", "body": "Hi {{first_name}},\n\nSaw the funding news. Worth a chat?", "angle": "Funding changes sales targets.", "used_signals": ["S1", "S42"]}


def test_panel_majority_picks_the_target_and_links_signals(app, authed):
    aid = make_analysis(authed)
    use(app, RoutedLLM(picks={"budget_owner": {"pick": "B1", "signal": "S1", "reason": "Owns revenue budget."},
                              "champion": {"pick": "B3", "signal": None, "reason": "Runs ops."},
                              "signal_timing": {"pick": "B1", "signal": "S2", "reason": "Expansion hits sales."}}, draft=DRAFT))
    out = message(authed, aid, tone="direct", product="Pipeline analytics").get_json()
    assert out["target"]["ref"] == "B1" and out["targeting"]["method"] == "mirrorfish_panel"
    assert out["targeting"]["tally"] == {"B1": 2, "B3": 1} and "2 of 3" in out["targeting"]["label"]
    assert [s["ref"] for s in out["signals"]] == ["S1", "S2"]  # signals cited by panelists who picked B1
    assert out["message"]["used_signals"] == ["S1"]  # S42 does not exist and is dropped
    assert out["why"] == "Owns revenue budget." and out["ai_used"] is True


@pytest.mark.edge
def test_panel_tie_is_broken_by_smarte_order(app, authed):
    aid = make_analysis(authed)
    use(app, RoutedLLM(picks={"budget_owner": {"pick": "B4"}, "champion": {"pick": "B2"}, "signal_timing": {"pick": "ghost"}}, draft=DRAFT))
    out = message(authed, aid).get_json()
    assert out["target"]["ref"] == "B2" and out["targeting"]["tally"] == {"B4": 1, "B2": 1}


def test_user_choice_skips_the_panel(app, authed):
    aid = make_analysis(authed)
    llm = RoutedLLM(draft=DRAFT)
    use(app, llm)
    out = message(authed, aid, buyer_ref="B5").get_json()
    assert out["target"]["ref"] == "B5" and out["targeting"]["method"] == "user"
    assert not any(c.startswith(PANEL_SYSTEM[:30]) for c in llm.calls)


@pytest.mark.edge
def test_without_ai_falls_back_to_smarte_buying_group_and_template(app, authed):
    aid = make_analysis(authed)
    use(app, RoutedLLM(enabled=False))
    out = message(authed, aid, tone="formal", product="Acme CRM").get_json()
    assert out["targeting"]["method"] == "smarte_buying_group" and out["target"]["ref"] == "B1"
    assert out["message"]["body"].startswith("Hi {{first_name}},") and "Acme CRM" in out["message"]["body"]
    assert out["ai_used"] is False and any("template" in w for w in out["warnings"])


@pytest.mark.edge
def test_ai_failure_still_returns_a_template(app, authed):
    aid = make_analysis(authed)
    use(app, RoutedLLM(error=LLMError("budget", "used up")))
    out = message(authed, aid).get_json()
    assert out["targeting"]["method"] == "smarte_buying_group" and out["message"]["subject"] and out["ai_used"] is False


@pytest.mark.edge
def test_draft_without_greeting_gets_the_placeholder(app, authed):
    aid = make_analysis(authed)
    use(app, RoutedLLM(draft={"subject": "Hello", "body": "Saw your news.", "used_signals": "S1"}))
    out = message(authed, aid, buyer_ref="B1").get_json()
    assert out["message"]["body"].startswith("Hi {{first_name}},") and out["message"]["used_signals"] == []


@pytest.mark.edge
@pytest.mark.parametrize("body,code", [({"tone": "angry"}, 422), ({"buyer_ref": "B99"}, 422), ({"buyer_ref": 3}, 422), ({"product": ["x"]}, 422)])
def test_message_rejects_bad_input(app, authed, body, code):
    aid = make_analysis(authed)
    use(app, RoutedLLM(enabled=False))
    assert message(authed, aid, **body).status_code == code


@pytest.mark.edge
def test_message_needs_login_csrf_and_a_real_analysis(app, client, authed):
    assert client.post("/api/analyses/x/message", json={}).status_code == 401
    assert authed.post("/api/analyses/x/message", json={}).status_code == 403
    assert message(authed, "doesnotexist").status_code == 404


@pytest.mark.edge
def test_analysis_without_buyers_explains_why(app, authed, smarte):
    from gtm_studio.smarte import SmarteError
    smarte.fail["buying_group"] = SmarteError("no_data", "none")
    smarte.fail["people_at_company"] = SmarteError("no_data", "none")  # and no Discover fallback either
    aid = make_analysis(authed)
    resp = message(authed, aid)
    assert resp.status_code == 422 and "buying group" in resp.get_json()["error"]["message"]
