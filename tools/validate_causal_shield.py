"""Targeted CAUSAL-SHIELD validation script for local dev, CI, and judge verification.

Runs:
  1. Unit tests in tests/unit/test_causal_shield.py
  2. Ruff lint checks on backend/domain
  3. Fixture schema and invariants (tools/check_fixtures.py)
  4. Acceptance case coverage check (tests/check_cases.py)
  5. Live replay of advanced/scenario-M.json verifying docs/JUDGE_GUIDE.md and docs/TEST_EVIDENCE.md
     report the live metastability numbers (R0 and min_load_shed_pct) without stale values.
"""
from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.container import Container  # noqa: E402
from backend.domain.twin import simulate_counterfactuals  # noqa: E402


def _find_ruff() -> str:
    candidate = Path(sys.executable).resolve().parent / ("ruff.exe" if sys.platform == "win32" else "ruff")
    if candidate.exists():
        return str(candidate)
    return shutil.which("ruff") or "ruff"


def _run(cmd: list[str], label: str) -> None:
    print(f"[validate] {label}: {' '.join(cmd)}")
    proc = subprocess.run(cmd, cwd=str(ROOT))
    if proc.returncode != 0:
        raise SystemExit(f"FAILED ({proc.returncode}): {label}")


def _verify_scenario_m_docs() -> None:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        ct = Container(var_dir=Path(d))
        svc = ct.service
        inc = svc.replay("advanced/scenario-M.json", "validator", "responder", reasoning="rules")
        loaded = svc.load(inc["id"])
        bundle = svc._bundle(loaded)
        ev_proxy = SimpleNamespace(changes=bundle.changes, spans=bundle.spans, metrics=bundle.metrics)
        twin = simulate_counterfactuals(
            ev_proxy,
            loaded.attribution,
            loaded.blast_radius,
            loaded.indicator,
            loaded.plan,
            bundle.context,
            bundle.decision_time,
            svc.cfg()["safety"].get("twin"),
        )
    meta = twin.get("metastability") or {}
    r0 = meta.get("r0")
    shed = meta.get("min_load_shed_pct")
    if r0 is None or shed is None:
        raise SystemExit(f"Scenario M metastability missing: {meta}")
    r0_str = str(r0)
    shed_str = f"{shed}%"

    for rel in ("docs/JUDGE_GUIDE.md", "docs/TEST_EVIDENCE.md"):
        text = (ROOT / rel).read_text(encoding="utf-8")
        if r0_str not in text or shed_str not in text:
            raise SystemExit(f"{rel} does not match live Scenario M metastability r0={r0_str}, min_load_shed_pct={shed_str}")
        if "1.45" in text or "31.0%" in text:
            raise SystemExit(f"{rel} contains stale Scenario M values (1.45 / 31.0%)")
    print(f"[validate] Scenario M docs reconciled with live twin: R0={r0_str}, min_load_shed_pct={shed_str}")


def main() -> None:
    _run([sys.executable, "-m", "pytest", "tests/unit/test_causal_shield.py", "-q"], "causal-shield unit tests")
    _run([_find_ruff(), "check", "backend/domain"], "ruff domain check")
    _run([sys.executable, "tools/check_fixtures.py"], "fixture integrity check")
    _run([sys.executable, "tests/check_cases.py"], "acceptance cases check")
    _verify_scenario_m_docs()
    print("ALL CAUSAL-SHIELD VALIDATIONS PASSED")


if __name__ == "__main__":
    main()
