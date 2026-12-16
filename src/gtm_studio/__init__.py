"""First Call: plan, target and engage with SMARTe data. See README.md."""
from __future__ import annotations

import hmac
import logging
import secrets
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlparse

from flask import Flask, g, jsonify, redirect, request, session, url_for

from .config import Config
from .demo import DemoClient, DemoLLM
from .limits import SlidingWindow
from .llm import LLMClient
from .smarte import SmarteClient
from .store import Store

PUBLIC_ENDPOINTS = {"web.health", "web.login", "web.auth_check"}
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}

CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
    "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
)


@dataclass
class Services:
    cfg: Config
    smarte: object
    llm: LLMClient
    login_fails: SlidingWindow
    ip_fails: SlidingWindow
    api_limit: SlidingWindow
    store: object
    evaluator: object
    jobs: object


def build_store(cfg: Config):
    # Demo data lives in its own file so it can never mix with real SMARTe results.
    name = "mirrorfish-demo.db" if cfg.smarte_mock else "mirrorfish.db"
    return Store(Path(cfg.data_dir) / name)


def build_smarte(cfg: Config):
    if cfg.smarte_mock:
        return DemoClient()
    return SmarteClient(cfg.smarte_api_key, cfg.smarte_base_url, signals_api_key=cfg.smarte_signals_api_key)


def build_llm(cfg: Config) -> LLMClient:
    return LLMClient(cfg.llm_api_key, cfg.llm_model, cfg.llm_base_url, cfg.llm_calls_per_hour)


def _unauthorized():
    if request.path.startswith("/api/"):
        return jsonify({"error": {"code": "login_required", "message": "Please sign in."}}), 401
    return redirect(url_for("web.login"))


def create_app(config: Config | None = None, smarte=None, llm=None, store=None) -> Flask:
    cfg = config or Config.from_env()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

    app = Flask(__name__)
    app.config.update(
        SECRET_KEY=cfg.secret_key,
        SESSION_COOKIE_NAME="gtm_session",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=cfg.cookie_secure,
        PERMANENT_SESSION_LIFETIME=timedelta(minutes=cfg.session_minutes),
        MAX_CONTENT_LENGTH=64 * 1024,
        JSON_SORT_KEYS=False,
    )
    llm_client = llm or build_llm(cfg)
    # Only the explicit demo mode may use the synthetic rule-based evaluator, and only when no real AI key is set.
    evaluator = DemoLLM() if (cfg.smarte_mock and not llm_client.enabled) else llm_client
    app.extensions["gtm"] = Services(
        cfg=cfg,
        smarte=smarte or build_smarte(cfg),
        llm=llm_client,
        login_fails=SlidingWindow(5, 300),
        ip_fails=SlidingWindow(30, 300),
        api_limit=SlidingWindow(cfg.api_requests_per_minute, 60),
        store=store or build_store(cfg),
        evaluator=evaluator,
        jobs=ThreadPoolExecutor(max_workers=3, thread_name_prefix="analysis"),
    )

    from . import studio_api  # noqa: F401  (adds its routes to the api blueprint)
    from .api import api
    from .web import web

    app.register_blueprint(web)
    app.register_blueprint(api)

    @app.before_request
    def guard():
        g.request_id = secrets.token_hex(6)
        if request.endpoint in PUBLIC_ENDPOINTS:
            return None
        svc: Services = app.extensions["gtm"]
        user = session.get("user")
        if not user or user not in svc.cfg.users:
            # Drop only the sign-in. Clearing everything would also wipe the login form's CSRF token,
            # and browsers fetch /favicon.ico (signed out) while that form is open.
            session.pop("user", None)
            session.pop("csrf", None)
            return _unauthorized()
        if request.method not in SAFE_METHODS:
            origin = request.headers.get("Origin")
            if origin and urlparse(origin).netloc != request.host:
                return jsonify({"error": {"code": "bad_origin", "message": "Cross-site request refused."}}), 403
            sent = request.headers.get("X-CSRF-Token", "")
            if not sent or not hmac.compare_digest(sent, session.get("csrf", "")):
                return jsonify({"error": {"code": "bad_csrf", "message": "Your session expired. Reload the page."}}), 403
        if request.path.startswith("/api/") and not svc.api_limit.allow(user):
            resp = jsonify({"error": {"code": "slow_down", "message": "Too many requests. Wait a moment."}})
            resp.headers["Retry-After"] = str(svc.api_limit.retry_after(user))
            return resp, 429
        return None

    @app.after_request
    def harden(resp):
        nonce = g.get("script_nonce")  # set by the sign-in page only
        resp.headers["Content-Security-Policy"] = CSP.replace("script-src 'self'", f"script-src 'nonce-{nonce}'; font-src data:") if nonce else CSP
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["X-Frame-Options"] = "DENY"
        resp.headers["Referrer-Policy"] = "no-referrer"
        resp.headers["Permissions-Policy"] = "camera=(), microphone=(self), geolocation=()"
        resp.headers["Cache-Control"] = "no-store"
        if hasattr(g, "request_id"):
            resp.headers["X-Request-Id"] = g.request_id
        return resp

    @app.errorhandler(404)
    def not_found(_):
        if request.path.startswith("/api/"):
            return jsonify({"error": {"code": "not_found", "message": "No such endpoint."}}), 404
        return "Page not found.", 404

    @app.errorhandler(405)
    def wrong_method(_):
        return jsonify({"error": {"code": "method_not_allowed", "message": "That method is not allowed here."}}), 405

    @app.errorhandler(413)
    def too_big(_):
        return jsonify({"error": {"code": "too_large", "message": "That request is too large."}}), 413

    @app.errorhandler(500)
    def server_error(_):
        return jsonify({"error": {"code": "server_error", "message": "Something went wrong on our side."}}), 500

    return app
