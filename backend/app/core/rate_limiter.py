"""
Sliding-window per-user rate limiter and lightweight usage telemetry.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from dataclasses import dataclass

from fastapi import HTTPException, status


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-subject sliding window rate limiter."""

    def __init__(self, max_requests: int = 25, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._last_prune: float = time.monotonic()

    def _prune_expired_locked(self, cutoff: float, now: float) -> None:
        if now - self._last_prune < self.window_seconds and len(self._buckets) < 512:
            return
        stale_keys = []
        for key, bucket in self._buckets.items():
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if not bucket:
                stale_keys.append(key)
        for key in stale_keys:
            del self._buckets[key]
        self._last_prune = now

    def check(self, subject_key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            self._prune_expired_locked(cutoff, now)
            bucket = self._buckets[subject_key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=(
                        f"Rate limit exceeded ({self.max_requests} requests per "
                        f"{self.window_seconds}s). Please wait briefly."
                    ),
                )
            bucket.append(now)


@dataclass
class UsageMetrics:
    chat_requests: int = 0
    tool_calls: int = 0
    image_analyses: int = 0
    image_cache_hits: int = 0
    confirmed_actions: int = 0
    errors: int = 0


class UsageTracker:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.metrics = UsageMetrics()

    def inc(self, field: str, amount: int = 1) -> None:
        with self._lock:
            current = getattr(self.metrics, field, 0)
            setattr(self.metrics, field, current + amount)

    def snapshot(self) -> dict:
        with self._lock:
            return {
                "chat_requests": self.metrics.chat_requests,
                "tool_calls": self.metrics.tool_calls,
                "image_analyses": self.metrics.image_analyses,
                "image_cache_hits": self.metrics.image_cache_hits,
                "confirmed_actions": self.metrics.confirmed_actions,
                "errors": self.metrics.errors,
            }


chat_rate_limiter = SlidingWindowRateLimiter(max_requests=25, window_seconds=60)
guest_rate_limiter = SlidingWindowRateLimiter(max_requests=10, window_seconds=60)
usage_tracker = UsageTracker()
