"""R6 / R12: recovery is verified, not assumed. Cause removed and symptom resolved are recorded
separately, over a hold period, with the same SLI arithmetic as R1/R8."""
from __future__ import annotations

import math
from typing import Optional

Z_ONE_SIDED_95 = 1.6449


def wilson_upper(errors: float, n: float, z: float = Z_ONE_SIDED_95) -> float:
    """One-sided Wilson score upper bound for a binomial proportion (Wilson 1927)."""
    if n <= 0:
        return 1.0
    p = errors / n
    centre = p + z * z / (2 * n)
    spread = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return min(1.0, (centre + spread) / (1 + z * z / n))


def confidence(window: list, allowed: float) -> Optional[dict]:
    """Can the hold window *show* the error rate is within objective, not just look like it? Pools the
    window's requests and errors and compares the 95% upper bound with the allowed rate - the same
    question a canary judge (Kayenta, Argo Rollouts analysis) asks, as a test suited to count data."""
    if not window or any(s.get("requests") is None or s.get("error_rate") is None for s in window):
        return None
    n = sum(s["requests"] for s in window)
    errors = sum(s["error_rate"] * s["requests"] for s in window)
    upper = wilson_upper(errors, n)
    z2 = Z_ONE_SIDED_95 ** 2
    return {"method": "one-sided 95% Wilson score bound on the pooled hold window", "requests": n, "errors": round(errors),
            "error_rate_upper": upper, "allowed": allowed, "confident": upper < allowed,
            "requests_needed": math.ceil(z2 * (1 - allowed) / allowed)}       # the minimum n that can show it with zero errors


def verify(samples: list, objective: float, hold_samples: int, mechanism_signal: Optional[str],
           target_field: Optional[str], target_value: Optional[str]) -> dict:
    """samples: post-action observations in time order, each
       {"ts", "error_rate", "requests", "mechanism_count", "live_value", "reverted_by"}."""
    allowed = 1 - objective
    window = samples[-hold_samples:] if hold_samples else samples
    if not window:
        return {"result": "no_data", "cause_removed": None, "symptom_resolved": None,
                "reason": "no post-action observations yet; keep VERIFYING (a successful action is not a recovery)"}
    live_ok = None
    if target_field and target_value is not None:
        live_ok = all(str(s.get("live_value")) == str(target_value) for s in window if s.get("live_value") is not None)
    mech_zero = all((s.get("mechanism_count") or 0) == 0 for s in window) if mechanism_signal else None
    cause_removed = bool((live_ok if live_ok is not None else True) and (mech_zero if mech_zero is not None else True))
    burns = [(s["error_rate"] / allowed) if s.get("error_rate") is not None else None for s in window]
    symptom_resolved = all(b is not None and b < 1.0 for b in burns)
    conf = confidence(window, allowed)
    reverted = [s for s in samples if s.get("reverted_by")]
    if reverted:
        result = "controller_reverted"
        reason = (f"{reverted[0]['reverted_by']} reverted the platform's change at {reverted[0]['ts']}; the error rate returned "
                  f"(flapping between {min(s['error_rate'] for s in samples):.2%} and {max(s['error_rate'] for s in samples):.2%})")
    elif cause_removed and symptom_resolved and conf and not conf["confident"]:
        result, reason = "insufficient_traffic", (
            f"every sample is within objective, but {conf['requests']:,} requests cannot show it: the 95% upper bound on the "
            f"error rate is {conf['error_rate_upper']:.3%} against an allowed {allowed:.3%} (at least {conf['requests_needed']:,} "
            "requests are needed); keep VERIFYING")
    elif cause_removed and symptom_resolved:
        result, reason = "verified", f"indicator back within objective for {len(window)} consecutive samples (hold period)"
        if conf:
            reason += f"; 95% upper bound {conf['error_rate_upper']:.3%} < allowed {allowed:.3%} over {conf['requests']:,} requests"
    elif cause_removed and not symptom_resolved:
        result, reason = "cause_removed_symptom_persists", ("the attributed cause is gone but the user-visible error rate is still "
                                                           "above objective: a metastable state (e.g. a retry storm) sustains it")
    elif symptom_resolved and not cause_removed:
        result, reason = "symptom_resolved_cause_present", "errors stopped but the cause is still present: recovery not attributable"
    else:
        result, reason = "not_recovered", "neither the cause nor the symptom is gone"
    return {"result": result, "cause_removed": cause_removed, "symptom_resolved": symptom_resolved,
            "live_value_restored": live_ok, "mechanism_signal": mechanism_signal, "mechanism_zero": mech_zero,
            "hold_samples": len(window), "burns": burns, "samples": samples, "reason": reason, "confidence": conf,
            "objective": objective}
