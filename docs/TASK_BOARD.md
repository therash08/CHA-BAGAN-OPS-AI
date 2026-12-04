# Task board: BanglaShield AI (Team 08)

| Member | Role | Owns |
|---|---|---|
| M1 | Team Lead (Rasidul Hoque Chowdhury) | Architecture, R7, R13, R17, infrastructure, CI/CD, integration, docs |
| M2 | Frontend | iOS Dashboard, Architecture Studio, AI Guide, Investigation, Approval, History |
| M3 | Backend | SLO, domain model, state machine, Twin, safety chain, persistence, remediation |
| M4 | AI/ML | Root-cause reasoning, Causal DAG, Gemini, agent tools, CaMeL taint & guardrails |

Status uses [`REQUIREMENT_MATRIX.md`](REQUIREMENT_MATRIX.md) vocabulary. Updated **2026-12-05** for `CAUSAL-SHIELD v2.0`.

## Completed Deliverables

| # | Deliverable | Owner | Acceptance criteria | Test result | Status |
|---|---|---|---|---|---|
| 1 | Hexagonal core, ports, AST architecture test | M1 | Core imports no framework/adapter; no hardcoded scenario IDs in `backend/` | `test_domain_imports_no_frameworks_or_adapters`, `test_no_scenario_ids_hard_coded...` pass | **VERIFIED** |
| 2 | SLI, exclusions, ladder, budget (`R1`) | M3 | A–H indicators match corrected cases; recompute from stored data (incl. read-only & alert-stream coexistence) | Indicator, recompute, toggle, and alert-stream coexistence tests pass | **VERIFIED** |
| 3 | Attribution, evidence, ruled-out list (`R2`, `R10`) | M4 | A matches cases file; I, K, L behaviors; all 10 variants | part1 A, part2 I/K/L, 9 variant tests pass | **VERIFIED** |
| 4 | Blast radius and severity (`R3`) | M3 | `E = SEV-2` single pod; `D` amplification separated | `E` and `D` pass | **VERIFIED** |
| 5 | Safety chain and recovery ladder (`R4`) | M3 | Each refusal names its guard; 3 distinct `409` conflicts | `F`, `G`, conflict tests pass | **VERIFIED** |
| 6 | Event store, outbox, idempotency, worker (`R5`, `14A`) | M3 | Idempotent replay; concurrent duplicates give 1 effect; restart persistence | Workflow tests pass on SQLite and PostgreSQL (`36 passed`) | **VERIFIED** |
| 7 | Lifecycle and closure (`R6`) | M3 | Premature close returns `409`; `RESOLVED` only from `VERIFYING` | Pass (local & live) | **VERIFIED** |
| 8 | 72 h counter SLO (`R8`) and OpenSLO/Prometheus exports | M3 | 4 tiers, resets, gaps, merchant `M-1007`, low-traffic guard, both budgeting methods, exports | `test_r8_r14.py` + `test_slo_export_endpoint` pass | **VERIFIED** |
| 9 | Query-based correlation and query budget (`R9`) | M4 | Queries logged & linked; `trace_id` / `x-request-id` / exemplar joins + gaps; budget enforced | `P`, query log, `test_r9_*` pass | **VERIFIED** (fixtures) |
| 10 | Live Prometheus / Loki / Tempo adapters | M1 | Contract tests + failover from unreachable live primary | 5 tests pass (fake HTTP server) | **IMPLEMENTED BUT NOT VERIFIED** against real backends |
| 11 | Git revert-PR saga with compensation (`R11`) | M3 | Real local commit + YAML/Istio CI check; failure compensates; sync window; Flux prediction | Pass | **PARTIAL** (no remote push / live controller sync) |
| 12 | Verification: cause vs symptom, hold, controller revert (`R12`) | M3 | `M` held load-shed; controller revert detected; Wilson 95% traffic check | Pass | **VERIFIED** |
| 13 | Bounded agent, trajectory, autonomy, kill switch, takeover (`R15`) | M4 | Replayable trajectory; `L2 → L3`; kill switch `L0`; timeout escalates | Pass | **VERIFIED** |
| 14 | 6-layer guardrails & injection handling (`R16`, `Q`, `R`) | M4 | Output, tool, policy, budget, NFKC/বাংলা input & CaMeL provenance gating | `Q`, `R`, `test_causal_shield.py` pass | **VERIFIED** |
| 15 | Gemini adapter + header key + circuit breaker | M4 | Key in header; `500`/`503` failover + rules fallback; live EN/বাংলা `/ai/classify-log` | Contract-tested + verified live on Vercel | **VERIFIED** |
| 16 | Calibration, BST PIR, correction reuse (`R14`) | M4 | Correction alters ranking; resolvable citation check; BST PIR | Pass | **VERIFIED** |
| 17 | Metrics, spans, `/v1/logs`, alerts, own SLO (`R13`, `14B`) | M1 | Alerts fire/clear; `p50`/`p95`/`p99` API latency; OTLP log buffer | `p50 27.93ms` load report + `/observability/logs` pass | **PARTIAL** (live Collector export unverified) |
| 18 | Two instances + nginx + separate worker on PG (`R17`) | M1 | `kill -9` mid-incident: 0/80 failed probes; 3 replays → 1 effect | Kill drill + PG tests pass | **VERIFIED** (Linux stack) |
| 19 | Rolling release and rollback (`14A`) | M1 | Zero failed probes on rolling script | 0/52 & 0/48 | **PARTIAL** (uses script, not R5) |
| 20 | Telemetry failover, read-only, fail-closed (`14C`) | M1 | Primary down → secondary; both down → read-only; store down → `503` | Pass | **VERIFIED** |
| 21 | OTel Collector pipeline config & Docker compose (`R7`) | M1 | `deploy/otel-collector.yaml` & `docker-compose.yml` written; `config` valid | Image build blocked (no sandbox DNS) | **BLOCKED** (Docker build) |
| 22 | Bilingual Apple iOS Web UI | M2 | Incidents, Blast Radius, Causal Twin, Evidence, Agent, Plan, Verify, Platform, Settings | Verified on Vercel + Vite build | **VERIFIED** |
| 23 | 5-Layer Causal Mechanism DAG & Falsification (`ADR-0006`) | M4 | Defeats recency bias; selective abstention on missing evidence | `test_causal_shield.py` + live A/J pass | **VERIFIED** |
| 24 | 15-Min Counterfactual Twin & `CounterfactualRiskGuard` | M3 | Argo flap, Flux regression, Metastable `R₀`, Little's Law `L = λ×W` cliffs | `test_causal_shield.py` + live G/J/M pass | **VERIFIED** |
| 25 | CaMeL Taint Provenance & 9-Link SHA-256 Decision Proof | M3, M4 | Structural taint isolation & 1-byte tamper detection across 9 stages | `test_causal_shield.py` + live A/Q pass | **VERIFIED** |
| 26 | Section 19 Bulkhead, RetryBudget, EventBus & `#/architecture` Studio | M1, M2 | Real semaphores, sliding retry budget, Pub/Sub bus, interactive SVG explorer + GitHub CI | `test_causal_shield.py` + `.github/workflows/ci.yml` | **VERIFIED** |
| 27 | Comprehensive documentation (`docs/JUDGE_GUIDE.md`, 6 ADRs, C4, matrix) | M1 | Exact mapping for human & automated evaluation | Present & synchronized | **VERIFIED** |

## Next Infrastructure Milestones (Outside Build Sandbox)

1. Run `docker compose -f deploy/docker-compose.yml up --build` on a networked Docker host and validate live OTel Collector / Prometheus / Loki / Tempo (`R7`, live `R9`, `R13`).
2. Attach a managed PostgreSQL `DATABASE_URL` in Vercel environment variables for cross-instance serverless persistence (`R17`).
3. Supply a peak-burn fixture recording for Scenario J so active 3h-old cut attribution is demonstrated alongside current latent-risk & peak-cliff detection.
