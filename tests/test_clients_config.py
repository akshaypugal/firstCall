import pytest
import requests

from gtm_studio.config import Config, ConfigError, parse_users
from gtm_studio.limits import Pacer, SlidingWindow
from gtm_studio.llm import LLMClient, LLMError
from gtm_studio.smarte import SmarteClient, SmarteError, flatten_counts


class Resp:
    def __init__(self, status=200, body=None, headers=None):
        self.status_code = status
        self._body = body
        self.headers = headers or {}

    def json(self):
        if self._body is None:
            raise ValueError("no json")
        return self._body


class Session:
    def __init__(self, *queue):
        self.queue = list(queue)
        self.sent = []

    def post(self, url, json=None, headers=None, timeout=None):
        self.sent.append({"url": url, "json": json, "headers": headers})
        item = self.queue.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


def client(*queue, **kw):
    session = Session(*queue)
    return SmarteClient("k-123", session=session, pacer=Pacer(0), sleep=lambda s: None, **kw), session


def test_client_sends_the_key_headers_and_parses_discover_results():
    body = {"totalRecords": 2, "currentPage": 1, "totalPages": 1, "smarteTransactionId": "t1",
            "data": [{"company": {"companyId": "A", "companyName": "Alpha", "companyCountry": "France", "companyEmpRange": "51 to 200", "companyRevRange": "$10M"}}]}
    api, session = client(Resp(200, body))
    result = api.discover_companies({"industry": {"include": ["Banking"]}}, page=1, page_size=5)
    sent = session.sent[0]
    assert sent["url"] == "https://api.smarte.pro/v2/discover/company"
    assert sent["headers"]["apikey"] == "k-123" and sent["headers"]["Api-Key"] == "k-123"
    assert sent["json"]["pagination"] == {"pageNumber": 1, "pageSize": 5}
    assert result["items"] == [{"company_id": "A", "name": "Alpha", "country": "France", "revenue_range": "$10M", "employee_range": "51 to 200"}]
    assert result["total"] == 2


@pytest.mark.edge
def test_client_without_a_key_refuses_before_any_request():
    session = Session()
    api = SmarteClient("", session=session)
    with pytest.raises(SmarteError) as err:
        api.discover_companies({"industry": {"include": ["x"]}})
    assert err.value.kind == "not_configured" and session.sent == []


@pytest.mark.edge
def test_client_retries_a_rate_limit_then_succeeds():
    api, session = client(Resp(429, {"retryAfter": 1}), Resp(200, {"data": [], "totalRecords": 0}))
    assert api.discover_companies({"industry": {"include": ["x"]}})["items"] == []
    assert len(session.sent) == 2


@pytest.mark.edge
def test_client_gives_up_after_repeated_rate_limits():
    api, _ = client(Resp(429, {}), Resp(429, {}), Resp(429, {}))
    with pytest.raises(SmarteError) as err:
        api.discover_companies({"industry": {"include": ["x"]}})
    assert err.value.kind == "rate_limit"


@pytest.mark.edge
@pytest.mark.parametrize("status,kind", [(401, "auth"), (402, "credits"), (403, "forbidden"), (400, "bad_request"), (500, "upstream")])
def test_client_maps_error_statuses(status, kind):
    api, _ = client(Resp(status, {"errorCode": "X", "message": "m"}), Resp(status, {"errorCode": "X", "message": "m"}))
    with pytest.raises(SmarteError) as err:
        api.enrich_company(name="Alpha")
    assert err.value.kind == kind


@pytest.mark.edge
def test_client_maps_timeouts_and_connection_errors():
    api, _ = client(requests.Timeout())
    with pytest.raises(SmarteError) as err:
        api.enrich_company(name="Alpha")
    assert err.value.kind == "timeout"
    api, _ = client(requests.ConnectionError())
    with pytest.raises(SmarteError) as err:
        api.enrich_company(name="Alpha")
    assert err.value.kind == "upstream"


@pytest.mark.edge
def test_no_data_becomes_an_empty_result_for_discover_and_signals():
    api, _ = client(Resp(404, {"errorCode": "NO_DATA"}), Resp(404, {"errorCode": "NO_DATA"}))
    assert api.discover_companies({"industry": {"include": ["x"]}})["items"] == []
    assert api.account_signals(name="Alpha")["signals"] == []


def test_enrich_company_accepts_a_list_response_and_normalises_numbers():
    row = {"companyId": "A", "companyName": "Alpha", "companyEmpCount": "1,250", "companyTotalFunding": "5000000", "companyHqCountry": "Spain", "companyIndustry": "Software"}
    api, _ = client(Resp(200, [row]))
    out = api.enrich_company(company_id="A")
    assert out["employee_count"] == 1250 and out["total_funding"] == 5_000_000 and out["country"] == "Spain"


@pytest.mark.edge
def test_enrich_company_with_an_empty_answer_is_no_data():
    api, _ = client(Resp(200, []))
    with pytest.raises(SmarteError) as err:
        api.enrich_company(name="Ghost")
    assert err.value.kind == "no_data"


@pytest.mark.edge
def test_enrich_requires_an_identifier():
    api, session = client()
    with pytest.raises(SmarteError) as err:
        api.enrich_company()
    assert err.value.kind == "bad_request" and session.sent == []


def test_signals_parse_and_detect_untracked_accounts():
    ok = {"totalCount": 1, "signals": [{"signalId": "1", "title": "T", "category": "Events", "timestamp": "2026-12-01 10:00:00.0", "sourceUrl": "u"}]}
    untracked = {"message": "Account not tracked. Please track an account to receive signals", "signals": []}
    api, session = client(Resp(200, ok), Resp(200, untracked))
    assert api.account_signals(name="Alpha")["signals"][0]["title"] == "T"
    assert session.sent[0]["url"].endswith("/v1/account-signal")
    assert api.account_signals(name="Alpha")["tracked"] is False


def test_flatten_counts_reads_nested_stats():
    rows = flatten_counts({"byCountry": {"United States": 120, "Canada": 30}})
    assert rows[0] == {"label": "United States", "count": 120}


# ---- llm client ----
@pytest.mark.edge
def test_llm_client_without_a_key_raises_not_configured():
    with pytest.raises(LLMError) as err:
        LLMClient("").complete_json("s", "u")
    assert err.value.kind == "not_configured"


@pytest.mark.edge
def test_llm_client_enforces_its_hourly_budget():
    ok = Resp(200, {"choices": [{"message": {"content": '{"a": 1}'}}]})
    llm = LLMClient("k", calls_per_hour=1, session=Session(ok, ok))
    assert llm.complete_json("s", "u") == {"a": 1}
    with pytest.raises(LLMError) as err:
        llm.complete_json("s", "u")
    assert err.value.kind == "budget"


@pytest.mark.edge
def test_llm_client_rejects_unreadable_answers_and_errors():
    llm = LLMClient("k", session=Session(Resp(200, {"choices": [{"message": {"content": "not json"}}]}), Resp(500, {}), requests.Timeout()))
    kinds = []
    for _ in range(3):
        with pytest.raises(LLMError) as err:
            llm.complete_json("s", "u")
        kinds.append(err.value.kind)
    assert kinds == ["bad_output", "upstream", "timeout"]


# ---- config and limiter ----
def test_parse_users_reads_multiple_entries():
    assert parse_users("a=scrypt:1$x$y; b=hash2") == {"a": "scrypt:1$x$y", "b": "hash2"}


@pytest.mark.edge
@pytest.mark.parametrize("env", [{}, {"APP_LOGIN_SECRET": "short", "APP_USERS": "a=b"}, {"APP_LOGIN_SECRET": "s" * 20}, {"APP_LOGIN_SECRET": "s" * 20, "APP_USERS": "broken"}])
def test_config_refuses_unsafe_or_incomplete_settings(env):
    with pytest.raises(ConfigError):
        Config.from_env(env)


def test_config_reads_settings_without_requiring_api_keys():
    cfg = Config.from_env({"APP_LOGIN_SECRET": "s" * 20, "APP_USERS": "a=b", "GIT_COMMIT": "deadbeefcafe123"})
    assert cfg.smarte_api_key == "" and cfg.commit == "deadbeefcafe" and cfg.smarte_mock is False


def test_sliding_window_blocks_then_recovers():
    now = [0.0]
    win = SlidingWindow(2, 10, clock=lambda: now[0])
    assert win.allow("k") and win.allow("k") and not win.allow("k")
    assert win.retry_after("k") > 0
    now[0] = 11
    assert win.allow("k")
