from datetime import datetime, timedelta, timezone

import pytest

from gtm_studio.filters import heuristic_icp, sanitize_company_filters, sanitize_filters
from gtm_studio.scoring import combine, fit_score, parse_range, signal_score, tier

NOW = datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc)


def _stamp(days):
    return (NOW - timedelta(days=days)).strftime("%Y-%m-%d %H:%M:%S.0")


def test_sanitize_keeps_supported_fields_and_normalises_countries():
    clean, dropped = sanitize_company_filters(
        {"country": ["US", "uk"], "industry": {"include": ["Banking"], "exclude": ["Gambling"]}, "globalHeadCount": {"custom": {"min": 200, "max": 1000}}}
    )
    assert clean["country"] == {"include": ["United States", "United Kingdom"]}
    assert clean["industry"] == {"include": ["Banking"], "exclude": ["Gambling"]}
    assert clean["globalHeadCount"] == {"custom": {"min": 200, "max": 1000}}
    assert dropped == []


@pytest.mark.edge
def test_sanitize_drops_unknown_and_invalid_fields_and_reports_them():
    clean, dropped = sanitize_company_filters(
        {"hackerField": {"include": ["x"]}, "industry": {"include": []}, "locationWithinMiles": 5000, "isSubsidiary": "maybe", "country": 7}
    )
    assert clean == {}
    assert sorted(dropped) == ["country", "hackerField", "industry", "isSubsidiary", "locationWithinMiles"]


@pytest.mark.edge
def test_sanitize_limits_values_and_sends_both_bounds():
    clean, _ = sanitize_company_filters({"industry": [f"v{i}" for i in range(40)], "globalHeadCount": {"custom": {"min": 500}}, "totalFundingAmount": {"min": 10, "max": 5}})
    assert len(clean["industry"]["include"]) == 10
    assert clean["globalHeadCount"]["custom"]["min"] == 500 and clean["globalHeadCount"]["custom"]["max"] > 500
    assert clean["totalFundingAmount"] == {"min": 5, "max": 10}


@pytest.mark.edge
def test_sanitize_filters_handles_garbage_input():
    assert sanitize_filters("not a dict") == ({"company": {}, "person": {}}, [])
    assert sanitize_filters({"company": ["x"], "person": 3})[0] == {"company": {}, "person": {}}


def test_heuristic_parser_reads_country_size_and_keywords():
    result = heuristic_icp("Mid-size US fintech companies, 200 to 1,000 staff")
    company = result["company"]
    assert company["country"]["include"] == ["United States"]
    assert company["globalHeadCount"]["custom"] == {"min": 200, "max": 1000}
    assert company["companyKeywords"]["include"] == ["fintech"]


@pytest.mark.edge
def test_heuristic_parser_returns_nothing_for_nonsense():
    assert heuristic_icp("asdf qwer zxcv")["company"] == {}
    assert heuristic_icp("")["company"] == {}


def test_parse_range_handles_labels():
    assert parse_range("201 to 500") == (201, 500)
    assert parse_range("1,000+") == (1000, float("inf"))
    assert parse_range("nonsense") is None


def test_fit_score_rewards_matches_and_explains_them():
    criteria = {"industry": {"include": ["Financial Services"]}, "globalHeadCount": {"custom": {"min": 200, "max": 1000}}, "country": {"include": ["United States"]}}
    good = fit_score({"industry": "Financial Services", "employee_count": 420.0, "country": "United States"}, criteria)
    bad = fit_score({"industry": "Retail", "employee_count": 20.0, "country": "India"}, criteria)
    assert good["score"] == 100
    assert any("Size fits" in r for r in good["reasons"])
    assert bad["score"] == 0
    assert any("outside" in g for g in bad["gaps"])


@pytest.mark.edge
def test_fit_score_does_not_penalise_unknown_data():
    criteria = {"industry": {"include": ["Software"]}, "globalHeadCount": {"custom": {"min": 10, "max": 100}}}
    result = fit_score({"industry": "Software"}, criteria)
    assert result["score"] == 100
    assert "Company size unknown" in result["gaps"]


def test_keyword_filters_do_not_count_against_an_accounts_industry():
    criteria = {"companyKeywords": {"include": ["fintech"]}, "country": {"include": ["United States"]}}
    result = fit_score({"industry": "Financial Services", "country": "United States"}, criteria)
    assert result["score"] == 100
    assert not any("Industry" in g for g in result["gaps"])


@pytest.mark.edge
def test_fit_score_without_comparable_criteria_is_neutral():
    assert fit_score({"industry": "Software"}, {})["score"] == 50


def test_signal_score_prefers_recent_high_value_signals():
    hot = signal_score([{"category": "Funding & IPO", "title": "t", "timestamp": _stamp(5)}], NOW)
    old = signal_score([{"category": "Funding & IPO", "title": "t", "timestamp": _stamp(200)}], NOW)
    minor = signal_score([{"category": "Recognition", "title": "t", "timestamp": _stamp(5)}], NOW)
    assert hot["score"] > minor["score"] > old["score"] == 0
    assert hot["recent_30d"] == 1 and hot["top"][0]["age_days"] == 5


@pytest.mark.edge
def test_signal_score_with_no_signals_is_zero():
    assert signal_score([], NOW)["score"] == 0


def test_combine_weights_and_fit_only_fallback():
    fit = {"score": 80}
    assert combine(fit, {"score": 50}) == {"score": 68, "tier": "Warm"}
    assert combine(fit, None) == {"score": 80, "tier": "Hot"}
    assert [tier(s) for s in (70, 69, 45, 44)] == ["Hot", "Warm", "Warm", "Cold"]


@pytest.mark.edge
@pytest.mark.parametrize("text, expected", [
    ("US fintech 1k to 5k employees", {"min": 1000, "max": 5000}),
    ("US fintech 1k-5k staff", {"min": 1000, "max": 5000}),
    ("US fintech 500 to 2k staff", {"min": 500, "max": 2000}),
])
def test_heuristic_parser_scales_k_on_both_ends(text, expected):
    assert heuristic_icp(text)["company"]["globalHeadCount"]["custom"] == expected
