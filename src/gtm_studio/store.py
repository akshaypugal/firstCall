"""SQLite storage for analysis history, the opportunity pipeline and background jobs.

Only company-level facts, job titles, public signal headlines, AI text and user notes are
stored. No names, emails or phone numbers are ever written here. A buyer found through SMARTe
Discover keeps SMARTe's own reference, so the person can be looked up again when a user asks.
Demo data goes to a separate database file so it can never mix with real results.
"""
from __future__ import annotations

import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

STAGES = ("discovered", "review", "qualified", "priority_buyer", "ready_for_sales")
PRIORITIES = ("high", "medium", "low")

SCHEMA = """
CREATE TABLE IF NOT EXISTS analyses (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, created_by TEXT NOT NULL, domain TEXT NOT NULL,
  company_name TEXT, company_id TEXT, signal_count INTEGER NOT NULL, buyer_count INTEGER NOT NULL,
  high_count INTEGER NOT NULL, ai_used INTEGER NOT NULL, payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS analyses_domain ON analyses(domain, created_at);
CREATE TABLE IF NOT EXISTS pipeline (
  domain TEXT PRIMARY KEY, company_name TEXT, stage TEXT NOT NULL, priority TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
  analysis_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, created_by TEXT NOT NULL, name TEXT NOT NULL, payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, found_at TEXT, read INTEGER NOT NULL DEFAULT 0, payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, created_by TEXT NOT NULL, domain TEXT, status TEXT NOT NULL,
  steps TEXT NOT NULL, error TEXT, analysis_id TEXT, updated_at TEXT NOT NULL
);
"""


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


class Store:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self._conn() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript(SCHEMA)

    @contextmanager
    def _conn(self):
        db = sqlite3.connect(self.path, timeout=15)
        db.row_factory = sqlite3.Row
        try:
            yield db
            db.commit()
        finally:
            db.close()

    # -- analyses ---------------------------------------------------------
    def save_analysis(self, payload: dict, user: str) -> str:
        analysis_id = uuid.uuid4().hex[:12]
        payload = {**payload, "id": analysis_id, "created_at": now_iso(), "created_by": user}
        buyers = payload.get("buyers", [])
        high = sum(1 for b in buyers if (b.get("ai") or {}).get("priority") == "high")
        company = payload.get("company") or {}
        with self._conn() as db:
            db.execute(
                "INSERT INTO analyses VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (analysis_id, payload["created_at"], user, payload["domain"], company.get("name"), company.get("company_id"),
                 len(payload.get("signals", [])), len(buyers), high, 1 if (payload.get("ai") or {}).get("used") else 0, json.dumps(payload)),
            )
        return analysis_id

    @staticmethod
    def _summary(row: sqlite3.Row) -> dict:
        return {
            "id": row["id"], "created_at": row["created_at"], "created_by": row["created_by"], "domain": row["domain"],
            "company_name": row["company_name"], "company_id": row["company_id"], "signal_count": row["signal_count"],
            "buyer_count": row["buyer_count"], "high_priority_buyers": row["high_count"], "ai_used": bool(row["ai_used"]),
        }

    def get_analysis(self, analysis_id: str) -> dict | None:
        with self._conn() as db:
            row = db.execute("SELECT payload FROM analyses WHERE id=?", (analysis_id,)).fetchone()
        return json.loads(row["payload"]) if row else None

    def list_analyses(self, limit: int = 50, since: str | None = None, until: str | None = None) -> list[dict]:
        sql, args = "SELECT * FROM analyses WHERE 1=1", []
        if since:
            sql += " AND created_at >= ?"
            args.append(since)
        if until:
            sql += " AND created_at <= ?"
            args.append(until + "T23:59:59Z")
        sql += " ORDER BY created_at DESC LIMIT ?"
        args.append(limit)
        with self._conn() as db:
            return [self._summary(r) for r in db.execute(sql, args).fetchall()]

    def latest_payloads(self, since: str | None = None, until: str | None = None, limit: int = 200) -> list[dict]:
        """The newest analysis for each company domain."""
        sql, args = "SELECT payload, domain, MAX(created_at) FROM analyses WHERE 1=1", []
        if since:
            sql += " AND created_at >= ?"
            args.append(since)
        if until:
            sql += " AND created_at <= ?"
            args.append(until + "T23:59:59Z")
        sql += " GROUP BY domain ORDER BY MAX(created_at) DESC LIMIT ?"
        args.append(limit)
        with self._conn() as db:
            return [json.loads(r["payload"]) for r in db.execute(sql, args).fetchall()]

    def latest_for(self, domain: str | None = None, company_id: str | None = None, name: str | None = None) -> dict | None:
        with self._conn() as db:
            for column, value in (("domain", domain), ("company_id", company_id), ("company_name", name)):
                if value:
                    row = db.execute(f"SELECT * FROM analyses WHERE {column}=? ORDER BY created_at DESC LIMIT 1", (value,)).fetchone()
                    if row:
                        return self._summary(row)
        return None

    # -- pipeline ---------------------------------------------------------
    def list_pipeline(self) -> list[dict]:
        with self._conn() as db:
            return [dict(r) for r in db.execute("SELECT * FROM pipeline ORDER BY updated_at DESC").fetchall()]

    def get_pipeline(self, domain: str) -> dict | None:
        with self._conn() as db:
            row = db.execute("SELECT * FROM pipeline WHERE domain=?", (domain,)).fetchone()
        return dict(row) if row else None

    def add_to_pipeline(self, domain: str, company_name: str | None, priority: str, analysis_id: str | None, user: str, stage: str = "discovered") -> dict:
        """Create the card, or keep the user's stage and notes and only refresh the analysis link (if there is a new one)."""
        now = now_iso()
        with self._conn() as db:
            existing = db.execute("SELECT 1 FROM pipeline WHERE domain=?", (domain,)).fetchone()
            if existing:
                db.execute("UPDATE pipeline SET analysis_id=COALESCE(?, analysis_id), company_name=COALESCE(?, company_name), updated_at=? WHERE domain=?", (analysis_id, company_name, now, domain))
            else:
                db.execute("INSERT INTO pipeline VALUES (?,?,?,?,?,?,?,?,?)", (domain, company_name, stage, priority, "", analysis_id, now, now, user))
        return self.get_pipeline(domain) or {}

    def update_pipeline(self, domain: str, user: str, stage: str | None = None, priority: str | None = None, notes: str | None = None) -> dict | None:
        sets, args = ["updated_at=?", "updated_by=?"], [now_iso(), user]
        for column, value in (("stage", stage), ("priority", priority), ("notes", notes)):
            if value is not None:
                sets.append(f"{column}=?")
                args.append(value)
        args.append(domain)
        with self._conn() as db:
            cur = db.execute(f"UPDATE pipeline SET {', '.join(sets)} WHERE domain=?", args)
            if cur.rowcount == 0:
                return None
        return self.get_pipeline(domain)

    def delete_pipeline(self, domain: str) -> bool:
        with self._conn() as db:
            return db.execute("DELETE FROM pipeline WHERE domain=?", (domain,)).rowcount > 0

    # -- jobs -------------------------------------------------------------
    def create_job(self, user: str, domain: str | None, steps: list[dict]) -> str:
        job_id = uuid.uuid4().hex[:12]
        now = now_iso()
        with self._conn() as db:
            db.execute("INSERT INTO jobs VALUES (?,?,?,?,?,?,?,?,?)", (job_id, now, user, domain, "running", json.dumps(steps), None, None, now))
        return job_id

    def update_job(self, job_id: str, steps: list[dict] | None = None, status: str | None = None, error: str | None = None, analysis_id: str | None = None) -> None:
        sets, args = ["updated_at=?"], [now_iso()]
        if steps is not None:
            sets.append("steps=?")
            args.append(json.dumps(steps))
        if status:
            sets.append("status=?")
            args.append(status)
        if error is not None:
            sets.append("error=?")
            args.append(error)
        if analysis_id:
            sets.append("analysis_id=?")
            args.append(analysis_id)
        args.append(job_id)
        with self._conn() as db:
            db.execute(f"UPDATE jobs SET {', '.join(sets)} WHERE id=?", args)

    def get_job(self, job_id: str) -> dict | None:
        with self._conn() as db:
            row = db.execute("SELECT * FROM jobs WHERE id=?", (job_id,)).fetchone()
        if not row:
            return None
        job = dict(row)
        job["steps"] = json.loads(job["steps"])
        # A job whose worker died would otherwise show "running" forever.
        if job["status"] == "running" and job["updated_at"] < (datetime.now(timezone.utc) - timedelta(minutes=5)).strftime("%Y-%m-%dT%H:%M:%SZ"):
            job["status"], job["error"] = "failed", "The analysis stopped unexpectedly. Please run it again."
        return job

    def running_jobs(self) -> int:
        cutoff = (datetime.now(timezone.utc) - timedelta(minutes=5)).strftime("%Y-%m-%dT%H:%M:%SZ")
        with self._conn() as db:
            return db.execute("SELECT COUNT(*) FROM jobs WHERE status='running' AND updated_at>=?", (cutoff,)).fetchone()[0]

    # -- campaigns --------------------------------------------------------
    def save_campaign(self, payload: dict, user: str) -> str:
        campaign_id = uuid.uuid4().hex[:12]
        payload = {**payload, "id": campaign_id, "created_at": now_iso(), "created_by": user}
        with self._conn() as db:
            db.execute("INSERT INTO campaigns VALUES (?,?,?,?,?)", (campaign_id, payload["created_at"], user, payload["name"], json.dumps(payload)))
        return campaign_id

    def get_campaign(self, campaign_id: str) -> dict | None:
        with self._conn() as db:
            row = db.execute("SELECT payload FROM campaigns WHERE id=?", (campaign_id,)).fetchone()
        return json.loads(row["payload"]) if row else None

    def list_campaigns(self, limit: int = 50) -> list[dict]:
        with self._conn() as db:
            rows = db.execute("SELECT payload FROM campaigns ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
        out = []
        for r in rows:
            c = json.loads(r["payload"])
            out.append({k: c.get(k) for k in ("id", "name", "created_at", "created_by", "tone", "touches", "ai_used")} | {"accounts": len(c.get("items", []))})
        return out

    # -- documents (playbooks) --------------------------------------------
    def save_document(self, kind: str, payload: dict, user: str) -> dict:
        payload = {**payload, "id": uuid.uuid4().hex[:12], "created_at": now_iso(), "created_by": user}
        with self._conn() as db:
            db.execute("INSERT INTO documents VALUES (?,?,?,?)", (payload["id"], kind, payload["created_at"], json.dumps(payload)))
        return payload

    def update_document(self, payload: dict) -> None:
        with self._conn() as db:
            db.execute("UPDATE documents SET payload=? WHERE id=?", (json.dumps(payload), payload["id"]))

    def get_document(self, kind: str, doc_id: str) -> dict | None:
        with self._conn() as db:
            row = db.execute("SELECT payload FROM documents WHERE id=? AND kind=?", (doc_id, kind)).fetchone()
        return json.loads(row["payload"]) if row else None

    def list_documents(self, kind: str, limit: int = 50) -> list[dict]:
        with self._conn() as db:
            rows = db.execute("SELECT payload FROM documents WHERE kind=? ORDER BY created_at DESC, rowid DESC LIMIT ?", (kind, limit)).fetchall()
        return [json.loads(r["payload"]) for r in rows]

    # -- alerts -----------------------------------------------------------
    def add_alert(self, alert: dict) -> int:
        """1 if the alert is new, 0 if an earlier scan already stored it."""
        with self._conn() as db:
            return db.execute("INSERT OR IGNORE INTO alerts VALUES (?,?,?,0,?)", (alert["id"], now_iso(), alert.get("found_at"), json.dumps(alert))).rowcount

    def list_alerts(self, limit: int = 100) -> list[dict]:
        with self._conn() as db:
            rows = db.execute("SELECT payload, read, created_at FROM alerts ORDER BY read, COALESCE(found_at, created_at) DESC LIMIT ?", (limit,)).fetchall()
        return [{**json.loads(r["payload"]), "read": bool(r["read"]), "created_at": r["created_at"]} for r in rows]

    def unread_alerts(self) -> int:
        with self._conn() as db:
            return db.execute("SELECT COUNT(*) FROM alerts WHERE read=0").fetchone()[0]

    def mark_alerts_read(self, alert_id: str | None = None) -> None:
        with self._conn() as db:
            db.execute("UPDATE alerts SET read=1 WHERE id=? OR ? IS NULL", (alert_id, alert_id))
