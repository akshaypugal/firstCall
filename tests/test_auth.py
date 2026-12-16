import pytest

from conftest import TEST_PASSWORD, TEST_USER, post

API_POSTS = ["/api/icp/parse", "/api/icp/search", "/api/icp/size", "/api/target/rank", "/api/brief"]


def _login_token(client):
    page = client.get("/login").get_data(as_text=True)
    return page.split('name="csrf_token" value="')[1].split('"')[0]


def test_health_is_open_and_reports_commit(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.get_json() == {"status": "ok", "commit": "abc1234", "data_source": "live"}


@pytest.mark.edge
def test_home_page_redirects_to_login_without_session(client):
    resp = client.get("/")
    assert resp.status_code == 302
    assert resp.headers["Location"].endswith("/login")


@pytest.mark.edge
@pytest.mark.parametrize("path", API_POSTS)
def test_api_routes_refuse_without_login(client, path):
    resp = client.post(path, json={})
    assert resp.status_code == 401
    assert resp.get_json()["error"]["code"] == "login_required"


@pytest.mark.edge
def test_session_info_and_static_files_need_login(client):
    assert client.get("/api/session").status_code == 401
    assert client.get("/static/app.js").status_code == 302


@pytest.mark.edge
def test_unknown_page_does_not_leak_without_login(client):
    assert client.get("/admin").status_code == 302
    assert client.get("/api/nothing").status_code == 401


@pytest.mark.edge
def test_wrong_password_is_rejected_with_a_clear_message(client):
    resp = client.post("/login", data={"username": TEST_USER, "password": "nope", "csrf_token": _login_token(client)})
    assert resp.status_code == 401
    assert "Wrong username or password" in resp.get_data(as_text=True)
    assert client.get("/").status_code == 302


@pytest.mark.edge
def test_login_without_csrf_token_is_refused(client):
    client.get("/login")
    resp = client.post("/login", data={"username": TEST_USER, "password": TEST_PASSWORD})
    assert resp.status_code == 400


@pytest.mark.edge
def test_repeated_failures_lock_the_login(client):
    for _ in range(5):
        client.post("/login", data={"username": TEST_USER, "password": "bad", "csrf_token": _login_token(client)})
    resp = client.post("/login", data={"username": TEST_USER, "password": TEST_PASSWORD, "csrf_token": _login_token(client)})
    assert resp.status_code == 429
    assert "Too many failed attempts" in resp.get_data(as_text=True)


def test_login_success_opens_the_app(authed):
    resp = authed.get("/")
    assert resp.status_code == 200
    body = resp.get_data(as_text=True)
    # The MirrorFish app shell when it is built, otherwise the classic page; both carry the CSRF token.
    assert 'id="root"' in body or "Describe your ideal customer" in body
    assert 'name="csrf"' in body
    classic = authed.get("/classic")
    assert classic.status_code == 200 and "Describe your ideal customer" in classic.get_data(as_text=True)
    assert authed.get("/static/app.js").status_code == 200
    assert authed.get("/api/session").get_json()["data_source"] == "live"


@pytest.mark.edge
def test_post_without_csrf_header_is_refused(authed):
    resp = authed.post("/api/icp/parse", json={"text": "US fintech"})
    assert resp.status_code == 403
    assert resp.get_json()["error"]["code"] == "bad_csrf"


@pytest.mark.edge
def test_cross_site_origin_is_refused(authed):
    resp = authed.post("/api/icp/parse", json={"text": "x"}, headers={**authed.csrf, "Origin": "https://evil.example.com"})
    assert resp.status_code == 403
    assert resp.get_json()["error"]["code"] == "bad_origin"


def test_logout_ends_the_session(authed):
    assert authed.post("/logout", headers=authed.csrf).status_code == 200
    assert authed.get("/api/session").status_code == 401


def test_security_headers_are_set(client):
    headers = client.get("/health").headers
    assert "default-src 'self'" in headers["Content-Security-Policy"]
    assert headers["X-Content-Type-Options"] == "nosniff"
    assert headers["X-Frame-Options"] == "DENY"
    assert headers["Cache-Control"] == "no-store"


@pytest.mark.edge
def test_non_json_body_is_a_clear_400(authed):
    resp = authed.post("/api/icp/parse", data="text=hello", headers=authed.csrf)
    assert resp.status_code == 400
    assert resp.get_json()["error"]["code"] == "bad_json"


@pytest.mark.edge
def test_api_requests_are_rate_limited(app, smarte, llm):
    from gtm_studio.config import Config
    from gtm_studio import create_app
    from conftest import _HASH

    cfg = Config(secret_key="t" * 32, users={TEST_USER: _HASH}, api_requests_per_minute=3)
    small = create_app(cfg, smarte=smarte, llm=llm).test_client()
    token = _login_token(small)
    small.post("/login", data={"username": TEST_USER, "password": TEST_PASSWORD, "csrf_token": token})
    with small.session_transaction() as sess:
        small.csrf = {"X-CSRF-Token": sess["csrf"]}
    codes = [post(small, "/api/icp/parse", {"text": ""}).status_code for _ in range(5)]
    assert codes[:3] == [400, 400, 400]
    assert codes[3:] == [429, 429]


@pytest.mark.edge
@pytest.mark.parametrize("path", ["/favicon.ico", "/api/session", "/static/app.css", "/login"])
def test_background_request_does_not_expire_an_open_login_form(client, path):
    token = _login_token(client)
    client.get(path, follow_redirects=True)
    resp = client.post("/login", data={"username": TEST_USER, "password": TEST_PASSWORD, "csrf_token": token})
    assert resp.status_code == 302
    assert client.get("/api/session").get_json()["user"] == TEST_USER


@pytest.mark.edge
def test_session_of_a_removed_user_is_signed_out(client):
    with client.session_transaction() as sess:
        sess["user"], sess["csrf"] = "former-user", "old"
    assert client.get("/api/session").status_code == 401
    with client.session_transaction() as sess:
        assert "user" not in sess and "csrf" not in sess


def test_app_script_url_matches_the_one_lazy_chunks_import(authed):
    body = authed.get("/").get_data(as_text=True)
    assert 'src="/static/mf/assets/app.js"' in body


def test_app_page_loads_every_stylesheet_of_the_build(authed):
    body = authed.get("/").get_data(as_text=True)
    hrefs = [part.split('"')[0] for part in body.split('<link rel="stylesheet" href="')[1:]]
    css = "".join(authed.get(href).get_data(as_text=True) for href in hrefs)
    assert "--tw-" in css and ".btn-primary" in css, "the app's own styles are missing from the page"


def test_auth_check_tells_nginx_whether_the_user_is_signed_in(client, authed, app):
    assert app.test_client().get("/auth-check").status_code == 401
    assert authed.get("/auth-check").status_code == 204
