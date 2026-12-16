"""Runtime configuration, read once from environment variables.

Secrets only ever come from the environment (a .env file on the server, never
committed). Nothing in this module logs or prints a value.
"""
from __future__ import annotations

import os
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Mapping

ROOT = Path(__file__).resolve().parents[2]


class ConfigError(RuntimeError):
    """Raised at start-up when the configuration cannot work safely."""


def _flag(value: str | None, default: bool = False) -> bool:
    if value is None or value == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def parse_users(raw: str | None) -> dict[str, str]:
    """Parse ``name=hash;name2=hash2`` into a dict (hashes come from scripts/create_user.py)."""
    users: dict[str, str] = {}
    for part in (raw or "").split(";"):
        part = part.strip()
        if not part:
            continue
        name, sep, hashed = part.partition("=")
        if not sep or not name.strip() or not hashed.strip():
            raise ConfigError("APP_USERS entries must look like name=password_hash")
        users[name.strip()] = hashed.strip()
    return users


def detect_commit(env: Mapping[str, str]) -> str:
    """Short commit id of the running code, for GET /health."""
    explicit = env.get("GIT_COMMIT", "").strip()
    if explicit:
        return explicit[:12]
    marker = ROOT / ".commit"
    try:
        text = marker.read_text(encoding="utf-8").strip()
        if text:
            return text[:12]
    except OSError:
        pass
    try:
        out = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=2,
            check=False,
        )
        if out.returncode == 0 and out.stdout.strip():
            return out.stdout.strip()
    except (OSError, subprocess.SubprocessError):
        pass
    return "unknown"


@dataclass(frozen=True)
class Config:
    secret_key: str
    users: dict[str, str]
    smarte_api_key: str = ""
    smarte_signals_api_key: str = ""
    smarte_base_url: str = "https://api.smarte.pro"
    smarte_mock: bool = False
    llm_api_key: str = ""
    llm_model: str = "gpt-4o-mini"
    llm_base_url: str = "https://api.openai.com/v1"
    llm_calls_per_hour: int = 120
    cookie_secure: bool = False
    session_minutes: int = 120
    api_requests_per_minute: int = 90
    commit: str = "unknown"
    data_dir: str = "data"
    extra: dict = field(default_factory=dict)

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> "Config":
        env = os.environ if env is None else env
        secret = env.get("APP_LOGIN_SECRET", "")
        if len(secret) < 16:
            raise ConfigError("APP_LOGIN_SECRET must be set to a random string of at least 16 characters")
        users = parse_users(env.get("APP_USERS"))
        if not users:
            raise ConfigError("APP_USERS must define at least one login (see scripts/create_user.py)")
        return cls(
            secret_key=secret,
            users=users,
            smarte_api_key=env.get("SMARTE_API_KEY", "").strip(),
            smarte_signals_api_key=env.get("SMARTE_SIGNALS_API_KEY", "").strip(),
            smarte_base_url=(env.get("SMARTE_BASE_URL") or "https://api.smarte.pro").rstrip("/"),
            smarte_mock=_flag(env.get("SMARTE_MOCK")),
            llm_api_key=env.get("LLM_API_KEY", "").strip(),
            llm_model=(env.get("LLM_MODEL") or "gpt-4o-mini").strip(),
            llm_base_url=(env.get("LLM_BASE_URL") or "https://api.openai.com/v1").rstrip("/"),
            llm_calls_per_hour=int(env.get("LLM_CALLS_PER_HOUR") or 120),
            cookie_secure=_flag(env.get("COOKIE_SECURE")),
            session_minutes=int(env.get("SESSION_MINUTES") or 120),
            commit=detect_commit(env),
            data_dir=(env.get("GTM_DATA_DIR") or "data").strip(),
        )
