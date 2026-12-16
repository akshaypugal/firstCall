"""Small in-memory limiters: login throttling, per-user API limits and API client pacing."""
from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from typing import Callable


class SlidingWindow:
    """Counts events per key inside a rolling time window."""

    def __init__(self, limit: int, window: float, clock: Callable[[], float] = time.monotonic):
        self.limit = limit
        self.window = window
        self._clock = clock
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _trim(self, key: str, now: float) -> deque[float]:
        hits = self._hits[key]
        while hits and now - hits[0] >= self.window:
            hits.popleft()
        if not hits:
            self._hits.pop(key, None)
            return self._hits[key]
        return hits

    def count(self, key: str) -> int:
        with self._lock:
            return len(self._trim(key, self._clock()))

    def add(self, key: str) -> None:
        with self._lock:
            now = self._clock()
            self._trim(key, now).append(now)

    def allow(self, key: str) -> bool:
        """Record a hit and report whether it is within the limit."""
        with self._lock:
            now = self._clock()
            hits = self._trim(key, now)
            if len(hits) >= self.limit:
                return False
            hits.append(now)
            return True

    def retry_after(self, key: str) -> int:
        with self._lock:
            now = self._clock()
            hits = self._trim(key, now)
            if len(hits) < self.limit or not hits:
                return 0
            return max(1, int(self.window - (now - hits[0])) + 1)

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)


class Pacer:
    """Spaces calls so a client stays under N requests per second across threads."""

    def __init__(self, per_second: float, clock=time.monotonic, sleep=time.sleep):
        self._gap = 1.0 / per_second if per_second > 0 else 0.0
        self._clock = clock
        self._sleep = sleep
        self._next = 0.0
        self._lock = threading.Lock()

    def wait(self) -> None:
        if not self._gap:
            return
        with self._lock:
            now = self._clock()
            start = max(now, self._next)
            self._next = start + self._gap
        delay = start - now
        if delay > 0:
            self._sleep(delay)
