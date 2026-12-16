"""One error type for the API layer, plus translation of upstream failures into clear messages."""
from __future__ import annotations

from .llm import LLMError
from .smarte import SmarteError


class AppError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


_SMARTE = {
    "not_configured": (503, "SMARTe is not set up on this server (missing API key)."),
    "auth": (502, "SMARTe rejected the server's API key. Tell the team lead."),
    "forbidden": (502, "The SMARTe key does not allow that feature."),
    "credits": (503, "The SMARTe credits for this key are used up."),
    "rate_limit": (429, "SMARTe is rate limiting us. Wait a minute and try again."),
    "timeout": (504, "SMARTe took too long to answer. Try again."),
    "upstream": (502, "SMARTe is not answering right now. Try again shortly."),
    "bad_request": (422, "SMARTe did not accept those filters. Simplify them and try again."),
    "no_data": (404, "SMARTe returned no matching records."),
}


def from_smarte(exc: SmarteError) -> AppError:
    status, message = _SMARTE.get(exc.kind, (502, "SMARTe returned an unexpected error."))
    if exc.kind == "bad_request" and str(exc):
        message = f"SMARTe said: {str(exc)[:160]}"
    return AppError(f"smarte_{exc.kind}", message, status)


def llm_reason(exc: LLMError) -> str:
    return {
        "not_configured": "the AI model is not set up",
        "budget": "the AI call budget for this hour is used up",
        "timeout": "the AI model timed out",
        "upstream": "the AI model returned an error",
        "bad_output": "the AI model returned something unreadable",
    }.get(exc.kind, "the AI model failed")
