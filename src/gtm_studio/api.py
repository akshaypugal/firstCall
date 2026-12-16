"""JSON API for the three modules. Every route needs login (enforced in create_app)."""
from __future__ import annotations

import json
import logging
import threading
from pathlib import Path
import time
from datetime import date

from flask import Blueprint, Response, current_app, jsonify, request, session
from werkzeug.exceptions import HTTPException

from . import insights
from .errors import AppError, from_smarte
from .modules import brief, buyers, campaigns, icp, messaging, targeting
from .smarte import SmarteError, clean_domain
from .store import PRIORITIES, STAGES

log = logging.getLogger("gtm.api")
api = Blueprint("api", __name__, url_prefix="/api")


def _svc():
    return current_app.extensions["gtm"]


def _body() -> dict:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise AppError("bad_json", "Send a JSON object.", 400)
    return data


@api.errorhandler(AppError)
def app_error(exc: AppError):
    return jsonify({"error": {"code": exc.code, "message": exc.message}}), exc.status


@api.errorhandler(Exception)
def unexpected(exc: Exception):
    if isinstance(exc, HTTPException):
        return jsonify({"error": {"code": exc.name.lower().replace(" ", "_"), "message": exc.description or exc.name}}), exc.code
    log.exception("unhandled error in %s", request.path)
    return jsonify({"error": {"code": "server_error", "message": "Something went wrong on our side."}}), 500


@api.get("/session")
def session_info():
    svc = _svc()
    return jsonify(
        {
            "user": session.get("user"),
            "data_source": svc.smarte.source,
            "ai": bool(svc.evaluator.enabled),
            "ai_model": getattr(svc.evaluator, "model", None) if svc.evaluator.enabled else None,
            "smarte": bool(getattr(svc.smarte, "api_key", "")),
            "signals": bool(getattr(svc.smarte, "signals_api_key", getattr(svc.smarte, "api_key", ""))),
            "commit": svc.cfg.commit,
        }
    )


# ---- Signals (server-side proxy: the browser never sees a SMARTE key) -------------------------
def _iso_date(value, name: str) -> str | None:
    if value in (None, ""):
        return None
    try:
        return date.fromisoformat(str(value)).isoformat()
    except ValueError:
        raise AppError("bad_date", f"{name} must be a date like 2026-01-31.", 422)


def _int(value, default: int, low: int, high: int) -> int:
    try:
        return max(low, min(int(value), high))
    except (TypeError, ValueError, OverflowError):
        return default


@api.get("/signals")
def signals():
    svc = _svc()
    domain = clean_domain(request.args.get("domain"))
    if not domain:
        raise AppError("bad_domain", "Enter a company domain such as ibm.com.", 422)
    start, end = _iso_date(request.args.get("from"), "From"), _iso_date(request.args.get("until"), "Until")
    if start and end and start > end:
        raise AppError("bad_range", "The start date is after the end date.", 422)
    try:
        out = svc.smarte.news_events(domain, start, end, _int(request.args.get("page"), 1, 1, 200), _int(request.args.get("size"), 20, 1, 50))
    except SmarteError as exc:
        raise from_smarte(exc) from exc
    return jsonify({**out, "data_source": svc.smarte.source})


@api.post("/signals/subscribe")
def signals_subscribe():
    """Subscribe a company in SMARTe Signals so it is tracked for new events."""
    svc = _svc()
    data = _body()
    domain = clean_domain(data.get("domain"))
    if not domain:
        raise AppError("bad_domain", "Enter a company domain such as ibm.com.", 422)
    guid = data.get("company_guid")
    if guid is not None and (not isinstance(guid, str) or not guid.isalnum() or len(guid) > 40):
        raise AppError("bad_company", "That SMARTe company id is not valid.", 422)
    try:
        if not guid:
            guid = svc.smarte.enrich_company(website=domain).get("company_id")
        if not guid:
            raise AppError("no_company", "SMARTe has no company id for that domain, so it cannot be subscribed.", 422)
        out = svc.smarte.subscribe_signals(domain, guid)
    except SmarteError as exc:
        raise from_smarte(exc) from exc
    log.info("signals subscribe user=%s domain=%s status=%s", session.get("user"), domain, out["status"])
    return jsonify({**out, "data_source": svc.smarte.source})


# ---- Audience simulation (MiroFish, run offline by scripts/mirofish_audience.py) -----------------
AUDIENCE_FILE = Path(__file__).resolve().parent / "audience_sim.json"


@api.get("/audience")
def audience():
    """The latest MiroFish audience simulation: SMARTe counts summary, the 50 personas, and the report."""
    if not AUDIENCE_FILE.is_file():
        raise AppError("no_simulation", "No audience simulation has been run yet. Run scripts/mirofish_audience.py with MiroFish running locally.", 404)
    try:
        data = json.loads(AUDIENCE_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise AppError("bad_simulation", "The saved audience simulation could not be read.", 500) from exc
    return jsonify({"simulation": data})


# ---- Contact reveal: SMARTe Enrich person, on demand, never stored ------------------------------
CONTACT_LIMIT_PER_HOUR = 40
_contact_lock = threading.Lock()
_contact_calls: dict[str, list[float]] = {}


def _contact_budget(user: str) -> None:
    now = time.time()
    with _contact_lock:
        recent = [t for t in _contact_calls.get(user, []) if now - t < 3600]
        if len(recent) >= CONTACT_LIMIT_PER_HOUR:
            raise AppError("contact_limit", f"You can reveal up to {CONTACT_LIMIT_PER_HOUR} contacts an hour.", 429)
        recent.append(now)
        _contact_calls[user] = recent


@api.post("/analyses/<analysis_id>/buyers/<buyer_ref>/contact")
def buyer_contact(analysis_id: str, buyer_ref: str):
    """Look up one buyer's name, work email, phones and LinkedIn with SMARTe Enrich (person).

    The result goes to the signed-in user only: it is not saved, not logged and never sent to the AI.
    """
    svc = _svc()
    found = svc.store.get_analysis(analysis_id)
    if not found:
        raise AppError("not_found", "That analysis was not found.", 404)
    buyer = next((b for b in found.get("buyers", []) if b.get("ref") == buyer_ref), None)
    if not buyer:
        raise AppError("bad_buyer", "That buyer is not part of this analysis.", 404)
    if not buyer.get("contact_ref"):
        raise AppError("no_contact_ref", "SMARTe's Buying Group gives job titles only, so this buyer cannot be looked up. People found through SMARTe Discover can.", 422)
    _contact_budget(session["user"])
    try:
        contact = svc.smarte.enrich_person(buyer["contact_ref"])
    except SmarteError as exc:
        raise from_smarte(exc) from exc
    log.info("contact reveal user=%s analysis=%s ref=%s", session.get("user"), analysis_id, buyer_ref)
    resp = jsonify({"ref": buyer_ref, "contact": contact, "data_source": svc.smarte.source})
    resp.headers["Cache-Control"] = "no-store"
    return resp


# ---- Buyer analysis ---------------------------------------------------------------------------
def _run_job(app, svc, job_id: str, user: str, domain, name, company_id) -> None:
    try:
        analysis_id = buyers.run_analysis(svc, user, domain, name, company_id, job_id)
        svc.store.update_job(job_id, status="done", analysis_id=analysis_id)
    except AppError as exc:
        svc.store.update_job(job_id, status="failed", error=exc.message)
    except Exception:  # noqa: BLE001 - a worker must never die silently
        log.exception("analysis job %s crashed", job_id)
        svc.store.update_job(job_id, status="failed", error="Something went wrong on our side. Please try again.")


@api.post("/analyses")
def start_analysis():
    data = _body()
    svc = _svc()
    domain = clean_domain(data.get("domain"))
    name = str(data.get("name") or "").strip()[:200] or None
    company_id = str(data.get("company_id") or "").strip()[:80] or None
    if not (domain or name or company_id):
        raise AppError("bad_company", "Choose a company first: a domain, a name or a SMARTe company id is needed.", 422)
    if svc.store.running_jobs() >= 6:
        raise AppError("busy", "Several analyses are already running. Wait a moment and try again.", 429)
    user = session["user"]
    job_id = svc.store.create_job(user, domain or name, buyers.initial_steps())
    svc.jobs.submit(_run_job, current_app._get_current_object(), svc, job_id, user, domain, name, company_id)
    return jsonify({"job_id": job_id}), 202


@api.get("/jobs/<job_id>")
def job_status(job_id: str):
    job = _svc().store.get_job(job_id)
    if not job or job["created_by"] != session["user"]:
        raise AppError("not_found", "No such analysis job.", 404)
    out = {k: job[k] for k in ("id", "status", "steps", "error", "analysis_id", "domain", "created_at")}
    out["result_id"] = job["analysis_id"]  # an analysis id or a campaign id, depending on the job
    return jsonify(out)


@api.get("/analyses")
def list_analyses():
    since, until = _iso_date(request.args.get("from"), "From"), _iso_date(request.args.get("until"), "Until")
    return jsonify({"analyses": _svc().store.list_analyses(_int(request.args.get("limit"), 50, 1, 200), since, until)})


@api.get("/analyses/latest")
def latest_analysis():
    store = _svc().store
    summary = store.latest_for(clean_domain(request.args.get("domain")), request.args.get("company_id"), request.args.get("name"))
    if not summary:
        return jsonify({"analysis": None})
    return jsonify({"analysis": store.get_analysis(summary["id"])})


@api.get("/analyses/<analysis_id>")
def get_analysis(analysis_id: str):
    found = _svc().store.get_analysis(analysis_id)
    if not found:
        raise AppError("not_found", "That analysis was not found.", 404)
    return jsonify({"analysis": found, "data_source": found.get("data_source")})


@api.post("/analyses/<analysis_id>/message")
def analysis_message(analysis_id: str):
    """Draft (never send) a first-touch message to one buyer of a saved analysis."""
    data = _body()
    svc = _svc()
    found = svc.store.get_analysis(analysis_id)
    if not found:
        raise AppError("not_found", "That analysis was not found.", 404)
    buyer_ref = data.get("buyer_ref")
    if buyer_ref is not None and not isinstance(buyer_ref, str):
        raise AppError("bad_buyer", "That buyer is not part of this analysis.", 422)
    product = data.get("product")
    if product is not None and not isinstance(product, str):
        raise AppError("bad_product", "Describe your product as text.", 422)
    return jsonify(messaging.draft_message(svc.evaluator, found, buyer_ref or None, data.get("tone"), product))


# ---- Campaigns (Execute): plans and CRM export, never sending ----------------------------------
def _run_campaign(svc, job_id: str, user: str, spec: dict) -> None:
    try:
        campaign_id = campaigns.build(svc, user, spec, job_id)
        svc.store.update_job(job_id, status="done", analysis_id=campaign_id)
    except AppError as exc:
        svc.store.update_job(job_id, status="failed", error=exc.message)
    except Exception:  # noqa: BLE001
        log.exception("campaign job %s crashed", job_id)
        svc.store.update_job(job_id, status="failed", error="Something went wrong on our side. Please try again.")


@api.post("/campaigns")
def start_campaign():
    svc = _svc()
    spec = campaigns.validate(_body())
    if svc.store.running_jobs() >= 6:
        raise AppError("busy", "Several jobs are already running. Wait a moment and try again.", 429)
    user = session["user"]
    job_id = svc.store.create_job(user, spec["name"], campaigns.initial_steps(spec["domains"]))
    svc.jobs.submit(_run_campaign, svc, job_id, user, spec)
    return jsonify({"job_id": job_id}), 202


@api.get("/campaigns")
def list_campaigns():
    return jsonify({"campaigns": _svc().store.list_campaigns()})


@api.get("/campaigns/<campaign_id>")
def get_campaign(campaign_id: str):
    found = _svc().store.get_campaign(campaign_id)
    if not found:
        raise AppError("not_found", "That campaign was not found.", 404)
    return jsonify({"campaign": found})


@api.get("/campaigns/<campaign_id>/export")
def export_campaign(campaign_id: str):
    found = _svc().store.get_campaign(campaign_id)
    if not found:
        raise AppError("not_found", "That campaign was not found.", 404)
    safe = "".join(ch if ch.isalnum() or ch in "-_" else "-" for ch in found["name"])[:60] or "campaign"
    return Response(campaigns.to_csv(found), mimetype="text/csv", headers={"Content-Disposition": f'attachment; filename="mirrorfish-{safe}.csv"'})


# ---- Dashboard, analytics -----------------------------------------------------------------------
@api.get("/overview")
def get_overview():
    svc = _svc()
    return jsonify({**insights.overview(svc.store), "data_source": svc.smarte.source})


@api.get("/analytics")
def get_analytics():
    svc = _svc()
    since, until = _iso_date(request.args.get("from"), "From"), _iso_date(request.args.get("until"), "Until")
    return jsonify({**insights.analytics(svc.store, since, until), "data_source": svc.smarte.source})


# ---- Opportunity pipeline (stored on the server, per deployment) -------------------------------
def _stage(value):
    if value is not None and value not in STAGES:
        raise AppError("bad_stage", f"Stage must be one of: {', '.join(STAGES)}.", 422)
    return value


def _priority(value):
    if value is not None and value not in PRIORITIES:
        raise AppError("bad_priority", f"Priority must be one of: {', '.join(PRIORITIES)}.", 422)
    return value


@api.get("/pipeline")
def pipeline_list():
    return jsonify({"stages": list(STAGES), "cards": _svc().store.list_pipeline()})


@api.post("/pipeline")
def pipeline_add():
    data = _body()
    store = _svc().store
    domain = clean_domain(data.get("domain"))
    if not domain:
        raise AppError("bad_domain", "Enter a company domain such as ibm.com.", 422)
    card = store.add_to_pipeline(domain, str(data.get("name") or "").strip()[:200] or None, _priority(data.get("priority")) or "medium", None, session["user"], _stage(data.get("stage")) or "discovered")
    return jsonify({"card": card}), 201


@api.patch("/pipeline/<domain>")
def pipeline_update(domain: str):
    data = _body()
    notes = data.get("notes")
    if notes is not None and (not isinstance(notes, str) or len(notes) > 2000):
        raise AppError("bad_notes", "Notes must be text of at most 2000 characters.", 422)
    host = clean_domain(domain)
    card = _svc().store.update_pipeline(host or "", session["user"], _stage(data.get("stage")), _priority(data.get("priority")), notes) if host else None
    if not card:
        raise AppError("not_found", "That company is not in the pipeline.", 404)
    return jsonify({"card": card})


@api.delete("/pipeline/<domain>")
def pipeline_remove(domain: str):
    host = clean_domain(domain)
    if not host or not _svc().store.delete_pipeline(host):
        raise AppError("not_found", "That company is not in the pipeline.", 404)
    return jsonify({"ok": True})


@api.post("/icp/parse")
def icp_parse():
    data = _body()
    out = icp.parse_icp(str(data.get("text") or ""), _svc().llm)
    return jsonify({**out, "data_source": _svc().smarte.source})


@api.post("/icp/search")
def icp_search():
    data = _body()
    out = icp.search(_svc().smarte, data.get("filters"), _int(data.get("page"), 1, 1, 500), _int(data.get("pageSize"), 10, 1, 50), data.get("sortBy"), data.get("sortOrder", "asc"))
    return jsonify({**out, "data_source": _svc().smarte.source})


@api.post("/icp/size")
def icp_size():
    data = _body()
    out = icp.market_size(_svc().smarte, data.get("filters"), data.get("aggregateBy"))
    return jsonify({**out, "data_source": _svc().smarte.source})


@api.post("/target/rank")
def target_rank():
    data = _body()
    svc = _svc()
    out = targeting.rank_accounts(data.get("accounts"), data.get("filters"), svc.smarte, svc.llm)
    return jsonify({**out, "data_source": svc.smarte.source})


@api.post("/brief")
def make_brief():
    data = _body()
    svc = _svc()
    out = brief.build_brief(data.get("account"), data.get("seller"), data.get("tone"), data.get("filters"), svc.smarte, svc.llm)
    return jsonify({**out, "data_source": svc.smarte.source})
