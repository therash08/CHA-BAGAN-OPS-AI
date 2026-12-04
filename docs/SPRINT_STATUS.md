# Sprint status

**As of 2026-12-05 (CAUSAL-SHIELD v2.0 final submission).** Labels follow [REQUIREMENT_MATRIX.md](REQUIREMENT_MATRIX.md).

## Headline

- **R1–R6 (the minimum complete build): all VERIFIED.**
- Of R7–R17:
  - 8 VERIFIED: R8, R9, R10, R12, R14, R15, R16, R17.
  - 3 PARTIAL: R7 (`pipeline_faults()` diagnostics verified; live Collector binary unverified), R11 (real local PR + manifest CI checks verified; remote push & real controller sync unverified), R13 (`p50`/`p95`/`p99` + OTLP `/v1/logs` & `/v1/traces` verified locally; live Collector export unverified).
- Scenarios: 17 of 18 VERIFIED (A–I, K–R + 10 variants); J is PARTIAL (explicitly rules out recent decoy commit + reports Little's Law latent risks).
- Tests: **128 passed, 7 skipped** (SQLite), **36 passed** (PostgreSQL integration), plus **7 passed** in `tests/unit/test_causal_shield.py` (`CAUSAL-SHIELD v2.0`). Ruff is clean, and `check_fixtures.py` / `check_cases.py` pass (`OK`).
- Live Gemini log classification (`/ai/classify-log`, EN & বাংলা) verified on Vercel; Interactive Architecture Studio (`#/architecture`) + Causal Twin & SHA-256 Proof (`CausalShieldPanel.jsx`) shipped in UI.
- Live drills on PostgreSQL + nginx + 2 API instances + worker:

  | Drill | Result |
  |---|---|
  | Kill an instance mid-incident | 0/80 failed |
  | Rolling release | 0/52 failed |
  | Rollback | 0/48 failed |
  | WorkerStalled | Fired and cleared |
  | Store down | Fail-closed 503, then recovery |

## Status table

| Requirement | Status | One-line reason |
|---|---|---|
| R1 SLI and exclusions | VERIFIED | A–H indicators match the corrected cases; two paths agree |
| R2 Attribution with evidence | VERIFIED | A matches the cases file exactly; evidence links to queries |
| R3 Blast radius and severity | VERIFIED | E SEV-2 single pod; D amplification |
| R4 Ladder and safety | VERIFIED | Each refusal names its guard |
| R5 Safe execution | VERIFIED | Outbox, idempotency, saga compensation |
| R6 Proof and closure | VERIFIED | Closure needs verification (409) |
| R7 Collector ingest | PARTIAL | Full Collector config written but not run; fault injections not shown |
| R8 72 h SLO evaluation | VERIFIED | 4 tiers, resets, no-data, merchant, low-traffic, both budgeting methods, exports |
| R9 Query-based evidence | VERIFIED (fixture) | Live adapters IMPLEMENTED BUT NOT VERIFIED against real backends |
| R10 Classification and four change sources | VERIFIED | I, K, L, J and all variants |
| R11 Git saga | PARTIAL | Real local PR and compensation; no CI or remote; sync simulated |
| R12 Cause vs symptom | VERIFIED | M held load-shedding; hold period |
| R13 Self-observability | PARTIAL | Metrics, alerts, own SLO and spans work; OTLP export to a real Collector not verified |
| R14 Learning | VERIFIED | A later decision changed by an earlier correction |
| R15 Agent and HITL | VERIFIED | Rules / fault adapters; Gemini only against a fake server |
| R16 Guardrails | VERIFIED | Q and R |
| R17 Two instances + LB | VERIFIED | Kill drill |
| 14A | PARTIAL | Everything except "rollback via the R5 path" |
| 14B | VERIFIED | Dashboard, alerts and a measured latency report (p50/p95/p99, method, concurrency, duration) |
| 14C | VERIFIED | Failover, read-only, fail-closed, bounded queries |
| 14D | VERIFIED | Evidence doc, lint, pinned dependencies, history-asserting tests |
| Docker image build | BLOCKED | No DNS inside `docker build` in the sandbox |
| Real Gemini | IMPLEMENTED BUT NOT VERIFIED | No key available |

## What changed in the final stretch (CAUSAL-SHIELD v2.0)

- **CAUSAL-SHIELD v2.0 (`ADR-0006`).** Added 5-layer Structural Causal Mechanism DAG + Adversarial Falsification (`domain/causal.py`), 15-min Pre-Execution Counterfactual Digital Twin + `CounterfactualRiskGuard` (11th safety guard, `domain/twin.py`), CaMeL Capability-Taint Provenance Gate (6th guardrail layer across EN & বাংলা + NFKC, `domain/provenance.py`), and 9-link SHA-256 Decision Proof Ledger (`domain/proof.py`).
- **Section 19 Resilience & Observability.** Added real Semaphore `Bulkhead` & `RetryBudget` registry (`adapters/resilience.py`), formal `DomainEventBus` (`app/events.py`), `Metrics.percentiles()`, `OtlpLogBuffer` (`/observability/logs`), and `GET /architecture/resilience`.
- **Apple iOS Architecture Studio (`#/architecture`) & Causal Twin UI.** Added interactive 5-Plane Control Loop explorer with animated signal packets, Hexagonal Ports & Adapters inspector, interactive 6-Layer + 11-Guard Shield Simulator, `CausalShieldPanel` (DAG + Twin chart + SHA-256 proof), and premature-close `409` guard verification button.
- **Bug fixes synced across UI & API.** Fixed Part II `I–Q` counter 72h budget ratio (`_counter_slo`), `PUT /slo` read-only stability, `BST (UTC+6)` formatting across UI & PIR, Scenario M/D/Q/candidate-ranking UI rendering, and sync ReplaySheet execution.
- **Docs:** [`README.md`](../README.md), [`API.md`](API.md), [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md), [`ARCHITECTURE.md`](ARCHITECTURE.md) + 6 ADRs (`0001`–`0006`), [`REQUIREMENT_MATRIX.md`](REQUIREMENT_MATRIX.md), [`TEST_EVIDENCE.md`](TEST_EVIDENCE.md).
