import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))

import pytest  # noqa: E402

from gtm_studio import create_app  # noqa: E402
from gtm_studio.auth import make_hash  # noqa: E402
from gtm_studio.config import Config  # noqa: E402
from gtm_studio.demo import DemoClient  # noqa: E402

TEST_USER = "judge"
TEST_PASSWORD = "example-password-1"
_HASH = make_hash(TEST_PASSWORD)


class FakeLLM:
    """Stands in for the OpenAI client: replies are scripted, errors can be injected."""

    def __init__(self, enabled=True):
        self.enabled = enabled
        self.replies = []
        self.error = None
        self.calls = []

    def complete_json(self, system, user, max_tokens=900):
        self.calls.append({"system": system, "user": user})
        if self.error:
            raise self.error
        return self.replies.pop(0) if self.replies else {}


class FakeSmarte(DemoClient):
    """Stands in for SMARTe. Placeholder data from DemoClient, with failures injectable per method."""

    source = "live"
    api_key = "test-key"

    def __init__(self):
        self.fail = {}
        self.calls = []

    def _guard(self, name):
        self.calls.append(name)
        if name in self.fail:
            raise self.fail[name]


for _name in ("discover_companies", "discover_stats", "discover_people", "enrich_company", "enrich_technographics", "account_signals", "news_events", "buying_group", "people_at_company", "enrich_person", "subscribe_signals"):
    def _wrap(name):
        parent = getattr(DemoClient, name)

        def method(self, *args, **kwargs):
            self._guard(name)
            return parent(self, *args, **kwargs)

        return method

    setattr(FakeSmarte, _name, _wrap(_name))


@pytest.fixture
def smarte():
    return FakeSmarte()


@pytest.fixture
def llm():
    return FakeLLM()


@pytest.fixture
def app(smarte, llm, tmp_path):
    cfg = Config(secret_key="t" * 32, users={TEST_USER: _HASH}, commit="abc1234", data_dir=str(tmp_path))
    app = create_app(cfg, smarte=smarte, llm=llm)
    app.testing = True
    return app


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def authed(app):
    """A signed-in client plus its CSRF header."""
    client = app.test_client()
    page = client.get("/login")
    token = page.get_data(as_text=True).split('name="csrf_token" value="')[1].split('"')[0]
    resp = client.post("/login", data={"username": TEST_USER, "password": TEST_PASSWORD, "csrf_token": token})
    assert resp.status_code == 302
    with client.session_transaction() as sess:
        client.csrf = {"X-CSRF-Token": sess["csrf"]}
    return client


def post(client, path, body):
    return client.post(path, json=body, headers=client.csrf)
