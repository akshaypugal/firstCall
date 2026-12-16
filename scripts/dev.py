"""Local development server with clearly labelled demo data. Never use this on the real server.

Run:  python scripts/dev.py   then open http://127.0.0.1:8765  (login: dev / dev-password-123)
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from werkzeug.security import generate_password_hash  # noqa: E402

os.environ.setdefault("APP_LOGIN_SECRET", "local-dev-only-secret-change-me")
os.environ.setdefault("APP_USERS", "dev=" + generate_password_hash("dev-password-123"))
os.environ.setdefault("SMARTE_MOCK", "1")

from gtm_studio import create_app  # noqa: E402

if __name__ == "__main__":
    create_app().run(host="127.0.0.1", port=8765, debug=False)
