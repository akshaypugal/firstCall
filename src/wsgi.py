"""Entry point for gunicorn:  gunicorn --chdir src wsgi:app"""
import sys
from pathlib import Path

# Vercel loads this file by path without adding src/ to sys.path; gunicorn --chdir src already has it.
sys.path.insert(0, str(Path(__file__).resolve().parent))

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from gtm_studio import create_app  # noqa: E402  (needs the environment loaded first)

app = create_app()
