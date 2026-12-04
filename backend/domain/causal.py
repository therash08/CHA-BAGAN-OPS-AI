"""CAUSAL-SHIELD v2.0: Structural Causal Mechanism Graph & Adversarial Falsification Engine.

Solves two documented failure modes in LLM AIOps papers (OpenRCA / AIOpsLab):
  1. Symptom-as-Cause Attribution: instead of blaming the loudest failing caller, builds a
     5-layer causal DAG (change -> control_plane -> mechanism -> telemetry_signature -> edge_sli)
     and explicitly falsifies caller crash / callee crash hypotheses against response flags,
     destination_5xx, readiness gauges, and orphan CLIENT spans.
  2. Recency Bias: tests whether newer unrelated changes falsify under do(change) vs observed
     telemetry, recording `recency_bias_defeated` when a newer change is ruled out in favor of
     the mechanistically valid cause.

Pure domain logic: stdlib + relative domain imports only, zero hardcoded scenario IDs.
"""
from __future__ import annotations

from typing import Optional

from .evidence import EvidenceSet
from .model import iso


def _node(nid: str, layer: str, label: str, status: str = "neutral", **meta) -> dict:
    return {"id": nid, "layer": layer, "label": label, "status": status, "meta": meta}


def _edge(src: str, dst: str, kind: str, label: str = "", evidence_ids: Optional[list] = None) -> dict:
    return {
        "from": src,
        "to": dst,
        "kind": kind,
        "label": label,
        "evidence_ids": list(evidence_ids or []),
    }


def build_causal_graph(ev: EvidenceSet, attribution: dict, blast: dict, slo: dict) -> dict:
    """Construct the 5-layer structural causal graph and adversarial falsification matrix."""
    nodes: list[dict] = []
    edges: list[dict] = []
    seen_nodes: set[str] = set()

    def add_node(n: dict) -> str:
        if n["id"] not in seen_nodes and len(nodes) < 24:
            seen_nodes.add(n["id"])
            nodes.append(n)
        return n["id"]

    def add_edge(e: dict) -> None:
        if len(edges) < 32 and e["from"] in seen_nodes and e["to"] in seen_nodes:
            edges.append(e)

    ind = (slo or {}).get("indicator") or ev.indicator or {}
    service = (slo or {}).get("service") or (attribution.get("target_service") or "edge")
    mech = attribution.get("mechanism") or "none"
    att_status = attribution.get("status") or "declined"
    cause = attribution.get("cause") or {}
    cause_cid = cause.get("change_event")
    cause_target = cause.get("target") or attribution.get("target_service") or service
    signals = attribution.get("signals") or ev.signals or {}
    flags = signals.get("flags") or {}
    ev_cited = attribution.get("evidence") or {}

    # Layer 4: Edge SLI (symptom outcome observed by users)
    edge_id = add_node(
        _node(
            f"sli:{service}",
            "edge_sli",
            f"Edge SLI ({service})",
            status="burning" if (ind.get("burn") or 0) >= 1.0 or ind.get("latency_breach") else "healthy",
            service=service,
            error_rate=ind.get("error_rate"),
            burn=ind.get("burn"),
            latency_breach=bool(ind.get("latency_breach")),
            exclusions_removed=sum(int(e.get("removed") or 0) for e in ind.get("exclusions") or []),
        )
    )

    # Layer 3: Telemetry signature
    dist = attribution.get("distinguishing_metric")
    lead = attribution.get("leading_indicator")
    active_flags = [k for k in ("UO", "UH", "URX", "UT", "UC", "RL", "-") if flags.get(k)]
    sig_label = (dist or {}).get("signal") or (", ".join(active_flags) if active_flags else "no fault signal")
    sig_id = add_node(
        _node(
            "sig:primary",
            "telemetry_signature",
            sig_label,
            status="verified" if dist else "neutral",
            flags=active_flags,
            distinguishing=(dist or {}).get("signal"),
            leading=(lead or {}).get("signal"),
            evidence_ids=(dist or {}).get("evidence", [])[:4],
        )
    )

    lead_id = None
    if lead and lead.get("signal"):
        lead_id = add_node(
            _node(
                "sig:leading",
                "telemetry_signature",
                lead["signal"],
                status="leading",
                value=lead.get("value"),
                evidence_ids=lead.get("evidence", [])[:3],
            )
        )

    # Layer 2: Mechanism
    mech_id = add_node(
        _node(
            f"mech:{mech}",
            "mechanism",
            mech.replace("_", " "),
            status="verified" if att_status == "attributed" else ("inconclusive" if mech != "none" else "healthy"),
            mechanism=mech,
        )
    )

    # Layer 1: Control-plane object & healthy victim comparison
    cp_id = add_node(
        _node(
            f"cp:{cause_target}",
            "control_plane",
            cause_target,
            status="verified_cause" if att_status == "attributed" else "candidate",
            field=cause.get("field"),
            previous=cause.get("previous_value"),
            current=cause.get("current_value"),
        )
    )

    # Identify healthy caller victim when caller != target
    dep_path = blast.get("dependency_path") or []
    caller_name = next((s for s in dep_path if s != attribution.get("target_service") and s != "gateway-edge"), None)
    victim_id = None
    if caller_name and mech in ("pool_overflow", "active_request_overflow", "outlier_ejection", "pool_queueing"):
        victim_id = add_node(
            _node(
                f"cp:victim:{caller_name}",
                "control_plane",
                f"{caller_name} (caller)",
                status="falsified",
                role="symptom_victim",
            )
        )

    # Wire Layer 1 -> 2 -> 3 -> 4
    main_kind = "causal_verified" if att_status == "attributed" else "symptom_propagation"
    add_edge(_edge(cp_id, mech_id, main_kind, cause.get("field") or "mechanism", ev_cited.get("changes", [])[:2]))
    add_edge(_edge(mech_id, sig_id, main_kind, "emits signal", (dist or {}).get("evidence", [])[:3]))
    if lead_id:
        add_edge(_edge(mech_id, lead_id, "leading_indicator", "queues first", (lead or {}).get("evidence", [])[:2]))
        add_edge(_edge(lead_id, sig_id, "leading_indicator", "escalates to", []))
    add_edge(_edge(sig_id, edge_id, "symptom_propagation", f"burn {ind.get('burn') or 0:.1f}x", ev_cited.get("metrics", [])[:2]))
    if victim_id:
        add_edge(_edge(victim_id, edge_id, "falsified_path", "caller restart fails (victim only)", []))

    # Layer 0: Change events (candidates, ruled_out, latent_risks)
    added_cids: set[str] = set()
    for c in attribution.get("candidates") or []:
        cid = c.get("change_id")
        if not cid or cid in added_cids:
            continue
        added_cids.add(cid)
        is_cause = (cid == cause_cid) and att_status == "attributed"
        nid = add_node(
            _node(
                f"chg:{cid}",
                "change",
                f"{cid} ({c.get('target') or c.get('source')})",
                status="verified_cause" if is_cause else "co_candidate",
                change_id=cid,
                effective_at=c.get("effective_at"),
                score=c.get("score"),
            )
        )
        add_edge(_edge(nid, cp_id, "causal_verified" if is_cause else "symptom_propagation", "modifies", [cid]))

    ruled_out = attribution.get("ruled_out") or []
    for r in ruled_out[:4]:
        cid = r.get("change_event") or r.get("evidence")
        if not cid or cid in added_cids:
            continue
        added_cids.add(cid)
        nid = add_node(
            _node(
                f"chg:{cid}",
                "change",
                f"{cid} (ruled out)",
                status="falsified",
                change_id=cid,
                reason=r.get("reason"),
            )
        )
        add_edge(_edge(nid, victim_id or cp_id, "falsified_path", "falsified by mechanism", [r.get("evidence")] if r.get("evidence") else []))

    for lr in (attribution.get("latent_risks") or [])[:3]:
        cid = lr.get("change_id")
        if not cid or cid in added_cids:
            continue
        added_cids.add(cid)
        nid = add_node(
            _node(
                f"chg:latent:{cid}",
                "change",
                f"{cid} (latent risk)",
                status="latent_risk",
                change_id=cid,
                watch=lr.get("watch"),
            )
        )
        add_edge(_edge(nid, mech_id, "latent_path", "binds at peak load", [lr.get("evidence")] if lr.get("evidence") else []))

    # ------------------------------------------------------------------ Adversarial Falsification Matrix
    falsification_tests: list[dict] = []
    cause_eff = cause.get("effective_at")
    if not cause_eff and cause_cid:
        c_obj = next((x for x in ev.changes if x.change_id == cause_cid and x.effective_at), None)
        cause_eff = iso(c_obj.effective_at) if c_obj else None

    # Test 1: Caller-vs-Callee sidecar isolation (verdict derived strictly from observed signals)
    if mech in ("pool_overflow", "active_request_overflow", "outlier_ejection", "pool_queueing"):
        never_reached = (signals.get("joins") or {}).get("never_reached_callee") or []
        dest_5xx = bool(signals.get("destination_5xx"))
        span_evs = [nr["span"] for nr in never_reached[:2]]
        caller_falsified = (not dest_5xx) and (len(never_reached) > 0 or bool((dist or {}).get("signal")))
        falsification_tests.append({
            "id": "FALSIFY-CALLER-CRASH",
            "hypothesis": f"{caller_name or 'payments-api'} (caller) is broken and needs restart/scale",
            "counterfactual_prediction": "If caller app were crashing, destination/inbound SERVER spans would emit 5xx with response_flags='-' and pod restarts would spike",
            "observed": (
                f"Failures carry circuit-breaker flags at reporter=source; destination_5xx={dest_5xx}; "
                f"orphan failed CLIENT spans without callee SERVER span={len(never_reached)}"
            ),
            "verdict": "FALSIFIED" if caller_falsified else "INCONCLUSIVE",
            "discriminator": (dist or {}).get("signal") or "response_flags x reporter",
            "evidence_ids": ((dist or {}).get("evidence", []) + span_evs)[:4],
        })

    # Test 2: Callee crash vs configured mesh limit (verdict derived from destination_5xx + distinguishing signal)
    if mech in ("pool_overflow", "active_request_overflow", "rate_limited"):
        dest_5xx = bool(signals.get("destination_5xx"))
        dist_sig = (dist or {}).get("signal")
        callee_falsified = (not dest_5xx) and bool(dist_sig)
        falsification_tests.append({
            "id": "FALSIFY-CALLEE-DOWN",
            "hypothesis": f"{attribution.get('target_service') or 'upstream'} application crashed or saturated its own workers",
            "counterfactual_prediction": "Genuine upstream failure produces 5xx at reporter=destination and unhealthy pod readiness gauges",
            "observed": f"Mesh limiter/breaker counter active ({dist_sig or 'missing'}); destination_5xx={dest_5xx}",
            "verdict": "FALSIFIED" if callee_falsified else "INCONCLUSIVE",
            "discriminator": dist_sig or "reporter=destination absence",
            "evidence_ids": (dist or {}).get("evidence", [])[:4],
        })
    elif mech == "upstream_error":
        dest_5xx = bool(signals.get("destination_5xx"))
        falsification_tests.append({
            "id": "VERIFY-UPSTREAM-APP",
            "hypothesis": f"{attribution.get('target_service') or 'upstream'} itself is failing (mesh config exonerated)",
            "counterfactual_prediction": "Genuine upstream saturation produces 5xx with response_flags='-' at BOTH source and destination reporters",
            "observed": f"destination_5xx={dest_5xx}; mesh pool/ejection counters quiet",
            "verdict": "VERIFIED" if dest_5xx else "INCONCLUSIVE",
            "discriminator": "response_flags='-' at reporter=destination",
            "evidence_ids": ev_cited.get("logs", [])[:3] + ev_cited.get("metrics", [])[:2],
        })

    # Direct causal path verification record when cause is attributed cleanly
    if att_status == "attributed" and cause.get("target") and mech != "upstream_error":
        has_ev = bool((ev_cited.get("metrics") or []) and (ev_cited.get("spans") or []))
        falsification_tests.append({
            "id": "VERIFY-CAUSAL-PATH",
            "hypothesis": f"{cause.get('target')} ({cause.get('change_event') or 'runtime'}) drove {mech}",
            "counterfactual_prediction": "Direct mechanism signal + trace propagation + matching field family align before onset",
            "observed": f"target={cause.get('target')}, metrics={len(ev_cited.get('metrics') or [])}, spans={len(ev_cited.get('spans') or [])}",
            "verdict": "VERIFIED" if has_ev else "INCONCLUSIVE",
            "discriminator": (dist or {}).get("signal") or mech or "causal_mechanism",
            "evidence_ids": ((ev_cited.get("changes") or [])[:1] + (ev_cited.get("metrics") or [])[:2]),
        })

    # Test 3: Recency-vs-mechanism falsification tests
    recency_bias_defeated = False
    for i, r in enumerate(ruled_out[:4], start=1):
        cid = r.get("change_event")
        chg_obj = next((c for c in ev.changes if c.change_id == cid), None)
        chg_eff = iso(chg_obj.effective_at) if chg_obj and chg_obj.effective_at else None
        is_newer = bool(chg_eff and cause_eff and chg_eff > cause_eff)
        if is_newer or (mech == "none" and cid):
            recency_bias_defeated = True
        falsification_tests.append({
            "id": f"FALSIFY-CHANGE-{i}",
            "hypothesis": f"Change {cid or 'recent change'} caused the incident" + (" (more recent than root cause!)" if (chg_eff and cause_eff and chg_eff > cause_eff) else ""),
            "counterfactual_prediction": "Causal candidate must match failing mechanism field family, exact object identity, and causal direction prior to onset",
            "observed": r.get("reason") or "ruled out by mechanism/identity check",
            "verdict": "FALSIFIED" if r.get("reason") else "INCONCLUSIVE",
            "discriminator": "mechanism x field_family x exact_object_identity",
            "newer_than_cause": bool(chg_eff and cause_eff and chg_eff > cause_eff),
            "evidence_ids": [r["evidence"]] if r.get("evidence") else [],
        })
    if att_status == "attributed" and cause_eff and any(
        (getattr(c, "effective_at", None) and iso(c.effective_at) > cause_eff and c.change_id != cause_cid)
        for c in getattr(ev, "changes", []) or []
    ):
        recency_bias_defeated = True

    # Test 4: Dashboard-illusion counterfactual
    exclusions = ind.get("exclusions") or []
    removed_total = sum(int(e.get("removed") or 0) for e in exclusions)
    if removed_total > 0 and ind.get("error_rate_raw") is not None and ind.get("error_rate") is not None:
        raw_er = float(ind["error_rate_raw"])
        uv_er = float(ind["error_rate"])
        raw_burn = float(ind.get("burn_raw") or 0.0)
        uv_burn = float(ind.get("burn") or 0.0)
        false_page = raw_burn >= 14.4 and uv_burn < 14.4
        falsification_tests.append({
            "id": "FALSIFY-RAW-DASHBOARD",
            "hypothesis": f"Raw dashboard error rate ({raw_er:.2%}, {raw_burn:.1f}x burn) represents a genuine edge outage",
            "counterfactual_prediction": "Under do(apply_exclusions), a true user-visible edge outage remains above page threshold after removing canary, 429 RL, and retry duplicates",
            "observed": (
                f"Removed {removed_total:,} non-edge/duplicate observations -> user-visible rate is {uv_er:.2%} ({uv_burn:.1f}x burn)"
            ),
            "verdict": "FALSIFIED" if false_page else "VERIFIED",
            "discriminator": ", ".join(f"{e['id']}: -{e['removed']}" for e in exclusions if e.get("removed")),
            "evidence_ids": ev_cited.get("metrics", [])[:3],
        })

    # Test 5: Completeness / selective abstention gate
    missing = attribution.get("missing_evidence") or []
    if att_status in ("declined", "needs_review") or missing:
        falsification_tests.append({
            "id": "CHECK-OBSERVABILITY-COMPLETENESS",
            "hypothesis": "Evidence is sufficient to isolate a single actionable config object/field",
            "counterfactual_prediction": "Complete observability provides metric + trace span + non-ambiguous mechanism-matched change",
            "observed": "; ".join(missing[:3]) if missing else f"attribution status is {att_status}",
            "verdict": "INCONCLUSIVE",
            "discriminator": "causal_identifiability_gate",
            "evidence_ids": [],
        })

    verified_paths = sum(1 for t in falsification_tests if t["verdict"] == "VERIFIED")
    falsified_count = sum(1 for t in falsification_tests if t["verdict"] == "FALSIFIED")
    inconclusive_count = sum(1 for t in falsification_tests if t["verdict"] == "INCONCLUSIVE")

    return {
        "version": "causal-shield-v2",
        "nodes": nodes,
        "edges": edges,
        "falsification_tests": falsification_tests,
        "summary": {
            "verified_paths": verified_paths,
            "falsified_hypotheses": falsified_count,
            "inconclusive_checks": inconclusive_count,
            "recency_bias_defeated": recency_bias_defeated,
            "cause_verified": att_status == "attributed" and inconclusive_count == 0,
        },
    }
