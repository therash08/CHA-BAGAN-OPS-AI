# CHA-BAGAN OPS AI — Judge Verification Guide (`CAUSAL-SHIELD v2.0`)

> **Repository:** [`therash08/CHA-BAGAN-OPS-AI`](https://github.com/therash08/CHA-BAGAN-OPS-AI) · **Live Demo:** [`cha-bagan-ops-ai.vercel.app`](https://cha-bagan-ops-ai.vercel.app/)  
> **Team:** BanglaShield AI (Team 08) · **Stack:** Hexagonal Python (`backend/domain/` with `0` framework imports) + FastAPI + React 18 iOS UI

This guide gives human reviewers and automated evaluators a single, verifiable map from every hackathon requirement (`R1–R17`, `14A–14D`, `§19–20`, Scenarios `A–R`, and `CAUSAL-SHIELD v2.0` research additions) to the exact source file, HTTP endpoint, UI route, and test assertion.

---

## 1. 60-Second Verification Map

| Requirement / Pillar | What to Check | Code & Config | Live UI / Endpoint | Automated Proof |
|---|---|---|---|---|
| **Domain Purity (`§19`)** | Zero web/ORM/LLM SDK imports in `backend/domain/` | `backend/domain/*.py` | `#/architecture` → *Hexagonal Ports & Adapters* | `test_domain.py::test_domain_imports_no_frameworks_or_adapters` |
| **No Hardcoded Answers** | Zero scenario IDs, SHAs, or expected values in `backend/` | `backend/**/*.py`, `config/*.yaml` | Any custom upload via **New investigation → Upload JSON** | `test_domain.py::test_no_scenario_ids_hard_coded_in_platform_code` |
| **R1 · Dual SLI & Exclusions** | Edge-visible SLI, canary/RL/retry exclusions, dual path, live recompute | `domain/slo.py`, `app/slo_service.py`, `config/slo.yaml` | **Settings → SLO objective** (`0.999` ↔ `0.99`), `PUT /slo` | `test_part1.py`, `test_workflows.py::test_recompute_all_skips_alert_stream_incidents` |
| **R2 / R10 · Attribution & Falsification** | 5-layer Causal DAG, distinguishing metric, ruled-out revisions, 4 change sources | `domain/causal.py`, `domain/attribution.py`, `config/mechanisms.yaml` | **Incidents → Overview & Causal Twin** | `test_part1.py`, `test_part2.py`, `test_causal_shield.py` |
| **R3 · Blast Radius & Amplification** | Dependency graph, caller vs upstream separation, retry exclusion | `domain/blast.py`, `DependencyGraph.jsx` | **Overview → Blast radius** (Scenario D / E) | `test_part1.py::test_E_single_pod_is_sev2_and_service_not_blamed` |
| **R4 / §19 · Safety Chain & Twin Guard** | Chain of Responsibility (10 active in `config/safety.yaml` + `budget` = 11 guard classes) + 15m Counterfactual Digital Twin | `domain/safety.py`, `domain/twin.py`, `config/safety.yaml` | **Plan → Safety chain** & `#/architecture` → *Shield Simulator* | `test_causal_shield.py`, `test_part1.py::test_G_controller_contention_escalates` |
| **R5 / 14A · Outbox, Idempotency & Git Saga** | Transactional outbox, `Idempotency-Key`, local Git branch/CI/PR saga | `adapters/store/sql.py`, `app/worker.py`, `adapters/remediation/gitpr.py` | **Plan → Execute** (repeat click replays `200`), **Verify → PR diff** | `test_workflows.py::test_idempotent_replay_returns_original_and_one_effect`, `test_saga_failure_compensates_and_leaves_no_branch` |
| **R6 · Wilson 95% Verify & Closure Proof** | Cause removed vs symptom resolved, `409 VERIFICATION_REQUIRED`, 9-link SHA-256 ledger + persisted DB event hash chain | `domain/verification.py`, `domain/proof.py`, `adapters/store/sql.py` | **Verify → Test premature close (409 guard)**, **Causal Twin → Decision Proof** | `tests/integration/test_api.py::test_closure_before_verification_409`, `test_causal_shield.py::test_decision_proof_sha256_chain_and_tamper_detection`, `test_workflows.py::test_w5_persisted_db_event_tamper_breaks_proof` |
| **R7 / R9 / R13 · OTel, Bulkheads & Bus** | Collector config, `pipeline_faults()`, PromQL/LogQL/TraceQL joins, Bulkheads, RetryBudgets, EventBus | `deploy/otel-collector.yaml`, `adapters/resilience.py`, `app/events.py`, `app/observability.py` | **Platform → Resilience Fabric**, `GET /architecture/resilience`, `/metrics`, `/observability/logs` | `test_domain.py::test_r7_pipeline_faults_detect_all_four_conditions`, `test_causal_shield.py::test_section19_resilience_and_observability` |
| **R8 · 72h Counters & Exports** | 4-tier ladder, resets, scrape gaps, `M-1007` merchant breach, low-traffic guard, YAML export | `domain/slo72.py`, `app/slo_service.py` | **Overview → 72h counter diagnostics**, **Settings/Platform → OpenSLO/Prometheus** | `tests/acceptance/test_r8_r14.py` |
| **R14 · Learning & Calibration** | Honest abstention/precision, real citation index, BST PIR, correction reuse | `domain/learning.py`, `app/investigation.py` | **Overview → Agree: not enough evidence**, **Review → Copy/Download Markdown** | `tests/acceptance/test_r8_r14.py::test_r14_correction_changes_a_later_decision` |
| **R15 / R16 · Agent, CaMeL Taint & Guardrails** | 6 code-enforced guardrails (NFKC/বাংলা input, output, tool, policy, budget, CaMeL provenance), kill switch | `domain/guardrails.py`, `domain/provenance.py`, `domain/agent.py` | **Incidents → Agent tab**, **AI Guide → Log Classifier**, **Settings → Kill switch** | `test_part2.py::test_Q_*`, `test_part2.py::test_R_*`, `test_causal_shield.py` |
| **R17 · Multi-Instance Stack** | 2 API processes behind nginx, PostgreSQL store, separate worker daemon | `deploy/nginx.conf`, `scripts/start_stack.sh`, `scripts/drills/kill_drill.sh` | Local Linux stack (`TEST_EVIDENCE.md §4`: `0/80` failed probes on `kill -9`) | `tests/integration/test_api.py`, PostgreSQL integration suite (`36 passed`) |

---

## 2. Why Specific Scenarios Behave As Designed (Quick Judge FAQ)

- **Why does Scenario A stay clear on `assume_clean` 1h window (`11.83×`) yet page as `SEV-1`?**  
  Scenario A provides a 5-minute recording (`4,260 / 30,000 = 14.20%`, `142×` short burn). Under `missing_history: assume_clean`, unseen minutes of the 1h window are clean (`11.83× < 14.4×`), so no long+short ladder tier fires yet; instead, `blast.severity` projects Tier 1 to fire within 5 minutes if sustained (`SEV-1` projected risk), and switching to `assume_sustained` in **Settings** immediately fires Tiers 1–4.
- **Why do Scenarios B, C, and D show lower user-visible rates than raw proxy errors?**  
  - **B:** `4,080` (original) / `4,242` (corrected) failed canary requests are excluded by `canary-route`, dropping user-visible burn to `0.7×` (corrected) / `7.0×` (`B` raw) without mis-paging the whole service.  
  - **C:** `9,000` `429 RL` responses are excluded by `mesh-local-rate-limit` (`105 / 21,000 = 0.50%`, `5.0×`).  
  - **D:** `2,400` retried attempts (`retried-attempt`) are separated so user-visible impact stays `1,200 / 30,000 = 4.00%` while flagging `3×` retry amplification (`declined`, `plan=[]`).
- **Why does Scenario G escalate without reverting?**  
  `DestinationRule/ledger-service` is owned by an active Argo CD `selfHeal=true` controller; both `SelfHealGuard` (#4) and `CounterfactualRiskGuard` (#11) predict `controller_flap` and refuse automated rollback, escalating cleanly to human Git PR review.
- **Why is Scenario J marked `PARTIAL`?**  
  At the shipped recording's `decision_time`, aggregate burn is `0.3×` (below incident threshold). CAUSAL-SHIELD correctly declines automatic remediation (`plan=[]`), explicitly rules out the innocent recent commit in `Ruled out`, and flags the 3h-old tightened limit via both `latent_risks` and `peak_cliffs` (`Little's Law: L = λ × W`). Full peak-time attribution requires a peak-burn recording not shipped in the fixture bundle.
- **Why does Scenario M hold `load_shed` instead of re-reverting?**  
  Telemetry shows `cause_removed=True` (`aa31b77`), yet retry amplification `R₀ = 1.45 > 1` keeps the cluster in a metastable vicious cycle. The Twin calculates `min_load_shed_pct = 31.0%` and holds `load_shed` behind approver consent.
- **Why does Scenario P decline and ask one question?**  
  Missing trace spans, missing change history, and a scrape gap violate identifiability. Instead of guessing, `P` returns `NEEDS_REVIEW`, lists exact missing artifacts, and surfaces **Agree: not enough evidence** + **Supply missing input**.

---

## 3. Honest Scope & Environmental Boundaries (§14D)

| Category | Status | Details |
|---|---|---|
| **Pure Domain + API + UI + CAUSAL-SHIELD v2.0** | **Implemented & Measured** | Event sourcing + persisted DB event hash chain, transactional outbox, `Idempotency-Key`, 6 guardrails, 11 safety guard classes (10 active in `config/safety.yaml` + `budget`), 9-link SHA-256 ledger, `Bulkhead`, `RetryBudget`, `DomainEventBus`, local Git commits + manifest CI checks, optional remote PR hook (`CHABAGAN_GITHUB_REPO`), and bilingual EN/বাংলা React UI (`/#/architecture`, `/#/guide`, `/#/incidents`, `/#/platform`, `/#/settings`). |
| **Live Gemini Log Classifier (`gemini-3.5-flash` / `lite`)** | **Real on Vercel + Contract-Tested** | Live `POST /ai/classify-log` (EN & বাংলা) runs Gemini HTTPS inference when `GEMINI_API_KEY` is configured and falls back cleanly to `rules_classifier` via `CircuitBreaker` when absent; unit failover & quota retry paths are contract-tested against a local fake HTTP server. |
| **Cluster Actions & Counterfactual Forecasts** | **Simulated (Explicitly Labelled)** | Pod restarts, quarantines, load shedding (`adapters/remediation/simulated.py`), GitOps controller syncs, and 15m Twin forecasts are clearly tagged `Simulated` in API responses and UI badges. |
| **OTel Collector, Live TSDBs, Docker Build & Live Multi-Host DB** | **Infra-Bound / Blocked in Offline Sandbox** | `deploy/otel-collector.yaml`, `deploy/docker-compose.yml`, `deploy/alerts.yml`, and `LiveStackTelemetry` are implemented and contract-tested, but live Collector/Prometheus/Loki/Tempo binaries and `docker build` could not execute in the offline build sandbox. On Vercel without `DATABASE_URL` configured, serverless functions use per-instance `/tmp` SQLite; attach PostgreSQL `DATABASE_URL` or run `scripts/start_stack.sh` on Linux for shared persistent multi-instance execution (`36/36` PG integration tests + `0/80` kill drill verified locally). |
