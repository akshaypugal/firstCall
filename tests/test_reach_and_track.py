"""Signals subscribe (track a company), the Discover fallback for buyers, and on-demand contact reveal."""
import pytest

from gtm_studio.demo import COMPANIES, SIGNALS
from gtm_studio.smarte import SmarteClient, SmarteError

from conftest import post
from test_clients_config import Resp, Session
from test_mirrorfish_api import DOMAIN, analyse, wait_for

QUIET = next(c["website"] for c in COMPANIES if not SIGNALS.get(c["id"]))  # a demo company with no news


def run(authed, domain):
    resp = post(authed, "/api/analyses", {"domain": domain})
    job = wait_for(authed, resp.get_json()["job_id"])
    assert job["status"] == "done", job
    return authed.get(f"/api/analyses/{job['analysis_id']}").get_json()["analysis"]


# ---- analysis job --------------------------------------------------------------------------------
def test_company_without_news_is_subscribed_in_signals(authed, smarte):
    a = run(authed, QUIET)
    assert a["signals"] == [] and "subscribe_signals" in smarte.calls
    assert any("SMARTe Signals" in w and "No news" in w for w in a["warnings"])


def test_company_with_news_is_not_subscribed_again(authed, smarte):
    analyse(authed)
    assert "subscribe_signals" not in smarte.calls


def test_subscribe_failure_only_warns(authed, smarte):
    smarte.fail["subscribe_signals"] = SmarteError("upstream", "down")
    a = run(authed, QUIET)
    assert any("could not be made" in w for w in a["warnings"])


@pytest.mark.parametrize("error", [SmarteError("upstream", "500"), SmarteError("forbidden", "agent disabled")])
def test_buying_group_failure_falls_back_to_discover_people(authed, smarte, error):
    smarte.fail["buying_group"] = error
    a = analyse(authed)
    assert a["buyers"] and all(b["source"] == "discover" and b["contact_ref"] for b in a["buyers"])
    assert "SMARTe Discover (people at this company)" in a["sources"]
    assert any("Buying Group agent did not answer" in w for w in a["warnings"])


def test_buying_group_buyers_have_no_contact_ref(authed):
    a = analyse(authed)
    assert all(b["source"] == "buying_group" and not b.get("contact_ref") for b in a["buyers"])


# ---- contact reveal ------------------------------------------------------------------------------
def test_reveal_contact_for_a_discover_buyer_is_not_stored(app, authed, smarte):
    smarte.fail["buying_group"] = SmarteError("upstream", "500")
    a = analyse(authed)
    resp = post(authed, f"/api/analyses/{a['id']}/buyers/{a['buyers'][0]['ref']}/contact", {})
    assert resp.status_code == 200 and resp.headers["Cache-Control"] == "no-store"
    contact = resp.get_json()["contact"]
    assert contact["email"].endswith("@example.com") and contact["full_name"]
    stored = authed.get(f"/api/analyses/{a['id']}").get_json()["analysis"]
    assert contact["email"] not in str(stored)


def test_reveal_refuses_buying_group_buyers_and_unknown_refs(authed):
    a = analyse(authed)
    assert post(authed, f"/api/analyses/{a['id']}/buyers/{a['buyers'][0]['ref']}/contact", {}).status_code == 422
    assert post(authed, f"/api/analyses/{a['id']}/buyers/B99/contact", {}).status_code == 404
    assert post(authed, "/api/analyses/nope/buyers/B1/contact", {}).status_code == 404


def test_reveal_needs_login_and_csrf_and_has_an_hourly_cap(client, authed, smarte, monkeypatch):
    assert client.post("/api/analyses/x/buyers/B1/contact").status_code in (401, 403)
    smarte.fail["buying_group"] = SmarteError("upstream", "500")
    a = analyse(authed)
    url = f"/api/analyses/{a['id']}/buyers/B1/contact"
    assert authed.post(url, json={}).status_code == 403  # no CSRF token
    import gtm_studio.api as api_mod
    monkeypatch.setattr(api_mod, "CONTACT_LIMIT_PER_HOUR", 1)
    api_mod._contact_calls.clear()
    assert post(authed, url, {}).status_code == 200
    assert post(authed, url, {}).status_code == 429


# ---- track route ---------------------------------------------------------------------------------
def test_track_route_with_and_without_a_guid(authed, smarte):
    out = post(authed, "/api/signals/subscribe", {"domain": DOMAIN, "company_guid": "ABC123"}).get_json()
    assert out["status"] in ("subscribed", "already_subscribed") and "enrich_company" not in smarte.calls
    assert post(authed, "/api/signals/subscribe", {"domain": DOMAIN}).status_code == 200
    assert "enrich_company" in smarte.calls


@pytest.mark.parametrize("body", [{"domain": ""}, {"domain": "not a domain"}, {"domain": DOMAIN, "company_guid": "x y"}, {"domain": DOMAIN, "company_guid": 5}])
def test_track_route_rejects_bad_input(authed, body):
    assert post(authed, "/api/signals/subscribe", body).status_code == 422


def test_signals_response_carries_the_company_guid(authed):
    assert authed.get(f"/api/signals?domain={DOMAIN}").get_json()["company_guid"]


# ---- client contract (shapes verified live) --------------------------------------------------------
def make(*queue):
    session = Session(*queue)
    return SmarteClient("k", session=session, signals_api_key="sk", sleep=lambda s: None), session


def test_client_subscribe_sends_documented_fields_and_treats_409_as_tracked():
    api, session = make(Resp(200, {"status": "success", "message": "Company domain 'hubspot.com' successfully subscribed"}),
                        Resp(409, {"status": "error", "code": 409, "type": "conflict", "message": "already subscribed"}))
    assert api.subscribe_signals("https://www.HubSpot.com/", "028DE516C10FA5A5")["status"] == "subscribed"
    sent = session.sent[0]
    assert sent["url"].endswith("/signals/v1/domains/subscribe") and sent["json"] == {"company_guid": "028DE516C10FA5A5", "company_domain": "hubspot.com"}
    assert sent["headers"]["Api-Key"] == "sk" if "Api-Key" in sent["headers"] else "sk" in sent["headers"].values()
    assert api.subscribe_signals("hubspot.com", "028DE516C10FA5A5")["status"] == "already_subscribed"
    with pytest.raises(SmarteError):
        api.subscribe_signals("hubspot.com", "")


def test_client_people_at_company_maps_discover_preview():
    body = {"totalRecords": 343, "data": [{"person": {"personId": "P1", "experienceId": "E1", "jobTitle": "VP, Global SMB", "seniorityLevel": ["VP"], "department": ["Sales"], "workCountry": "Ireland", "hasEmail": "yes", "hasMobile": "maybe"}}]}
    api, session = make(Resp(200, body))
    out = api.people_at_company("028DE516C10FA5A5")
    assert out["total"] == 343 and out["buyers"][0] == {"id": "E1", "title": "VP, Global SMB", "level": "VP", "function": "Sales", "sub_function": None, "country": "Ireland", "has_email": "yes", "has_mobile": "maybe"}
    assert session.sent[0]["json"]["personFilters"]["seniorityLevel"]["include"] == ["VP", "Head", "Director"]


def test_client_enrich_person_reads_current_experience():
    body = [{"personId": "P1", "fullName": "Ada Example", "firstName": "Ada", "lastName": "Example", "linkedinUrl": "https://linkedin.com/in/ada-example", "enrichmentStatus": "active",
             "currentExperience": [{"experienceId": "E9", "email": "other@example.com"}, {"experienceId": "E1", "email": "ada@example.com", "workPhone": "+1 555 0100", "jobTitle": "VP"}]}]
    api, session = make(Resp(200, body))
    c = api.enrich_person("E1")
    assert session.sent[0]["json"] == {"experienceId": "E1"}
    assert c["email"] == "ada@example.com" and c["work_phone"] == "+1 555 0100" and c["full_name"] == "Ada Example" and c["linkedin_url"].startswith("https://")
    with pytest.raises(SmarteError):
        api.enrich_person("bad id!")


def test_client_enrich_company_reads_the_nested_live_shape():
    body = {"enrichmentStatus": "company match", "smarteTransactionId": "t1", "company": {"companyId": "028DE516C10FA5A5", "companyName": "HubSpot", "companyWebsite": "hubspot.com"}}
    api, _ = make(Resp(200, body))
    out = api.enrich_company(website="hubspot.com")
    assert out["company_id"] == "028DE516C10FA5A5" and out["name"] == "HubSpot"


def test_audience_route_serves_the_saved_simulation_or_explains(authed, client, tmp_path, monkeypatch):
    import json as _json
    import gtm_studio.api as api_mod
    assert client.get("/api/audience").status_code == 401
    monkeypatch.setattr(api_mod, "AUDIENCE_FILE", tmp_path / "missing.json")
    assert authed.get("/api/audience").status_code == 404
    f = tmp_path / "sim.json"
    f.write_text(_json.dumps({"seed_personas": [{"role": "VP of Sales"}], "report": {"markdown": "# Report"}}), encoding="utf-8")
    monkeypatch.setattr(api_mod, "AUDIENCE_FILE", f)
    assert authed.get("/api/audience").get_json()["simulation"]["report"]["markdown"] == "# Report"
