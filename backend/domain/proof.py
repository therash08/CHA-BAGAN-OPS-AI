"""CAUSAL-SHIELD v2.0: Cryptographic SHA-256 Hash-Chained Decision Proof Ledger.

Creates an independent, verifiable SHA-256 hash chain across all 9 stages of an incident's
lifecycle — from observation intake through SLI computation, causal falsification, counterfactual
simulation, CaMeL taint gate, 11-guard safety chain, human checkpoint, idempotent execution, and
Wilson 95% statistical verification & closure.

Pure domain logic: stdlib only, zero framework imports.
"""
from __future__ import annotations

import hashlib
import json
from typing import Any

GENESIS_HASH = "0" * 64


def _canon(obj: Any) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), default=str)


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def verify_event_chain(history: list) -> dict:
    """W5: Verify persisted per-event SHA-256 chain written in SqlStore.append()."""
    if not history:
        return {"valid": True, "checked_events": 0, "tampered_seq": None, "head_hash": GENESIS_HASH, "mode": "no_history"}
    prev = GENESIS_HASH
    checked = 0
    for h in history:
        d = h.get("data") or {}
        if "_hash" not in d:
            continue
        seq = h.get("seq")
        stored_content = d.get("_content_hash")
        computed_content = h.get("_computed_content_hash")
        if computed_content is not None and stored_content != computed_content:
            return {"valid": False, "checked_events": checked, "tampered_seq": seq, "head_hash": prev,
                    "reason": f"event seq {seq} content digest mismatch (DB row modified)"}
        if d.get("_prev_hash") != prev:
            return {"valid": False, "checked_events": checked, "tampered_seq": seq, "head_hash": prev,
                    "reason": f"event seq {seq} prev_hash mismatch"}
        meta_canon = _canon([h.get("from_status"), h.get("to_status"), h.get("note") or ""])
        expected_ev = _sha256(
            f"{prev}|{seq}|{h.get('type')}|{h.get('ts')}|{h.get('actor')}|{h.get('role')}|{meta_canon}|{stored_content}"
        )
        if d.get("_hash") != expected_ev:
            return {"valid": False, "checked_events": checked, "tampered_seq": seq, "head_hash": prev,
                    "reason": f"event seq {seq} hash mismatch"}
        prev = expected_ev
        checked += 1
    return {
        "valid": True,
        "checked_events": checked,
        "tampered_seq": None,
        "head_hash": prev,
        "mode": "persisted_event_chain" if checked else "summary_digest_only",
    }


def build_decision_proof(inc: dict) -> dict:
    """Build and self-verify a 9-link SHA-256 decision proof ledger from an incident snapshot."""
    ind_root = inc.get("indicator") or {}
    ind = ind_root.get("indicator") or {}
    att = inc.get("attribution") or {}
    cg = att.get("causal_graph") or {}
    twin = att.get("counterfactual_twin") or {}
    prov = att.get("provenance") or {}
    plan = inc.get("plan") or {}
    ver = inc.get("verification") or {}
    closure = inc.get("closure") or {}
    actions = inc.get("actions") or {}
    dec = inc.get("decision") or {}

    approvals = []
    executions = []
    for aid, rec in sorted(actions.items()):
        for ev in rec.get("events") or []:
            if ev.get("type") in ("approval_granted", "approval_rejected"):
                approvals.append({"action_id": aid, "type": ev.get("type"), "actor": ev.get("actor"), "ts": ev.get("ts")})
            elif ev.get("type") in ("action_executed", "action_replayed"):
                executions.append({"action_id": aid, "type": ev.get("type"), "idempotency_key": rec.get("idempotency_key"), "ts": ev.get("ts")})

    cause = att.get("cause") or {}
    stage_payloads = [
        (
            "observation_intake",
            {
                "incident_id": inc.get("id"),
                "service": inc.get("service"),
                "observation_id": (inc.get("source") or {}).get("observation_id"),
                "fixture": (inc.get("source") or {}).get("fixture"),
                "window": (inc.get("source") or {}).get("window"),
            },
        ),
        (
            "sli_measurement",
            {
                "objective": ind.get("objective") or ind_root.get("objective"),
                "total": ind.get("total"),
                "errors": ind.get("errors"),
                "error_rate": ind.get("error_rate"),
                "burn": ind.get("burn"),
                "exclusions": [{"id": e.get("id"), "removed": e.get("removed")} for e in (ind.get("exclusions") or [])],
            },
        ),
        (
            "causal_falsification",
            {
                "status": att.get("status"),
                "mechanism": att.get("mechanism"),
                "cause": {"target": cause.get("target"), "field": cause.get("field"), "change_event": cause.get("change_event")},
                "summary": cg.get("summary"),
                "evidence": att.get("evidence"),
            },
        ),
        (
            "counterfactual_twin",
            {
                "metastability": twin.get("metastability"),
                "recommended_action_id": twin.get("recommended_action_id"),
                "peak_cliffs_count": len(twin.get("peak_cliffs") or []),
            },
        ),
        (
            "provenance_taint_gate",
            {
                "taint_isolated": prov.get("taint_isolated"),
                "control_flow_clean": prov.get("control_flow_clean"),
                "injections_quarantined": [x.get("id") for x in (inc.get("injections") or [])],
            },
        ),
        (
            "safety_chain",
            {
                "plan_id": plan.get("plan_id"),
                "actions": [
                    {
                        "action_id": a.get("action_id"),
                        "type": a.get("type"),
                        "verdict": (a.get("safety") or {}).get("verdict"),
                        "guards": [{"guard": g.get("guard"), "verdict": g.get("verdict")} for g in ((a.get("safety") or {}).get("guards") or [])],
                    }
                    for a in (plan.get("actions") or [])
                ],
            },
        ),
        (
            "human_checkpoint",
            {
                "attribution_decision": {"kind": dec.get("kind")},
                "approvals": approvals,
                "taken_over_by": inc.get("taken_over_by"),
            },
        ),
        (
            "idempotent_execution",
            {
                "executions": executions,
                "applied_pr": [a.get("pr", {}).get("id") for a in ((inc.get("simulated_cluster") or {}).get("applied") or []) if a.get("pr")],
            },
        ),
        (
            "statistical_verification",
            {
                "result": ver.get("result"),
                "cause_removed": ver.get("cause_removed"),
                "symptom_resolved": ver.get("symptom_resolved"),
                "wilson_confidence": ver.get("confidence"),
                "closure": {"actor": closure.get("actor"), "budget_consumed": closure.get("budget_consumed")},
            },
        ),
    ]

    links: list[dict] = []
    prev = GENESIS_HASH
    populated = 0
    for idx, (stage, payload) in enumerate(stage_payloads):
        phash = _sha256(_canon(payload))
        lhash = _sha256(f"{prev}|{stage}|{phash}")
        has_data = any(bool(v) for v in payload.values())
        if has_data:
            populated += 1
        links.append({
            "index": idx,
            "stage": stage,
            "populated": has_data,
            "prev_hash": prev,
            "payload_hash": phash,
            "link_hash": lhash,
            "payload": payload,
        })
        prev = lhash

    ev_chain = verify_event_chain(inc.get("history") or [])
    proof = {
        "algorithm": "SHA-256",
        "incident_id": inc.get("id"),
        "genesis_hash": GENESIS_HASH,
        "chain_head": prev,
        "populated_links": populated,
        "total_links": len(links),
        "links": links,
        "event_chain": ev_chain,
    }
    ver_res = verify_decision_proof(proof)
    if not ev_chain["valid"]:
        ver_res["valid"] = False
        ver_res["tampered_seq"] = ev_chain.get("tampered_seq")
        ver_res["reason"] = ev_chain.get("reason") or "persisted event chain tamper detected"
    proof["verification"] = ver_res
    return proof


def verify_decision_proof(proof: dict) -> dict:
    """Recompute every payload_hash and link_hash from GENESIS_HASH to verify tamper-freeness."""
    links = (proof or {}).get("links") or []
    if not links:
        return {"valid": False, "verified_links": 0, "populated_links": 0, "tampered_index": 0, "reason": "empty proof chain"}
    prev = (proof or {}).get("genesis_hash") or GENESIS_HASH
    verified = 0
    populated = 0
    for i, link in enumerate(links):
        if link.get("prev_hash") != prev:
            return {"valid": False, "verified_links": verified, "populated_links": populated, "tampered_index": i,
                    "reason": f"prev_hash mismatch at link {i} ({link.get('stage')})"}
        expected_phash = _sha256(_canon(link.get("payload")))
        if link.get("payload_hash") != expected_phash:
            return {"valid": False, "verified_links": verified, "populated_links": populated, "tampered_index": i,
                    "reason": f"payload_hash mismatch at link {i} ({link.get('stage')})"}
        expected_lhash = _sha256(f"{prev}|{link.get('stage')}|{expected_phash}")
        if link.get("link_hash") != expected_lhash:
            return {"valid": False, "verified_links": verified, "populated_links": populated, "tampered_index": i,
                    "reason": f"link_hash mismatch at link {i} ({link.get('stage')})"}
        prev = expected_lhash
        verified += 1
        if link.get("populated"):
            populated += 1
    if (proof or {}).get("chain_head") != prev:
        return {"valid": False, "verified_links": verified, "populated_links": populated, "tampered_index": len(links) - 1,
                "reason": "chain_head mismatch"}
    return {
        "valid": True,
        "verified_links": verified,
        "populated_links": populated,
        "tampered_index": None,
        "reason": f"all {verified} SHA-256 proof links verified intact from genesis",
    }
