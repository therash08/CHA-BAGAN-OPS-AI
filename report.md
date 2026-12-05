# CHA-BAGAN OPS AI (`CAUSAL-SHIELD v2.0`) — Final Judge-Level Review & Agent Action Handbook

- **Repository:** [`https://github.com/therash08/CHA-BAGAN-OPS-AI`](https://github.com/therash08/CHA-BAGAN-OPS-AI) (`main` branch — finalized hardening & verification release)
- **Live Deployment:** [`https://cha-bagan-ops-ai.vercel.app/`](https://cha-bagan-ops-ai.vercel.app/)
- **Reference Specification:** AI Builders Hackathon 2026 (`Part I §§1–16`, `Part II §§17–21`, `R1–R17`, `14A–14D`, `§19–20`, Scenarios `A–R` + `10` variants)
- **Audit Date:** `2026-12-05 (BST)`

---

## 1. Executive Judge Verdict & Rubric Scorecard

**Overall Judge Verdict: Production-Grade Architecture, Minimum + Stretch Build & Causal/Security Innovations — Verified Across Full Local Suite, CI, and Live Vercel**

The submission satisfies **6/6 Minimum Complete Build (`R1–R6`)** requirements, resolves all actionable code, test, UI, and documentation hardening items (`W1–W20`, `P1/P2`, and Round-3 Fixes 1–4), adds peer-reviewed neuro-symbolic safety modules (`CAUSAL-SHIELD v2.0`) inside an AST-enforced framework-free `backend/domain/`, passes `161` automated tests (`7` intentional Part I skips), and serves cleanly live on Vercel (`https://cha-bagan-ops-ai.vercel.app/`).

| Evaluation Dimension | Status | Observed Evidence (Current Tree) | Remaining Env/Infra Boundaries (§14D) |
|---|---|---|---|
| **Part I Minimum Build (`R1–R6`)** | **6 / 6 VERIFIED** | Dual SLI paths, `canary-route` / `mesh-local-rate-limit` / `retried-attempt` exclusions, per-service & global `PUT /slo`, per-incident action budgets, transactional outbox + Git PR saga, Wilson 95% verify, `409 VERIFICATION_REQUIRED` closure guard. | None in code; Vercel `/tmp` SQLite persists per warm container unless `DATABASE_URL` Postgres is set. |
| **Part II & Operations (`R7–R17`)** | **8 VERIFIED · 3 PARTIAL** (`R7`, `R11`, `R13`) | `R8` (`72h` counters, resets, gaps, `M-1007`, OpenSLO/Prometheus YAML), `R9` (`trace_id`/`x-request-id`/exemplars + counter-mode controller metrics), `R10` (`4` change sources + `10` variants + `504 UT`), `R12`, `R14` (`resolvable_ids` + `model_evidence_path_validity` + atomic corrections + `plan_edit` learning), `R15` (`ai_reading` + `rules_check` + `ask_operator` + live Gemini), `R16` (`6` guardrails + NFKC/বাংলা CaMeL taint), `R17` (`36` PG integration + `0/80` kill drill locally). | Live Collector/Prometheus/Loki/Tempo binaries & `docker build` unexecuted in offline sandbox (`R7`, live `R9`, `R13`); PRs stay local under `var/` unless `CHABAGAN_GITHUB_REPO` + `GITHUB_TOKEN` are set (`R11`). |
| **Section 14 Stretch (`14A–14D`)** | **14C, 14D VERIFIED · 14A, 14B VERIFIED locally** | Telemetry failover & `read_only`, `503 ReadOnlyMode` fail-closed, bounded queries (`40`), live `p50/p95/p99` API metrics, `3` alerts + `DeadMansSwitch`, chaos test suite (`6/6`), `rolling_release.sh --via-r5`. | Vercel runs serverless inline outbox (`_drain_outbox_if_serverless()`) instead of a separate worker daemon. |
| **Section 19 & Research (`CAUSAL-SHIELD v2.0`)** | **VERIFIED (`0` domain leaks)** | Pure domain enforced by AST test banning frameworks/SDKs (`fastapi`, `socket`, `http`, `http.client`, `openai`, `anthropic`, `google.genai`, `google.generativeai`, `kubernetes`, `opentelemetry`, `git`), `level > 1` relative imports, `importlib`, `__import__`, `eval`/`exec`, `.system`/`.popen`, and direct file I/O (`_check_domain_ast` + negative self-test). Includes 5-layer Causal DAG (`causal.py`), config-driven 15m Digital Twin (`twin.py`), CaMeL Taint (`provenance.py`), 9-link Proof + persisted DB event SHA-256 chain covering `from_status`/`to_status`/`note` (`proof.py` + `sql.py`), and active `Bulkhead` / `RetryBudget` (`resilience.py`). | Twin trajectories, out-of-band controller flaps, and post-action verification curves are explicitly tagged `Simulated` / `Simulated (heuristic estimate)`. |
| **Scenarios (`A–R` + `10` Variants)** | **17 / 18 VERIFIED · 1 PARTIAL (`J`) + 10 / 10 Variants** | `scripts/evaluate.py`: `SLI 5/5`, `Attribution 1/1`, `Deterministic 28/28` (`23` attributed, `4` declined `[D, J, N, P]`, `1` `needs_review` `[K]`), `90` falsified hypotheses (`6` recency-bias cases defeated), `28/28` CaMeL taint isolated & SHA-256 proofs valid. | Scenario `J` declines at `0.3×` burn & reports `2` Little's Law peak cliffs + latent risk (`PARTIAL`, requires peak-burn recording for full execution). |
| **UI, Bilingual & Telemetry Integrity** | **VERIFIED & BUILT CLEANLY** | React 18 UI (`dist/assets/index-B0C4SLYN.js`, `323.73 kB`), bilingual `EN | বাংলা`, `System | Light | Dark`, `#/architecture`, `#/guide`, `#/incidents`, `#/platform`, `#/settings`; fictional rails `PataPay` / `ChayaWallet`; clickable evidence IDs scrolling to timeline & metric rows; neutral green banner when `RESOLVED` or `burn < 1`; PR sync status pill. | `docs/screenshots/` illustrates the earlier release prior to `#/architecture` and `Causal Twin` UI additions. |

---

## 2. Final Verification Results (Observed Directly on Current Tree)

1. **Ruff Lint (`ruff check .`):** `All checks passed!` (exit `0`).
2. **Full Test Suite (`python -m pytest --tb=short`):** **`161 passed, 7 skipped, 0 failed`** in `185.99s`.
   - The `7` skips are intentional: `test_attribution_when_expected[B–H]` in `tests/acceptance/test_part1.py`, because `tests/acceptance/cases-part1.json` supplies expected exact attribution values only for `A` (scenarios `B–H` are asserted behaviorally in `test_part1.py`).
3. **Scenario Evaluator (`python scripts/evaluate.py` -> [`docs/EVALUATION.md`](docs/EVALUATION.md)):**
   - `SLI exact`: **`5 / 5`**
   - `Attribution exact`: **`1 / 1`**
   - `Deterministic`: **`28 / 28`** (`attributed: 23`, `declined: 4`, `needs_review: 1`)
   - `CAUSAL-SHIELD`: `90` adversarial hypotheses falsified (`6` recency-bias cases defeated), `28 / 28` CaMeL taint isolated, `28 / 28` SHA-256 proofs valid.
4. **Fixture & Case Integrity:** `python tools/check_fixtures.py` → **`OK`** (`39` fixture files incl. `A–R` + `10` variants); `python tests/check_cases.py` → **`OK`**.
5. **Frontend Production Build:** `npm.cmd --prefix frontend run build` → **`built in 3.46s`** (`dist/assets/index-B0C4SLYN.js`, `323.73 kB`; `dist/assets/index-vQNBdmDx.css`, `35.94 kB`).
6. **CAUSAL-SHIELD Targeted Validator (`python tools/validate_causal_shield.py`):** **`ALL CAUSAL-SHIELD VALIDATIONS PASSED`** (`10/10` unit tests in `tests/unit/test_causal_shield.py`, `ruff check backend/domain`, `tools/check_fixtures.py`, `tests/check_cases.py`, and live Scenario M metastability check verifying `docs/JUDGE_GUIDE.md` and `docs/TEST_EVIDENCE.md` match `R0=1.3` and `min_load_shed_pct=23.1%`).

---

## 3. Complete Hardening Changelog (`W1–W20` + `P1/P2` + Judge Review Fixes)

| Work Item | What Was Improved | Key Files |
|---|---|---|
| **W1** (Gemini IDs & Timeouts) | Normalized Gemini evidence ID `C1` → `change_id`; raised client fetch timeouts to `60s`. | `backend/domain/guardrails.py`, `frontend/src/components/IncidentList.jsx`, `AIGuide.jsx`, `ArchitectureView.jsx` |
| **W2** (Scoped Budgets & Precedence) | Scoped `max_actions_per_hour` per `stream` (`inc.id`); sorted `REFUSE` verdicts before `APPROVAL`. | `backend/adapters/store/sql.py`, `backend/app/service.py`, `backend/domain/safety.py` |
| **W3** (Causal Falsification Truth) | Replaced hardcoded falsification verdicts with signal-derived `FALSIFIED` / `VERIFIED` / `INCONCLUSIVE`. | `backend/domain/causal.py` |
| **W4** (Honest Config Twin) | Moved simulation defaults to `config/safety.yaml::twin`, removed forced `1.25` floor, exposed `assumptions_used` & `"Simulated (heuristic estimate)"` label, rendered in UI. | `backend/domain/twin.py`, `config/safety.yaml`, `frontend/src/components/CausalShieldPanel.jsx` |
| **W5** (DB SHA-256 Event Chain) | Persisted `_content_hash`, `_prev_hash`, `_hash` on every SQLite/Postgres event row; `verify_event_chain()` detects 1-byte DB tamper; displayed in Proof UI. | `backend/adapters/store/sql.py`, `backend/domain/lifecycle.py`, `backend/domain/proof.py`, `CausalShieldPanel.jsx` |
| **W6 & W7** (Deployment & Runtime Honesty) | Fixed `ArchitectureView` node/label accuracy (`live.py`, unified 11-guard copy matching explicit `config/safety.yaml` chain), per-lambda Vercel instance ID, and `/readyz` `git_sha` + `X-Git-SHA` header. | `frontend/src/components/ArchitectureView.jsx`, `config/safety.yaml`, `backend/app/container.py`, `backend/api/main.py` |
| **W8 & W16** (Substantive AI & OTel Spans) | Preserved `ai_reading` alongside `rules_check`, honored `ask_operator` → `NEEDS_REVIEW`, exposed `run.plan`, emitted `llm.call`, `stage.collect`, `stage.observe`, `stage.learn` spans. | `backend/domain/agent.py`, `backend/app/service.py`, `frontend/src/components/IncidentDetail.jsx` |
| **W9, W10, W11** (Classification & Severity) | Honest short-window severity wording (`blast.py`), `504 UT` `deadline_exceeded` mechanism (`mechanisms.yaml`, `attribution.py`), unknown-entity `needs_review` check scoped to service-targeting objects (keeping `EnvoyFilter` Scenario `C` attributed). | `backend/domain/blast.py`, `config/mechanisms.yaml`, `backend/domain/attribution.py` |
| **W12 & W13** (Chaos Suite & AST Guard) | Added `6`-test chaos suite (`tests/integration/test_chaos.py`); upgraded AST test to ban `level > 1` relative imports, `importlib`, `__import__`, and direct file I/O with a negative self-test. | `tests/integration/test_chaos.py`, `tests/unit/test_domain.py` |
| **W14 & W17** (Counter Evidence & R14) | Queried `CONTROLLER_METRICS` & controller logs in counter mode; atomic `kv_updates` for `corrections` and `plan_edits`; `model_evidence_path_validity` metric; `plan_edit` learning events. | `backend/app/investigation.py`, `backend/adapters/store/sql.py`, `backend/app/service.py`, `backend/domain/learning.py` |
| **W15** (Sync State & Bulkhead) | Added explicit `sync_state` (`await_merge`, `merge_confirmed`, `controller_synced`) to Git PR metadata and acquired `RESILIENCE.bulkhead("remediation")` during dispatch. | `backend/adapters/remediation/gitpr.py`, `backend/app/service.py` |
| **P1/P2 Upgrades** | `peak_window` 5m bucket scan, per-service `PUT /slo` + UI dropdown, optional `CHABAGAN_API_TOKEN`, optional `CHABAGAN_GITHUB_REPO` + `GITHUB_TOKEN`, `--via-r5` rollback, `GET /history/PLAN-*` resolution, prior closure retained on reopen (`links`), `RESOLVED` severity preserved on recompute, accurate `canary_subset` & `single_route` scopes, isolated unit tests for all 11 guards, and event-history replay test. | `backend/app/slo_service.py`, `Settings.jsx`, `backend/api/main.py`, `gitpr.py`, `lifecycle.py`, `safety.py`, `service.py`, `test_domain.py`, `test_api.py` |
| **W18–W20** (UI Polish & Honest Docs) | Neutral green `RESOLVED` & `<1x` burn banner, `Execute` hidden prior to approval, clickable evidence IDs scrolling to timeline & metric table rows, Scenario R labeled & `Part I corrected` sorted first, fictional `PataPay` / `ChayaWallet` branding, archived internal notes to `docs/internal/`, reconciled `161 passed, 7 skipped`, and added AI Approach + Team/AI-Assistant Disclosure in `README.md`. | `IncidentDetail.jsx`, `ActionsPanel.jsx`, `EvidenceTimeline.jsx`, `IncidentList.jsx`, `ui.jsx`, `AIGuide.jsx`, `README.md`, `docs/*` |
| **Round-3 Judge Fixes** (`Fixes 1–4`) | **Fix 1 (P0):** hashed `[from_status, to_status, note or ""]` in persisted DB event chain (`d52baef`). **Fix 2 (P0):** checked mechanism `target` + `object_name` unconditionally across all object kinds while keeping Scenario C `EnvoyFilter/gateway-local-ratelimit` attributed (`bf4e05b`). **Fix 3 (P1):** expanded `_check_domain_ast()` (`http`, `google.generativeai`, `socket`, `opentelemetry`, `kubernetes`, `openai`, `anthropic`, `git`, `eval`, `exec`, `system`, `popen`) and negative self-tests (`826ffaa`). **Fix 4 (P2):** added committed `tools/validate_causal_shield.py` and reconciled Scenario M `R0=1.3` / `23.1%` in docs (`cfa4c30`). | `sql.py`, `proof.py`, `attribution.py`, `test_domain.py`, `test_workflows.py`, `tools/validate_causal_shield.py`, `docs/*` |

---

## 4. Remaining Cloud / Operator Checklist (Requires Live Credentials / Docker Host)

1. **Vercel Managed PostgreSQL (`P0-1` / `W7`):**
   - Set `DATABASE_URL=postgresql://...` in **Vercel → Project Settings → Environment Variables** and redeploy so multi-instance serverless containers share persistent event streams instead of falling back to per-instance `/tmp` SQLite.
   - Verify `GEMINI_API_KEY` quota is active if live LLM demos will run under heavy audience traffic (otherwise `RulesReasoning` / `rules_classifier` fallback handles requests seamlessly).
2. **Live Docker + OpenTelemetry Collector (`R7`, Live `R9`, Live `R13`):**
   - On a networked Docker Linux host, run:
     ```bash
     docker compose -f deploy/docker-compose.yml config
     docker compose -f deploy/docker-compose.yml up --build -d
     python tools/replay_otlp.py I --shift-to-now
     ```
   - Verify live Prometheus `:9090`, Loki `:3100`, and Tempo `:3200` with `CHABAGAN_TELEMETRY_PRIMARY=live`.
3. **Optional Visual Refresh (`P2-3`):**
   - Capture fresh high-DPI screenshots of `#/architecture`, `Causal Twin` (`CausalDAG`, `TwinChart`, SHA-256 Proof), `#/guide`, and Bangla (`বাংলা`) mode into `docs/screenshots/`.

---

## 5. Exact 2-Minute Live Judge Demo Runbook

1. **Pre-demo reset:** Open `https://cha-bagan-ops-ai.vercel.app/#/settings`, switch Identity to `admin`, click **Reset demo database** (`POST /admin/reset`), and verify **All systems ready** (`GET /readyz`).
2. **Start at `#/architecture` (`CAUSAL-SHIELD v2.0 Studio`):** Show the 5-Plane Control Loop, Hexagonal Ports & Adapters (`0` domain leaks), and interactive Guardrails & Safety Shield probes (`Prompt Injection EN & বাংলা`, `Argo CD Self-Heal Flap`).
3. **Click `Run Scenario A Demo`:** Opens `SEV-1` (`AWAITING_APPROVAL`, `14.20%`, `142×` burn) with `ledger-service` flagged `CAUSE`, clickable evidence IDs jumping directly to `Evidence`, and live `EN | বাংলা` toggle in `BST (UTC+6)`.
4. **Causal Twin tab:** Show the 5-layer DAG (`recency_bias_defeated`), 15m Digital Twin trajectories & `Heuristic assumptions`, Little's Law peak cliffs, CaMeL taint channels, and SHA-256 Decision Proof + DB persisted event chain (`verified ✓`).
5. **Plan → Verify → Close:** Switch via **Act as approver (demo identity)**, **Approve**, click **Test premature close (409 guard)** (`409 VERIFICATION_REQUIRED`) or verify Wilson 95% + **Close**, then inspect the generated Post-Incident Review (`BST, UTC+6`).
6. **Hard edge cases (1 click in `New investigation`):** `G` (`controller_flap` ESCALATED), `M` (metastable `R₀=1.3` + `load_shed` `23.1%`), `J` (`plan=[]` + Little's Law peak cliffs), `Q`/`R` (CaMeL + 6-layer guardrail rejections), and `#/platform` live Gemini EN/বাংলা `/ai/classify-log`.
