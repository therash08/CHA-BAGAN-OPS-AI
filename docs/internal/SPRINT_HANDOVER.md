# Sprint handover

For any engineer or reviewer picking up the repository next. Start with [`JUDGE_GUIDE.md`](JUDGE_GUIDE.md) and [`REQUIREMENT_MATRIX.md`](REQUIREMENT_MATRIX.md).

## State of the tree

- **Published repository:** [`therash08/CHA-BAGAN-OPS-AI`](https://github.com/therash08/CHA-BAGAN-OPS-AI) (`main` branch, CI workflow at [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)).
- **Live deployment:** [`cha-bagan-ops-ai.vercel.app`](https://cha-bagan-ops-ai.vercel.app/).
- Code, tests, UI (`#/architecture`, `#/guide`, `#/incidents`, `#/platform`, `#/settings`), ADRs (`0001`–`0006`), and verification docs are up to date for everything marked **VERIFIED**.
- Runtime state lives in `var/` (git-ignored): the SQLite DB, the PostgreSQL cluster, the local GitOps repository for revert PRs, logs, and pids. `var/` is safe to delete and recreated on start.
- `.env` is git-ignored; copy it from `.env.example`. **Never commit real keys.**

## How to run (5 minutes)

```bash
python -m pip install -r requirements.txt
(cd frontend && npm ci && npm run build)
python -m pytest
```

For the full multi-instance R17 stack (PostgreSQL + 2 APIs + nginx + worker):

```bash
bash scripts/setup_postgres.sh
export DATABASE_URL=postgresql://chabagan@127.0.0.1:55432/chabagan
bash scripts/start_stack.sh
```

Then open `http://127.0.0.1:8080` and follow [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md).

When running `tests/integration` against PostgreSQL, point `CHABAGAN_TEST_DATABASE_URL` at a dedicated test database (not the live stack's database), because integration tests reset the target database.

## Where things are

| Need | Look at |
|---|---|
| Eight-stage pipeline & event-sourced coordinator | `backend/app/service.py::_pipeline`, `DomainEventBus` in `backend/app/events.py` |
| Attribution, 5-layer Causal DAG & falsification | `backend/domain/attribution.py`, `backend/domain/causal.py` |
| Counterfactual Digital Twin & 11-guard safety chain | `backend/domain/twin.py`, `backend/domain/safety.py`, `config/safety.yaml` |
| Bounded agent, 6 guardrails, CaMeL taint & SHA-256 ledger | `backend/domain/agent.py`, `backend/domain/guardrails.py`, `backend/domain/provenance.py`, `backend/domain/proof.py` |
| 72 h counter evaluator | `backend/domain/slo72.py`, `backend/app/slo_service.py::_counter_slo` |
| Store, outbox, idempotency, Bulkheads & RetryBudgets | `backend/adapters/store/sql.py`, `backend/app/worker.py`, `backend/adapters/resilience.py` |
| Git PR saga (local repo + simulated fallback) | `backend/adapters/remediation/gitpr.py` |
| Telemetry adapters & failover | `backend/adapters/fixture/telemetry.py`, `backend/adapters/telemetry/live.py`, `backend/app/container.py` |
| Apple iOS React Web UI | `frontend/src/components/*.jsx`, `frontend/src/styles.css` |

## Decisions already made

- **Corrected reading.** Uses Section 17 corrected fixtures (`fixtures/corrected/`). Original Part I fixtures remain replayable.
- **Missing history.** Defaults to `assume_clean` and states this explicitly everywhere. Switchable via Settings or `PUT /slo {"missing_history": "assume_sustained"}`.
- **Git remediation** always runs at `L1` (human confirmation required).
- **No invented confidence numbers.** Calibration displays `n/a` until human operators review attributions; `strip_probability_claims()` removes invented model percentages.

## Follow-up tasks for live-cluster environments

| # | Task | Owner | Done when |
|---|---|---|---|
| 1 | `docker compose -f deploy/docker-compose.yml up --build` on a networked Docker host + `otelcol-contrib validate --config deploy/otel-collector.yaml` | M1 | All containers healthy and Collector pipeline validated cleanly |
| 2 | `python tools/replay_otlp.py I --shift-to-now` + `CHABAGAN_TELEMETRY_PRIMARY=live` against running Prometheus / Loki / Tempo | M1, M4 | Same attribution as fixture path; PromQL/LogQL/TraceQL queries visible in backends |
| 3 | R7 injected faults against live Collector (`--split`, broken traceparent, dropped exemplars, 90s Collector stop) | M1 | Each fault surfaced in `pipeline_faults()` / degraded mode without double counting |
| 4 | Provision managed PostgreSQL `DATABASE_URL` on Vercel alongside `GEMINI_API_KEY` | M1 | Multi-instance serverless state persists in shared Postgres (eliminating ephemeral `/tmp` SQLite splits) |
| 5 | R11 remote Git + real Argo/Flux sync webhook integration | M3 | Revert PR pushed to remote Git host with controller `sync_confirmed` |
| 6 | Peak-burn recording for Scenario J so 3h-old limit cut fires active incident attribution (beyond current latent risk / peak-cliff warning) | M4 | Scenario J attributes to older cut while ruling out recent commit |
