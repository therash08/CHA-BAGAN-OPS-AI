"""Replay every bundled scenario and write docs/EVALUATION.md.

An honest replay report, not a leaderboard. The organisers label exact SLI numbers for A-H and one
exact attribution (A), so accuracy is only claimed there; for everything else the report records
the decision the platform reached (attributed / declined / escalated) and checks it is deterministic.
Expected values are read from tests/acceptance/cases-*.json only; nothing is hard-coded here.

    python scripts/evaluate.py
"""
from __future__ import annotations

import json
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.app.container import Container  # noqa: E402
from tests.acceptance.test_part1 import corrected  # noqa: E402


def run(container: Container, fixture: str) -> tuple[dict, float]:
    t0 = time.perf_counter()
    if fixture.startswith("agentic/"):        # R is a faulty-model drill: a valid observation, a misbehaving model
        inc = container.service.replay("corrected/scenario-A.compact.json", "evaluator", "responder", reasoning="fault")
    else:
        inc = container.service.replay(fixture, "evaluator", "responder", reasoning="rules")
    return inc, (time.perf_counter() - t0) * 1000


def decision(inc: dict) -> str:
    a = inc.get("attribution") or {}
    return f"{a.get('status', '-')}:{a.get('mechanism', '-')}:{(a.get('cause') or {}).get('change_event', '-')}"


def main() -> None:
    cases1 = json.loads((ROOT / "tests/acceptance/cases-part1.json").read_text())["cases"]
    cases2 = json.loads((ROOT / "tests/acceptance/cases-part2.json").read_text())["cases"]
    variants = sorted((ROOT / "fixtures/advanced/variants").glob("*.json"))
    jobs = [(c["id"], f"corrected/{c['fixture']}", corrected(c)) for c in cases1]
    jobs += [(c["id"], c["fixture"], {"expected_text": c["expected"]}) for c in cases2 if c.get("fixture")]
    jobs += [(f"variant:{p.stem}", f"advanced/variants/{p.name}", None) for p in variants]

    rows, sli_checked, sli_ok, attr_checked, attr_ok, stable = [], 0, 0, 0, 0, 0
    falsified_total = recency_defeated = meta_detected = taint_ok = proof_ok = 0
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d1, tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d2:
        a, b = Container(var_dir=Path(d1)), Container(var_dir=Path(d2))
        for cid, fixture, exp in jobs:
            try:
                inc, ms = run(a, fixture)
            except Exception as e:                       # report it; never hide a document the platform refused
                rows.append((cid, "rejected", "—", str(e)[:90], "—", "—", "—", "—", "—"))
                continue
            again, _ = run(b, fixture)
            same = decision(inc) == decision(again)
            stable += same
            att = inc.get("attribution") or {}
            ind = (inc.get("indicator") or {}).get("indicator") or {}
            cg = (att.get("causal_graph") or {}).get("summary") or {}
            twin_meta = (att.get("counterfactual_twin") or {}).get("metastability") or {}
            prov = att.get("provenance") or {}
            dp = (inc.get("decision_proof") or {}).get("verification") or {}
            falsified_total += int(cg.get("falsified_hypotheses") or 0)
            recency_defeated += int(bool(cg.get("recency_bias_defeated")))
            meta_detected += int(twin_meta.get("state") in ("metastable_storm", "at_risk"))
            taint_ok += int(bool(prov.get("taint_isolated")))
            proof_ok += int(bool(dp.get("valid")))
            sli = attr = "—"
            if exp and "user_visible" in exp:
                uv = exp["user_visible"]
                good = ind.get("errors") == uv["errors"] and ind.get("total") == uv["total"]
                sli_checked += 1
                sli_ok += good
                sli = "exact" if good else f"MISMATCH ({ind.get('errors')}/{ind.get('total')} vs {uv['errors']}/{uv['total']})"
            if exp and exp.get("attribution"):
                e, cause = exp["attribution"], att.get("cause") or {}
                good = (att.get("status") == "attributed" and cause.get("target") == e["object"] and cause.get("field") == e["field"]
                        and cause.get("change_event") == e["change_event"])
                attr_checked += 1
                attr_ok += good
                attr = "exact" if good else "MISMATCH"
            if exp and exp.get("expected_text"):
                rejected = sorted({g["layer"] for st in inc.get("trajectory", []) for g in st.get("guardrails", [])
                                   if g.get("decision") == "rejected"})
                attr = "expected: " + exp["expected_text"] + (f" — guardrail rejections: {', '.join(rejected)}" if rejected else "")
            rows.append((cid, att.get("status", "—"), att.get("mechanism", "—"), cause_label(att), inc.get("status"),
                         sli, attr, "yes" if same else "NO", f"{ms:.0f}"))

    n = sum(1 for r in rows if r[1] != "rejected")
    counts = {}
    for r in rows:
        counts[r[1]] = counts.get(r[1], 0) + 1
    lines = [
        "# Evaluation: replay of every bundled scenario",
        "",
        f"Generated by `python scripts/evaluate.py` · reasoning adapter **rules** (deterministic) · {n} observation documents.",
        "",
        "This is a replay report, not an accuracy leaderboard. The organisers label exact SLI numbers for A–H and one",
        "exact attribution (A); accuracy is claimed only there. Everything else shows the decision the platform reached,",
        "so a reader can check it against the scenario's prose expectation in `tests/acceptance/cases-part2.json`.",
        "",
        "| Measure | Result |",
        "|---|---|",
        f"| SLI exact (errors and total match the organiser's numbers) | {sli_ok} / {sli_checked} |",
        f"| Attribution exact (object, field, change event) | {attr_ok} / {attr_checked} |",
        f"| Deterministic (two independent databases reach the same decision) | {stable} / {n} |",
        f"| Decisions | {', '.join(f'{k}: {v}' for k, v in sorted(counts.items()))} |",
        f"| CAUSAL-SHIELD adversarial hypotheses falsified | {falsified_total} ({recency_defeated} recency-bias cases defeated) |",
        f"| CAUSAL-SHIELD CaMeL taint isolated & SHA-256 proofs valid | {taint_ok} / {n} isolated · {proof_ok} / {n} valid · {meta_detected} metastable alerts |",
        "",
        "Declining to attribute is a decision, not a failure: the platform abstains when no change can produce the",
        "observed mechanism (selective prediction), instead of naming the most recent change.",
        "",
        "| Scenario | Attribution | Mechanism | Cause | Status | SLI | Attribution check / organiser expectation | Deterministic | ms |",
        "|---|---|---|---|---|---|---|---|---:|",
    ]
    lines += ["| " + " | ".join(str(x) for x in r) + " |" for r in rows]
    out = ROOT / "docs/EVALUATION.md"
    out.write_text("\n".join(lines) + "\n")
    print(f"wrote {out.relative_to(ROOT)}: SLI {sli_ok}/{sli_checked}, attribution {attr_ok}/{attr_checked}, deterministic {stable}/{n}")


def cause_label(att: dict) -> str:
    c = att.get("cause") or {}
    if not c:
        return "—"
    return f"`{c.get('target')}` {str(c.get('field') or '').split('.')[-1]} ({c.get('change_event')})"


if __name__ == "__main__":
    main()
