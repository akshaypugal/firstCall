"""Routes for the planning, alert, playbook, audience, CRM and voice modules.

They hang off the same /api blueprint as api.py, so login, CSRF, rate limits and error handling
are shared. Each route only reads the request and calls one module.
"""
from __future__ import annotations

from flask import jsonify, request, session

from .api import _body, _int, _svc, api
from .errors import AppError
from .modules import activation, alerts, crm, planning, voice


def _reply(out: dict, status: int = 200):
    return jsonify({**out, "data_source": _svc().smarte.source}), status


@api.post("/voice/command")
def voice_command():
    return _reply(voice.command(_body().get("text"), _svc().smarte, _svc().llm))


@api.post("/plan/lookalikes")
def plan_lookalikes():
    return _reply(planning.lookalikes(_svc().smarte, _body().get("domains")))


@api.post("/plan/competitors")
def plan_competitors():
    data = _body()
    return _reply(planning.competitor_customers(_svc().smarte, _svc().llm, data.get("competitor"), data.get("product"), data.get("filters"), _int(data.get("page"), 1, 1, 100)))


@api.post("/target/territories")
def target_territories():
    data = _body()
    return _reply(planning.territories(_svc().smarte, data.get("filters"), data.get("reps"), str(data.get("splitBy") or "companyCountry")))


@api.post("/measure/win-loss")
def measure_win_loss():
    data = _body()
    return _reply(planning.win_loss(_svc().smarte, data.get("won"), data.get("lost")))


@api.get("/alerts")
def alerts_list():
    return _reply({"alerts": _svc().store.list_alerts(), "unread": _svc().store.unread_alerts(), "watched": min(len(_svc().store.list_pipeline()), alerts.MAX_WATCHED)})


@api.post("/alerts/scan")
def alerts_scan():
    _body()
    return _reply(alerts.scan(_svc().smarte, _svc().store))


@api.post("/alerts/read")
def alerts_read():
    alert_id = _body().get("id")
    if alert_id is not None and not isinstance(alert_id, str):
        raise AppError("bad_id", "That alert was not found.", 422)
    _svc().store.mark_alerts_read(alert_id)
    return _reply({"unread": _svc().store.unread_alerts()})


@api.get("/playbooks")
def playbooks_list():
    keep = ("id", "name", "company", "domain", "play", "created_at", "created_by")
    rows = [{**{k: p.get(k) for k in keep}, "done": sum(t["done"] for t in p["tasks"]), "tasks": len(p["tasks"])} for p in _svc().store.list_documents("playbook")]
    return _reply({"playbooks": rows})


@api.post("/playbooks")
def playbooks_create():
    data = _body()
    return _reply({"playbook": activation.build_playbook(_svc(), session["user"], data.get("domain"), data.get("product"))}, 201)


@api.get("/playbooks/<playbook_id>")
def playbooks_get(playbook_id: str):
    found = _svc().store.get_document("playbook", playbook_id)
    if not found:
        raise AppError("not_found", "That playbook was not found.", 404)
    return _reply({"playbook": found})


@api.patch("/playbooks/<playbook_id>/tasks/<int:task_id>")
def playbooks_task(playbook_id: str, task_id: int):
    return _reply({"playbook": activation.set_task(_svc().store, playbook_id, task_id, _body().get("done"))})


@api.post("/audiences")
def audiences_create():
    data = _body()
    return _reply(activation.build_audience(_svc(), data.get("domains"), data.get("filters"), data.get("product")))


def _upload() -> dict:
    # Only the two CRM file routes accept more than the app-wide 64 KB, and only after the login check.
    request.max_content_length = crm.MAX_UPLOAD
    return _body()


@api.post("/crm/audit")
def crm_audit():
    return _reply(crm.audit(_upload().get("csv")))


@api.post("/crm/enrich")
def crm_enrich():
    return _reply(crm.enrich_rows(_svc().smarte, _body().get("rows")))


@api.post("/crm/apply")
def crm_apply():
    data = _upload()
    return _reply({"csv": crm.apply_changes(data.get("csv"), data.get("changes"))})
