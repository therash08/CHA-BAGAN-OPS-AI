"""Section 19 chaos & resilience integration suite (W12)."""
from __future__ import annotations

import threading

import pytest

from backend.adapters.resilience import Bulkhead, BulkheadFull, RetryBudget
from backend.adapters.store.sql import StoreUnavailable
from backend.app.service import ReadOnlyMode
from backend.app.worker import Worker
from backend.domain.lifecycle import DomainError
from tests.conftest import drain, make_container

A = "corrected/scenario-A.compact.json"
E = "corrected/scenario-E.compact.json"


def _first_action(inc):
    return inc["plan"]["actions"][0]


def test_chaos_telemetry_failover_and_dual_outage(svc, monkeypatch):
    monkeypatch.setenv("CHABAGAN_TELEMETRY_DOWN", "primary")
    inc = svc.replay(A, "alice", "responder", reasoning="rules")
    assert inc["status"] == "AWAITING_APPROVAL"

    monkeypatch.setenv("CHABAGAN_TELEMETRY_DOWN", "primary,secondary")
    inc2 = svc.replay(A, "alice", "responder", reasoning="rules")
    assert inc2["status"] == "ESCALATED"
    assert any(h["type"] == "telemetry_unavailable" for h in svc.get(inc2["id"])["history"])


def test_chaos_store_unavailable_enforces_read_only_fail_closed(svc, monkeypatch):
    inc = svc.replay(E, "alice", "responder", reasoning="rules")
    svc.set_autonomy("L3", "root", "admin", incident_id=inc["id"])
    act = _first_action(inc)
    monkeypatch.setattr(svc.store, "health", lambda: {"ok": False, "kind": "sqlite", "error": "disk full"})
    with pytest.raises(ReadOnlyMode):
        svc.execute(inc["id"], {"action_id": act["action_id"]}, "bob", "responder")


def test_chaos_outbox_lease_expiry_reclaims_cleanly(tmp_path):
    c = make_container(tmp_path / "var")
    inc = c.service.replay(A, "alice", "responder", reasoning="rules")
    act = _first_action(inc)
    c.service.approve(inc["id"], {"action_id": act["action_id"]}, "carol", "approver")

    # Worker 1 claims with expired lease (0s) and "crashes" before ack
    claimed = c.store.claim("dead-worker", lease_seconds=-5)
    assert claimed is not None

    # Worker 2 must reclaim and execute cleanly without duplicate PRs
    w2 = Worker(c, name="live-worker")
    drain(w2)
    out = c.service.get(inc["id"])
    assert out["status"] == "VERIFYING"
    assert [h["type"] for h in out["history"]].count("action_executed") == 1


def test_chaos_git_saga_failure_compensates_cleanly(tmp_path, monkeypatch):
    monkeypatch.setenv("CHABAGAN_GIT_FAIL_AT", "open_pr")
    c = make_container(tmp_path / "var")
    w = Worker(c)
    inc = c.service.replay(A, "alice", "responder", reasoning="rules")
    c.service.approve(inc["id"], {"action_id": _first_action(inc)["action_id"]}, "carol", "approver")
    drain(w)
    failed = [h for h in c.store.load(inc["id"]) if h["type"] == "action_failed"]
    assert failed and any(s["step"].startswith("compensate") for s in failed[0]["data"]["saga"])
    assert not c.git.list_prs()
    assert "cha-bagan/" not in c.git._git("branch", "--list")


def test_chaos_concurrent_execution_race_yields_single_side_effect(tmp_path):
    c = make_container(tmp_path / "var")
    w = Worker(c)
    inc = c.service.replay(E, "alice", "responder", reasoning="rules")
    c.service.set_autonomy("L3", "root", "admin", incident_id=inc["id"])
    act = _first_action(inc)
    errors = []

    def fire():
        try:
            c.service.execute(inc["id"], {"action_id": act["action_id"]}, "bob", "responder", "RACE-KEY-1")
        except (DomainError, StoreUnavailable) as exc:
            errors.append(getattr(exc, "code", str(exc)))

    threads = [threading.Thread(target=fire) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    drain(w)
    hist = c.service.get(inc["id"])["history"]
    assert [h["type"] for h in hist].count("action_executed") == 1


def test_chaos_bulkhead_and_retry_budget_saturation():
    bh = Bulkhead("remediation", max_concurrent=1, acquire_timeout=0.02)
    with bh.acquire():
        with pytest.raises(BulkheadFull):
            with bh.acquire():
                pass
    assert bh.rejected == 1

    rb = RetryBudget("telemetry", min_retries_per_sec=0.1, retry_ratio=0.1, window_seconds=10.0)
    rb.record_call(now=100.0)
    assert rb.allow_retry(now=100.1) is True
    assert rb.allow_retry(now=100.2) is False
    assert rb.denied_total == 1
