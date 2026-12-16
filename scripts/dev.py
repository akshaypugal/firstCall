"""Local development server: live SMARTe data when SMARTE_API_KEY is set in .env, otherwise labelled demo data. Never use this on the real server.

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
# Demo data unless a real SMARTe key is configured (in the environment or the git-ignored .env).
try:
    from dotenv import load_dotenv  # noqa: E402

    load_dotenv(ROOT / ".env", override=False)
except ImportError:
    pass
os.environ.setdefault("SMARTE_MOCK", "0" if os.environ.get("SMARTE_API_KEY") else "1")
print("SMARTe mode:", "DEMO (synthetic data)" if os.environ["SMARTE_MOCK"] == "1" else "LIVE (real SMARTe APIs, uses credits)", flush=True)

from gtm_studio import create_app  # noqa: E402

if __name__ == "__main__":
    create_app().run(host="127.0.0.1", port=8765, debug=False)
