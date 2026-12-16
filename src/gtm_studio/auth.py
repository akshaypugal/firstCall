"""Password checking for the app login. Users come from APP_USERS (hashes only)."""
from __future__ import annotations

from werkzeug.security import check_password_hash, generate_password_hash

# Checked when the username is unknown so both cases cost about the same time.
_DUMMY_HASH = generate_password_hash("gtm-studio-dummy-password")


def verify_login(users: dict[str, str], username: str, password: str) -> bool:
    stored = users.get(username)
    matches = check_password_hash(stored or _DUMMY_HASH, password)
    return bool(stored) and matches


def make_hash(password: str) -> str:
    return generate_password_hash(password)
