"""Section 19 Observer / Domain Events: formal publish-subscribe event bus.

Every committed domain event is published here after persistence. Subscribers (metrics,
OTel log exporter, paging notifications) decouple side-effect delivery from IncidentService.
Subscriber failures are isolated and counted without breaking state commits.
"""
from __future__ import annotations

import logging
import threading
from typing import Callable, Optional

log = logging.getLogger("chabagan.events")


class DomainEventBus:
    def __init__(self):
        self._lock = threading.Lock()
        self._subs: list[tuple[str, Optional[set[str]], Callable[[dict], None]]] = []
        self.published_total = 0
        self.errors_total = 0

    def subscribe(self, name: str, handler: Callable[[dict], None], event_types: Optional[set[str]] = None) -> None:
        with self._lock:
            self._subs = [(n, et, h) for (n, et, h) in self._subs if n != name]
            self._subs.append((name, set(event_types) if event_types else None, handler))

    def publish(self, event: dict) -> int:
        etype = event.get("type")
        with self._lock:
            subs = [(n, et, h) for (n, et, h) in self._subs if et is None or etype in et]
            self.published_total += 1
        delivered = 0
        for name, _, handler in subs:
            try:
                handler(event)
                delivered += 1
            except Exception:
                with self._lock:
                    self.errors_total += 1
                log.exception("domain event subscriber %s failed for %s", name, etype)
        return delivered

    def snapshot(self) -> dict:
        with self._lock:
            return {
                "subscribers": [
                    {"name": n, "event_types": sorted(et) if et else ["*"]}
                    for (n, et, _) in self._subs
                ],
                "published_total": self.published_total,
                "errors_total": self.errors_total,
            }
