"""Plan, Target and Measure modules: lookalikes, competitor customers, territories, win/loss."""
import pytest
from conftest import post

from gtm_studio.llm import LLMError
from gtm_studio.smarte import SmarteError

NORTHWIND, LUMEN, HARBOR, CINDER, ALDER = (f"{n}.example.com" for n in ("northwind", "lumen", "harbor", "cinder", "alder"))


def error(resp):
    return resp.get_json()["error"]["code"]


# ---- Lookalike accounts ------------------------------------------------------------------------
def test_lookalikes_share_the_pattern_and_leave_out_the_seeds(authed):
    data = post(authed, "/api/plan/lookalikes", {"domains": f"{NORTHWIND}, https://www.{LUMEN}/about"}).get_json()
    assert [i["label"] for i in data["pattern"]["industries"]] == ["Financial Services"]
    assert data["pattern"]["size"] == {"min": 420, "max": 760}
    names = [r["name"] for r in data["items"]]
    assert names == ["Orbit Treasury (demo)"]  # same industry, country and size range
    assert data["items"][0]["similarity"] == 100
    assert data["filters"]["company"]["globalHeadCount"]["custom"] == {"min": 210, "max": 1520}


def test_lookalikes_drop_a_filter_when_nothing_matches(authed):
    data = post(authed, "/api/plan/lookalikes", {"domains": ["meridian.example.com", "brightpath.example.com"]}).get_json()
    assert data["items"] == []  # the only logistics and healthcare companies are the seeds
    assert "country, company size" in data["warnings"][0]


def test_one_unknown_seed_is_reported_and_the_rest_still_work(authed):
    data = post(authed, "/api/plan/lookalikes", {"domains": [NORTHWIND, "nobody.example.com"]}).get_json()
    assert data["warnings"][0] == "nobody.example.com: SMARTe has no match."
    assert len(data["seeds"]) == 1


@pytest.mark.edge
@pytest.mark.parametrize("domains, code", [("", "no_companies"), (None, "no_companies"), (["not a site"], "no_companies"), ([f"c{i}.example.com" for i in range(11)], "too_many_companies"), (["nobody.example.com"], "no_match")])
def test_lookalikes_refuse_bad_seed_lists(authed, domains, code):
    assert error(post(authed, "/api/plan/lookalikes", {"domains": domains})) == code


@pytest.mark.edge
def test_lookalikes_show_the_real_reason_when_credits_run_out(authed, smarte):
    smarte.fail["enrich_company"] = SmarteError("credits", "none left")
    resp = post(authed, "/api/plan/lookalikes", {"domains": [NORTHWIND]})
    assert (resp.status_code, error(resp)) == (503, "smarte_credits")


# ---- Competitor customers ----------------------------------------------------------------------------
def test_competitor_customers_lists_users_of_the_product(authed, llm):
    llm.replies = [{"angle": "Ask about reporting.", "questions": ["What is manual?"], "avoid": ["Do not criticise it."]}]
    data = post(authed, "/api/plan/competitors", {"competitor": "HubSpot", "product": "Example CRM"}).get_json()
    assert data["total"] == 5 and data["matched_on"] == "product"
    assert data["plays_source"] == "ai" and data["plays"]["angle"] == "Ask about reporting."
    assert "HubSpot" in llm.calls[0]["user"]


def test_competitor_search_falls_back_to_the_vendor_name(authed):
    data = post(authed, "/api/plan/competitors", {"competitor": "Amazon"}).get_json()
    assert (data["matched_on"], data["total"]) == ("vendor", 1)


def test_competitor_search_keeps_the_market_filter(authed):
    body = {"competitor": "HubSpot", "filters": {"company": {"industry": {"include": ["Insurance"]}}, "person": {}}}
    assert [r["name"] for r in post(authed, "/api/plan/competitors", body).get_json()["items"]] == ["Harbor Cover (demo)"]


@pytest.mark.edge
def test_competitor_talking_points_use_a_template_when_ai_fails(authed, llm):
    llm.error = LLMError("timeout", "slow")
    data = post(authed, "/api/plan/competitors", {"competitor": "HubSpot"}).get_json()
    assert data["plays_source"] == "template" and "timed out" in data["warnings"][0]


@pytest.mark.edge
def test_unknown_competitor_returns_zero_and_never_calls_ai(authed, llm):
    data = post(authed, "/api/plan/competitors", {"competitor": "NoSuchTool"}).get_json()
    assert data["total"] == 0 and data["plays"] is None and llm.calls == []
    assert error(post(authed, "/api/plan/competitors", {"competitor": " "})) == "no_competitor"


# ---- Territory planner ---------------------------------------------------------------------------------
MARKET = {"company": {"globalHeadCount": {"custom": {"min": 1, "max": 5000}}}, "person": {}}


def test_territories_assign_every_company_once_and_stay_balanced(authed):
    data = post(authed, "/api/target/territories", {"filters": MARKET, "reps": "Ana team, Ben team, Cy team"}).get_json()
    assert sum(p["accounts"] for p in data["plan"]) == data["assigned"] == data["total"] == 12 * 140
    assert [p["rep"] for p in data["plan"]] == ["Ana team", "Ben team", "Cy team"]
    assert data["balance"] >= 80
    assert any(s["label"] == "United States" and s["parts"] == 2 for p in data["plan"] for s in p["segments"])


def test_territories_can_split_by_region(authed):
    data = post(authed, "/api/target/territories", {"filters": MARKET, "reps": ["A", "B"], "splitBy": "companyRegion"}).get_json()
    assert {s["label"] for p in data["plan"] for s in p["segments"]} == {"North America", "EMEA", "APAC"}


@pytest.mark.edge
@pytest.mark.parametrize("change, code", [({"reps": ""}, "bad_reps"), ({"reps": [f"R{i}" for i in range(13)]}, "bad_reps"), ({"filters": {}}, "no_criteria"), ({"splitBy": "shoe size"}, "bad_split"), ({"filters": {"company": {"country": {"include": ["Norway"]}}}}, "no_market")])
def test_territories_refuse_bad_input(authed, change, code):
    assert error(post(authed, "/api/target/territories", {"filters": MARKET, "reps": "A, B", **change})) == code


# ---- Win/loss patterns -------------------------------------------------------------------------------------
def test_win_loss_finds_the_trait_that_separates_the_lists(authed):
    data = post(authed, "/api/measure/win-loss", {"won": f"{CINDER} {ALDER}", "lost": f"{LUMEN} quill.example.com"}).get_json()
    assert (data["won"], data["lost"], data["base_rate"]) == (2, 2, 50)
    helps = {(r["kind"], r["value"]): r for r in data["helps"]}
    hurts = {(r["kind"], r["value"]): r for r in data["hurts"]}
    assert helps[("Uses", "HubSpot")]["win_rate"] == 100 and helps[("Industry", "Software")]["lift"] == 50
    assert hurts[("Uses", "Salesforce Sales Cloud")]["win_rate"] == 0
    assert "hints, not proof" in data["warnings"][-1]


@pytest.mark.edge
def test_win_loss_refuses_overlap_and_unmatched_lists(authed):
    assert error(post(authed, "/api/measure/win-loss", {"won": HARBOR, "lost": HARBOR})) == "in_both"
    assert error(post(authed, "/api/measure/win-loss", {"won": HARBOR, "lost": "nobody.example.com"})) == "too_few"
    assert error(post(authed, "/api/measure/win-loss", {"won": HARBOR})) == "no_companies"
