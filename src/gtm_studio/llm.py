"""OpenAI chat client used for the jobs AI is good at: filters, explanations and drafts.

Calls are made on the server only, one request per user action (never in loops),
and an hourly budget protects the key's usage limit.
"""
from __future__ import annotations

import json
import logging
import time
from typing import Any, Callable

import requests

from .limits import SlidingWindow

log = logging.getLogger("gtm.llm")


class LLMError(Exception):
    """kind: not_configured, budget, timeout, upstream, bad_output."""

    def __init__(self, kind: str, message: str):
        super().__init__(message)
        self.kind = kind


class LLMClient:
    def __init__(
        self,
        api_key: str,
        model: str = "gpt-4o-mini",
        base_url: str = "https://api.openai.com/v1",
        calls_per_hour: int = 120,
        session: requests.Session | None = None,
        timeout: float = 40,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.api_key = api_key
        self.model = model
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self._session = session or requests.Session()
        self._budget = SlidingWindow(calls_per_hour, 3600, clock)

    @property
    def enabled(self) -> bool:
        return bool(self.api_key)

    def complete_json(self, system: str, user: str, max_tokens: int = 900) -> dict[str, Any]:
        if not self.api_key:
            raise LLMError("not_configured", "LLM_API_KEY is not set on the server.")
        if not self._budget.allow("global"):
            raise LLMError("budget", "The AI call budget for this hour is used up.")
        payload = {
            "model": self.model,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
            "max_tokens": max_tokens,
        }
        try:
            resp = self._session.post(
                f"{self.base_url}/chat/completions",
                json=payload,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                timeout=self.timeout,
            )
        except requests.Timeout as exc:
            raise LLMError("timeout", "The AI model took too long to answer.") from exc
        except requests.RequestException as exc:
            raise LLMError("upstream", "Could not reach the AI model.") from exc
        if resp.status_code >= 400:
            log.warning("llm call failed status=%s", resp.status_code)
            raise LLMError("upstream", f"The AI model returned an error ({resp.status_code}).")
        try:
            content = resp.json()["choices"][0]["message"]["content"]
            parsed = json.loads(content)
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise LLMError("bad_output", "The AI model returned something unreadable.") from exc
        if not isinstance(parsed, dict):
            raise LLMError("bad_output", "The AI model returned something unreadable.")
        return parsed
