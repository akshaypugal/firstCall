"""Pages: health check, login/logout and the single-page app shell."""
from __future__ import annotations

import hmac
import re
import secrets
from pathlib import Path

from flask import Blueprint, current_app, jsonify, redirect, render_template, request, session, url_for

from .auth import verify_login

web = Blueprint("web", __name__)
_STYLESHEET = re.compile(r'<link rel="stylesheet"[^>]*href="(/static/mf/[^"]+)"')


def _svc():
    return current_app.extensions["gtm"]


def _login_token() -> str:
    """One token per signed-out session, so a second tab or a background request cannot expire an open form."""
    if not session.get("csrf_login"):
        session["csrf_login"] = secrets.token_urlsafe(16)
    return session["csrf_login"]


@web.get("/health")
def health():
    svc = _svc()
    return jsonify({"status": "ok", "commit": svc.cfg.commit, "data_source": svc.smarte.source})


@web.get("/auth-check")
def auth_check():
    """For the nginx container: is this request signed in? Says nothing else."""
    return "", 204 if session.get("user") in _svc().cfg.users else 401


@web.route("/login", methods=["GET", "POST"])
def login():
    svc = _svc()
    if request.method == "GET":
        if session.get("user") in svc.cfg.users:
            return redirect(url_for("web.index"))
        return render_template("login.html", csrf=_login_token(), error=None)

    ip = request.remote_addr or "?"
    username = (request.form.get("username") or "").strip()[:64]
    password = (request.form.get("password") or "")[:200]
    token = request.form.get("csrf_token") or ""
    expected = session.get("csrf_login") or ""
    key = f"{ip}|{username.lower()}"

    def page(message: str, status: int):
        return render_template("login.html", csrf=_login_token(), error=message), status

    if not expected or not hmac.compare_digest(token, expected):
        return page("Your sign-in page expired. Please try again.", 400)
    if svc.login_fails.count(key) >= svc.login_fails.limit or svc.ip_fails.count(ip) >= svc.ip_fails.limit:
        return page("Too many failed attempts. Wait a few minutes and try again.", 429)
    if not username or not password or not verify_login(svc.cfg.users, username, password):
        svc.login_fails.add(key)
        svc.ip_fails.add(ip)
        return page("Wrong username or password.", 401)

    svc.login_fails.reset(key)
    session.clear()
    session.permanent = True
    session["user"] = username
    session["csrf"] = secrets.token_urlsafe(24)
    return redirect(url_for("web.index"))


@web.post("/logout")
def logout():
    session.clear()
    return jsonify({"ok": True})


@web.get("/")
def index():
    """MirrorFish single-page app (built from frontend/ into static/mf). Falls back to the classic page if it is not built."""
    build = Path(current_app.static_folder) / "mf"
    if (build / "assets" / "app.js").is_file():
        # Use the stylesheets the build lists: their names change between builds. Nothing here gets a ?v=:
        # the lazy chunks import plain app.js, so a version would make the browser run the whole app twice,
        # and every response is sent with Cache-Control: no-store, so an old build is not kept.
        styles = _STYLESHEET.findall((build / "index.html").read_text(encoding="utf-8"))
        return render_template("spa.html", csrf=session["csrf"], styles=styles)
    return classic()


@web.get("/classic")
def classic():
    svc = _svc()
    return render_template(
        "app.html",
        csrf=session["csrf"],
        user=session["user"],
        demo=svc.smarte.source == "demo",
        llm=svc.llm.enabled,
    )
