"""Section 19 Resilience Fabric: real bounded Bulkheads and shared RetryBudgets for outbound adapters.

Closes the Section 19 Partial gaps:
  * Bulkhead: separate semaphore-bounded execution compartments per outbound dependency
    (gemini, telemetry, remediation) so saturation in one adapter never exhausts workers/threads
    for others.
  * RetryBudget: sliding-window token/ratio retry cap per adapter so retries stay strictly
    bounded relative to legitimate request volume (preventing self-inflicted retry amplification).
"""
from __future__ import annotations

import threading
import time
from collections import deque
from contextlib import contextmanager


class BulkheadFull(RuntimeError):
    pass


class Bulkhead:
    """Thread-safe bounded concurrency compartment for one outbound dependency."""

    def __init__(self, name: str, max_concurrent: int = 4, acquire_timeout: float = 0.5):
        self.name = name
        self.max_concurrent = max(1, int(max_concurrent))
        self.acquire_timeout = max(0.0, float(acquire_timeout))
        self._sem = threading.BoundedSemaphore(self.max_concurrent)
        self._lock = threading.Lock()
        self.in_flight = 0
        self.accepted = 0
        self.rejected = 0

    @contextmanager
    def acquire(self):
        ok = self._sem.acquire(timeout=self.acquire_timeout)
        if not ok:
            with self._lock:
                self.rejected += 1
            raise BulkheadFull(f"bulkhead {self.name} full (max_concurrent={self.max_concurrent})")
        with self._lock:
            self.in_flight += 1
            self.accepted += 1
        try:
            yield self
        finally:
            with self._lock:
                self.in_flight = max(0, self.in_flight - 1)
            self._sem.release()

    def snapshot(self) -> dict:
        with self._lock:
            return {
                "name": self.name,
                "max_concurrent": self.max_concurrent,
                "in_flight": self.in_flight,
                "accepted": self.accepted,
                "rejected": self.rejected,
            }


class RetryBudget:
    """Sliding-window shared retry budget (Google SRE / Finagle pattern)."""

    def __init__(self, name: str, min_retries_per_sec: float = 2.0, retry_ratio: float = 0.35, window_seconds: float = 10.0):
        self.name = name
        self.min_retries_per_sec = float(min_retries_per_sec)
        self.retry_ratio = float(retry_ratio)
        self.window_seconds = float(window_seconds)
        self._lock = threading.Lock()
        self._calls: deque[float] = deque()
        self._retries: deque[float] = deque()
        self.allowed_total = 0
        self.denied_total = 0

    def _prune(self, now: float) -> None:
        cutoff = now - self.window_seconds
        while self._calls and self._calls[0] < cutoff:
            self._calls.popleft()
        while self._retries and self._retries[0] < cutoff:
            self._retries.popleft()

    def record_call(self, now: float = None) -> None:
        t = time.monotonic() if now is None else now
        with self._lock:
            self._prune(t)
            self._calls.append(t)

    def allow_retry(self, now: float = None) -> bool:
        t = time.monotonic() if now is None else now
        with self._lock:
            self._prune(t)
            cap = max(int(self.min_retries_per_sec * self.window_seconds), int(len(self._calls) * self.retry_ratio))
            if len(self._retries) >= cap:
                self.denied_total += 1
                return False
            self._retries.append(t)
            self.allowed_total += 1
            return True

    def snapshot(self, now: float = None) -> dict:
        t = time.monotonic() if now is None else now
        with self._lock:
            self._prune(t)
            cap = max(int(self.min_retries_per_sec * self.window_seconds), int(len(self._calls) * self.retry_ratio))
            return {
                "name": self.name,
                "window_seconds": self.window_seconds,
                "calls_in_window": len(self._calls),
                "retries_in_window": len(self._retries),
                "retry_cap": cap,
                "allowed_total": self.allowed_total,
                "denied_total": self.denied_total,
            }


class ResilienceRegistry:
    def __init__(self):
        self._lock = threading.Lock()
        self._bulkheads = {
            "gemini": Bulkhead("gemini", max_concurrent=4, acquire_timeout=0.5),
            "telemetry": Bulkhead("telemetry", max_concurrent=16, acquire_timeout=0.5),
            "remediation": Bulkhead("remediation", max_concurrent=4, acquire_timeout=0.5),
        }
        self._retry_budgets = {
            "gemini": RetryBudget("gemini", min_retries_per_sec=2.0, retry_ratio=0.35, window_seconds=10.0),
            "telemetry": RetryBudget("telemetry", min_retries_per_sec=5.0, retry_ratio=0.25, window_seconds=10.0),
        }

    def bulkhead(self, name: str) -> Bulkhead:
        with self._lock:
            if name not in self._bulkheads:
                self._bulkheads[name] = Bulkhead(name)
            return self._bulkheads[name]

    def retry_budget(self, name: str) -> RetryBudget:
        with self._lock:
            if name not in self._retry_budgets:
                self._retry_budgets[name] = RetryBudget(name)
            return self._retry_budgets[name]

    def snapshot(self) -> dict:
        with self._lock:
            return {
                "bulkheads": {k: v.snapshot() for k, v in self._bulkheads.items()},
                "retry_budgets": {k: v.snapshot() for k, v in self._retry_budgets.items()},
            }


RESILIENCE = ResilienceRegistry()
