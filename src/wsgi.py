"""Entry point for gunicorn:  gunicorn --chdir src wsgi:app"""
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from gtm_studio import create_app  # noqa: E402  (needs the environment loaded first)

app = create_app()
