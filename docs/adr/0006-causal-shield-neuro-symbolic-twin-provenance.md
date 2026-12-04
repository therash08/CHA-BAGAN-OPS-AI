# ADR-0006: CAUSAL-SHIELD v2.0 — Neuro-Symbolic Causal Falsification, Counterfactual Digital Twin, CaMeL Provenance & Cryptographic Decision Proof

- **Status:** Accepted
- **Date:** 2026-12-04
- **Owner:** Team 08 (BanglaShield AI)

## Context

Academic benchmarks and incident postmortems — notably **OpenRCA (2025)**, **AIOpsLab (Microsoft Research, arXiv:2501.06706, 2025)**, **Metastable Failures in Distributed Systems (Bronson et al., HotOS '21; Huang et al., OSDI '22)**, **SREGym (2026)**, and **CaMeL (Debenedetti et al., arXiv:2503.18813, 2025)** — expose four structural weaknesses in naive LLM-driven incident commanders:

1. **Symptom-as-cause & recency bias:** LLMs over-weight the failing gateway/caller service or the latest timestamped commit instead of testing mechanistic necessity.
2. **Blind execution without counterfactual dynamics:** agents invoke reverts without forecasting controller self-heal flapping, Flux reconcile silent regressions, persistent metastable retry storms ($R_0 > 1$), or Little's Law ($L = \lambda W$) peak-load capacity cliffs.
3. **Pattern-only injection filters:** regex scanners alone can be bypassed by zero-day phrasings if untrusted telemetry text is allowed to populate write-tool control parameters.
4. **Partial Section 19 resilience patterns & non-tamper-evident audit chains:** earlier versions lacked formal semaphore bulkheads, sliding-window retry budgets, formal domain-event pub/sub, and a cryptographic proof chain linking telemetry to human closure.

## Decision

Introduce four pure, framework-free domain modules under `backend/domain/` plus Section 19 resilience adapters:

1. **`backend/domain/causal.py` (`build_causal_graph`)**: builds a 5-layer causal DAG (`change -> control_plane -> mechanism -> telemetry_signature -> edge_sli`) and an explicit Adversarial Falsification Matrix recording `FALSIFIED` / `VERIFIED` / `INCONCLUSIVE` verdicts and `recency_bias_defeated`.
2. **`backend/domain/twin.py` (`simulate_counterfactuals`)**: simulates 15-minute `do(action)` vs `do(nothing)` trajectories, computes metastability index $R_0$ and minimum load-shed percentage, predicts Little's Law peak-load saturation cliffs, and feeds predictions into **`CounterfactualRiskGuard`** (11th guard in `backend/domain/safety.py`).
3. **`backend/domain/provenance.py` (`verify_proposal_provenance`)**: adds a 6th guardrail layer (`provenance`) in `backend/domain/agent.py` enforcing CaMeL-style trust-tier separation (`UNTRUSTED_TELEMETRY_TEXT` cannot drive write targets or field mutations; wildcards are blocked structurally).
4. **`backend/domain/proof.py` (`build_decision_proof`, `verify_decision_proof`)**: constructs and self-verifies a 9-link SHA-256 chain from observation intake through Wilson 95% closure, served at `GET /incidents/{id}/proof`.
5. **`backend/adapters/resilience.py` & `backend/app/events.py`**: implements real semaphore `Bulkhead`s, sliding-window `RetryBudget`s, a formal `DomainEventBus`, `Metrics.percentiles()`, and `OtlpLogBuffer` (`/v1/logs`).

## Consequences

- Every domain check stays 100% framework-free (`test_domain_imports_no_frameworks_or_adapters` passes).
- Scenario R (`llm-faults.json`) preserves its exact guardrail layer sequence (`output`, `tool`, `policy`, `budget`) while gaining structural protection against novel taint attacks via `provenance`.
- Scenario G's out-of-band `roll_back` and Flux-style polling actions are now independently predicted and refused by `CounterfactualRiskGuard` in addition to `SelfHealGuard`.
- Scenario J and Scenario M gain mathematically grounded Little's Law peak-cliff bounds and $R_0 > 1$ metastability metrics without breaking existing plan-empty or `load_shed` test assertions.
- Digital Twin forecasts remain explicitly labeled `Simulated` in API/UI outputs per §14D evidence honesty rules.
