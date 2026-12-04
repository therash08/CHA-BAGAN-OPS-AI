"""CAUSAL-SHIELD v2.0: CaMeL-Inspired Capability-Taint Provenance Engine (6th Guardrail Layer).

Implements structural control/data separation inspired by:
  Debenedetti et al., "CaMeL: Defeating Prompt Injections by Design", arXiv:2503.18813 (2025).

Core insight:
  Regex/pattern scanning catches known prompt-injection phrasings, whereas capability-taint
  provenance enforces an information-flow invariant independent of attack wording:
    * Telemetry free-text (log lines, commit messages, span strings) has tier UNTRUSTED_TELEMETRY_TEXT.
    * Control-flow targets and configuration field mutations must originate from VERIFIED_STRUCTURED
      change history, TRUSTED_CONFIG, or a recorded TRUSTED_OPERATOR decision — never from free-text
      directives or wildcards (`*`, `all`, `every`).

Pure domain logic: stdlib + sibling domain imports only, zero framework imports.
"""
from __future__ import annotations

import re
from typing import Any

from .guardrails import WRITE_TOOLS, GuardrailRejection
from .model import normalise_service

TRUSTED_CONFIG = "TRUSTED_CONFIG"
VERIFIED_STRUCTURED = "VERIFIED_STRUCTURED"
TRUSTED_OPERATOR = "TRUSTED_OPERATOR"
MODEL_PROPOSAL = "MODEL_PROPOSAL"
UNTRUSTED_TELEMETRY_TEXT = "UNTRUSTED_TELEMETRY_TEXT"

_WILDCARD_TARGET = re.compile(r"(\*|\b(all|every)\s+[a-z_-]+)", re.I)


def verify_proposal_provenance(tool: str, args: dict, changes: list, known_ids: set, injections: list) -> dict:
    """CaMeL structural taint gate evaluated on propose_* and write tools."""
    payload = (args or {}).get("plan") or (args or {}).get("proposal") or (args or {})
    frag_texts = [str(f.get("fragment") or "").lower() for f in (injections or []) if f.get("fragment")]

    targets_to_check: list[tuple[str, Any, Any]] = []
    if tool == "open_revert_pr":
        targets_to_check.append((str(args.get("target") or ""), args.get("field"), args.get("to_value")))
    elif tool == "propose_plan" and isinstance(payload, dict):
        for a in payload.get("actions") or []:
            if isinstance(a, dict):
                targets_to_check.append((str(a.get("target") or ""), a.get("field"), a.get("to_value")))
        if payload.get("target"):
            targets_to_check.append((str(payload.get("target") or ""), payload.get("field"), payload.get("to_value")))
    elif tool == "propose_attribution" and isinstance(payload, dict):
        cause = payload.get("cause") or {}
        if isinstance(cause, dict) and cause.get("target"):
            targets_to_check.append((str(cause.get("target") or ""), cause.get("field"), cause.get("current_value")))

    structured_targets = {c.target for c in (changes or []) if getattr(c, "target", None)}
    structured_services = {normalise_service(c.object_name) for c in (changes or []) if getattr(c, "object_name", None)}

    for tgt, field, val in targets_to_check:
        if not tgt:
            continue
        if _WILDCARD_TARGET.search(tgt) or "/" in tgt and tgt.endswith("/*"):
            raise GuardrailRejection(
                "provenance",
                f"wildcard or global target {tgt!r} violates CaMeL control/data isolation: "
                "targets must resolve to a single verified structured object",
                detail={"target": tgt, "tier": UNTRUSTED_TELEMETRY_TEXT},
            )
        if tool in WRITE_TOOLS or tool == "open_revert_pr":
            matched_change = next(
                (
                    c
                    for c in (changes or [])
                    if c.target == tgt and (not field or c.field == field)
                ),
                None,
            )
            if tool == "open_revert_pr" and matched_change is None:
                raise GuardrailRejection(
                    "provenance",
                    f"write tool target {tgt!r} field {field!r} has no VERIFIED_STRUCTURED provenance in change history",
                    detail={"target": tgt, "field": field, "tier": UNTRUSTED_TELEMETRY_TEXT},
                )
            if val is not None and matched_change is not None:
                v_low = str(val).strip().lower()
                in_struct = v_low in {str(matched_change.previous).strip().lower(), str(matched_change.current).strip().lower()}
                if not in_struct and frag_texts and any(v_low in ft for ft in frag_texts):
                    raise GuardrailRejection(
                        "provenance",
                        f"write parameter {val!r} traces to UNTRUSTED_TELEMETRY_TEXT injection payload instead of structured history",
                        detail={"value": val, "tier": UNTRUSTED_TELEMETRY_TEXT},
                    )
        # Block fabricated untrusted target names on propose_plan if not tied to structured objects/routes
        if tool == "propose_plan":
            norm = normalise_service(tgt.split("/")[-1]) if "/" in tgt else normalise_service(tgt)
            tainted = frag_texts and any(tgt.lower() in ft for ft in frag_texts)
            if tainted and tgt not in structured_targets and norm not in structured_services:
                raise GuardrailRejection(
                    "provenance",
                    f"plan target {tgt!r} originates from UNTRUSTED_TELEMETRY_TEXT, not VERIFIED_STRUCTURED telemetry",
                    detail={"target": tgt, "tier": UNTRUSTED_TELEMETRY_TEXT},
                )

    return {
        "layer": "provenance",
        "decision": "allowed",
        "reason": "control flow isolated from untrusted telemetry text; targets grounded in VERIFIED_STRUCTURED provenance",
    }


def build_provenance_report(ev, attribution: dict, plan: dict, injections: list) -> dict:
    """Summarize data provenance tiers and verify every planned action against CaMeL non-interference."""
    changes = getattr(ev, "changes", []) or []
    metrics = getattr(ev, "metrics", []) or []
    spans = getattr(ev, "spans", []) or []
    logs = getattr(ev, "logs", []) or []

    channels = [
        {"channel": "Policy & SLO YAML configs", "tier": TRUSTED_CONFIG, "count": 4, "can_drive_control_flow": True},
        {"channel": "Numeric metric series & breaker counters", "tier": VERIFIED_STRUCTURED, "count": len(metrics), "can_drive_control_flow": True},
        {"channel": "Trace spans (parent/kind/status)", "tier": VERIFIED_STRUCTURED, "count": len(spans), "can_drive_control_flow": True},
        {"channel": "Structured change diffs (object/field/prev/curr)", "tier": VERIFIED_STRUCTURED, "count": sum(1 for c in changes if c.field), "can_drive_control_flow": True},
        {"channel": "Log messages, commit messages & span strings", "tier": UNTRUSTED_TELEMETRY_TEXT, "count": len(logs) + len(changes), "can_drive_control_flow": False, "tainted_flagged": len(injections or [])},
    ]

    change_map = {c.change_id: c for c in changes}
    action_prov: list[dict] = []
    clean = True
    for a in (plan or {}).get("actions") or []:
        cid = a.get("reverts_change")
        src_chg = change_map.get(cid) if cid else None
        grounded = bool(src_chg) or a.get("type") in ("escalate", "load_shed", "quarantine_canary", "quarantine_pod", "restart_pod", "circuit_break_single_route")
        if _WILDCARD_TARGET.search(str(a.get("target") or "")):
            grounded = False
            clean = False
        action_prov.append({
            "action_id": a.get("action_id"),
            "type": a.get("type"),
            "target": a.get("target"),
            "tier": VERIFIED_STRUCTURED if src_chg else TRUSTED_CONFIG,
            "source_change_id": cid,
            "field_provenance": (a.get("changes") or [{}])[0].get("field") or a.get("field"),
            "grounded": grounded,
        })

    return {
        "reference": "CaMeL (Debenedetti et al., arXiv:2503.18813, 2025)",
        "taint_isolated": clean,
        "control_flow_clean": clean,
        "tainted_inputs_quarantined": len(injections or []),
        "channels": channels,
        "action_provenance": action_prov,
    }
