# CAUSAL-SHIELD v2.0 — Neuro-Symbolic Causal & Taint-Verified Control Plane

> **System:** CHA-BAGAN OPS AI (`Kolapata Pay` Service Mesh Incident Commander)  
> **Architecture Name:** **CAUSAL-SHIELD v2.0**  
> **Architectural Style:** Hexagonal Architecture (Ports & Adapters) + 5-Plane Neuro-Symbolic Causal Control Loop  
> **Enforced Boundary:** Zero framework/SDK/DB/network imports inside `backend/domain/` (verified via AST test `test_domain_imports_no_frameworks_or_adapters`). Decisions recorded in [`adr/`](adr/).  
> **Interactive UI Explorer:** Live at `/#/architecture` (`5-Plane Control Loop`, `Hexagonal Ports & Adapters`, `Guardrails & Safety Shield` simulator).

### Architecture at a Glance

| Pillar | Guarantee | Verification / Boundary |
|---|---|---|
| **Domain Core Purity** | **0** framework / DB / HTTP / LLM SDK imports | Static AST test on `backend/domain/` |
| **Control Loop** | **5 Planes** (Observe → Falsify → Twin → Shield → Proof) | 8-stage `IncidentService` pipeline |
| **Hard Security Boundary** | **6 Guardrail Layers** + CaMeL Taint Lattice (EN & বাংলা) | `guardrails.py` + `provenance.py` outside model |
| **Code Safety Chain** | **10 active guards** in `config/safety.yaml` (+ `budget` = 11 guard classes) incl. `counterfactual_twin` | `safety.py::run_chain` before dispatch |
| **Audit & Verification** | **9-Link SHA-256 Proof** + **Wilson 95%** traffic bound | `/incidents/{id}/proof` · 1-byte tamper test |

---

## 1. Executive Vision & The Three Core Decisions

Modern service-mesh incidents fail operators because dashboards measure **local symptoms**, not **causal mechanisms** or **control ownership**:

1. **Decision 1 — Is the SLO actually burning, or is the dashboard lying?**  
   Compute the user-visible SLI at `gateway-edge` with configurable, self-explaining exclusions (`canary-route`, `mesh-local-rate-limit`, `retried-attempt`), dual verification across request & metric paths, and a four-tier multi-window burn-rate ladder (`1h/5m ≥ 14.4×`, `6h/30m ≥ 6×`, `1d/2h ≥ 3×`, `3d/6h ≥ 1×`).
2. **Decision 2 — Is the failing service the broken thing?**  
   Distinguish caller-sidecar circuit breakers (`503 UO`, `503 UH`, `504 UT`, `429 RL`) from genuine upstream failures (`5xx '-'` at both reporters), naming exact control-plane object, field, previous → current value, commit/change event, and ruled-out alternatives — or abstaining honestly (`NEEDS_REVIEW`) when identifiability fails.
3. **Decision 3 — Can this be fixed automatically, or does a human or second controller own it?**  
   Enforce code-level safety guards (human recency, emergency pattern, self-heal controller ownership, deny sync window, counterfactual twin risk, idempotency, blast radius, autonomy `L0–L3`, approval gate) outside any LLM prompt.

---

## 2. Worldwide Research Grounding & SOTA Failure Matrix

Recent peer-reviewed and systems research exposes **structural failure modes** in pure-LLM AIOps agents. **CAUSAL-SHIELD v2.0** is engineered directly to close each documented mistake with verifiable, deterministic-plus-semantic machinery:

| Reference Paper / Benchmark | Documented Failure Mode in SOTA Systems | CAUSAL-SHIELD v2.0 Architectural Innovation | Where Implemented |
|---|---|---|---|
| **OpenRCA** (2025) & **AIOpsLab** (Microsoft Research, `arXiv:2501.06706`, 2025) | **Symptom-as-Cause & Recency Bias:** frontier LLMs blame the loudest calling service or the newest timestamped commit rather than tracing upstream mechanisms, and fabricate guesses on incomplete telemetry. | **5-Layer Structural Causal Mechanism Graph & Adversarial Falsification Engine:** tests competing hypotheses (`FALSIFY-CALLER-CRASH`, `FALSIFY-CALLEE-DOWN`, `FALSIFY-CHANGE-*`, `FALSIFY-RAW-DASHBOARD`, `CHECK-OBSERVABILITY-COMPLETENESS`), records `recency_bias_defeated`, and enforces selective abstention (`INCONCLUSIVE`). | [`backend/domain/causal.py`](../backend/domain/causal.py) · `build_causal_graph()` |
| **Metastable Failures in Distributed Systems** (Bronson et al., HotOS '21) & **Metastable Failures in the Wild** (Huang et al., OSDI '22) & **SREGym** (2026) | **Blind Execution & Oscillation Loops:** agents re-revert already-removed causes during retry storms (R₀ > 1) or patch live clusters out-of-band without forecasting GitOps controller contention or peak-load cliffs. | **15-Min Pre-Execution Counterfactual Digital Twin + Counterfactual Guard:** config-driven heuristic simulation of `do(action)` vs `do(nothing)`, predicts Argo CD flaps (`controller_flap`), Flux reconcile regressions (`silent_regression`), metastable R₀ & minimum load-shed %, and **Little's Law (L = λ × W) Peak-Load Cliffs**; blocks unsafe paths via `CounterfactualRiskGuard`. | [`backend/domain/twin.py`](../backend/domain/twin.py) · `simulate_counterfactuals()`<br>[`backend/domain/safety.py`](../backend/domain/safety.py) · `CounterfactualRiskGuard` |
| **CaMeL: Defeating Prompt Injections by Design** (Debenedetti et al., Google DeepMind / ETH Zurich, `arXiv:2503.18813`, 2025) | **Unbounded Control/Data Mixing:** regex prompt filters miss novel indirect prompt-injection phrasings embedded in logs, commits, or span tags once untrusted text enters tool-argument synthesis. | **Capability-Taint Provenance Gate (6th Guardrail Layer):** partitions data channels into `TRUSTED_CONFIG`, `VERIFIED_STRUCTURED`, `TRUSTED_OPERATOR`, and `UNTRUSTED_TELEMETRY_TEXT`; blocks wildcard targets and rejects write parameters lacking structured change-history provenance in both English & বাংলা + NFKC/leetspeak normalization. | [`backend/domain/provenance.py`](../backend/domain/provenance.py) · `verify_proposal_provenance()`<br>[`backend/domain/guardrails.py`](../backend/domain/guardrails.py) |
| **Chimera** (Neuro-Symbolic-Causal Agents, 2025) | **Unverifiable Post-Incident Trails:** unconstrained LLM reasoning lacks an independently checkable link between raw observations, safety verdicts, human approval, and final closure. | **Cryptographic 9-Link SHA-256 Decision Proof Ledger:** chains canonical hashes across all 9 decision stages from observation intake to human closure with 1-byte tamper detection (`verify_decision_proof`). | [`backend/domain/proof.py`](../backend/domain/proof.py) · `/incidents/{id}/proof` |
| **Statistical Verification & Burn-Rate Alerting** (Wilson, JASA 1927; Google SRE Workbook, 2018) | **Premature Green Closure & Alert Fatigue:** calling a fix verified after 100 quiet requests hides ongoing tail risk; single 5m windows page on transient noise. | **One-Sided 95% Wilson Binomial Upper Bound + Multi-Window Burn Ladder:** keeps incidents `VERIFYING` as `insufficient_traffic` when sample size `n < ⌈z²(1 − α) / α⌉`, and requires sustained `long ∧ short` burn across 4 tiers. | [`backend/domain/verification.py`](../backend/domain/verification.py) · [`backend/domain/slo.py`](../backend/domain/slo.py) |

---

## 3. CAUSAL-SHIELD Multi-Plane Architecture

```mermaid
flowchart TB
  classDef p1 fill:#dbeafe,stroke:#1d4ed8,stroke-width:2px,color:#0f172a
  classDef p2 fill:#ede9fe,stroke:#6d28d9,stroke-width:2px,color:#0f172a
  classDef p3 fill:#ffedd5,stroke:#c2410c,stroke-width:2px,color:#0f172a
  classDef p4 fill:#fee2e2,stroke:#b91c1c,stroke-width:2px,color:#0f172a
  classDef p5 fill:#dcfce7,stroke:#15803d,stroke-width:2px,color:#0f172a

  subgraph P1["Plane 1 · Bounded Observability & Resilience"]
    OBS["Request + Metric Dual Path (R1)<br/>72h Counter Engine (R8)"]:::p1
    BH["Bulkhead & RetryBudget Registry<br/>(gemini · telemetry · remediation)"]:::p1
    FO["FailoverTelemetry + Circuit Breakers"]:::p1
    OBS --> BH --> FO
  end

  subgraph P2["Plane 2 · Structural Causal Falsification"]
    COR["PromQL / LogQL / TraceQL Joins (R9)<br/>trace_id · x-request-id · exemplars"]:::p2
    DAG["Causal Mechanism DAG (5 Layers)<br/>Adversarial Falsification Matrix"]:::p2
    COR --> DAG
  end

  subgraph P3["Plane 3 · Pre-Execution Counterfactual Digital Twin"]
    TWIN["15-Min Forecast: do(action) vs do(nothing)<br/>Argo/Flux Loop Detector · R0 Metastability"]:::p3
    LIT["Little's Law Peak-Load Cliff Predictor<br/>L = λ × W"]:::p3
    TWIN --> LIT
  end

  subgraph P4["Plane 4 · CaMeL Taint Isolation & Safety Chain"]
    GR["6 Guardrail Layers (Code Outside LLM)<br/>Input(NFKC/BN) · Output · Tool · Policy · Budget · Provenance"]:::p4
    SAF["Safety Chain (10 active + budget = 11 classes)<br/>human_recency ... counterfactual_twin ... approval"]:::p4
    GR --> SAF
  end

  subgraph P5["Plane 5 · Event-Sourced Outbox & Cryptographic Proof"]
    ES["Event Store + Transactional Outbox<br/>DomainEventBus Pub/Sub + OTLP /v1/logs"]:::p5
    SAGA["Idempotent Git PR Saga + Wilson 95% Verify<br/>9-Link SHA-256 Decision Proof Ledger"]:::p5
    ES --> SAGA
  end

  P1 --> P2 --> P3 --> P4 --> P5
```

---

## 4. C4 Architecture Diagrams

### C4 Level 1: System Context

```mermaid
C4Context
  title CHA-BAGAN OPS AI (CAUSAL-SHIELD v2.0) — System Context
  Person(responder, "On-call responder", "Replays/receives incidents, inspects Causal Twin, edits plans, triggers safe actions")
  Person(approver, "Approver / service owner", "Approves held actions, confirms/corrects attributions, closes incidents")
  Person(admin, "Platform admin", "SLO config across services, autonomy level L0-L3, kill switch, failover drills")
  System(cb, "CHA-BAGAN OPS AI", "Measures, falsifies causes, simulates counterfactuals, acts inside 6+11 code guards, proves closure")
  System_Ext(mesh, "Kolapata Pay service mesh", "Istio/Envoy sidecars, services, GitOps-managed config")
  System_Ext(tel, "Telemetry backends", "Prometheus, Loki, Tempo behind an OpenTelemetry Collector (or replayed fixtures)")
  System_Ext(git, "Git repository + GitOps controller", "infra/mesh config; Argo CD / Flux self-heal & sync windows")
  System_Ext(llm, "Gemini API", "Optional bounded tool-calling & log classifier; deterministic rules adapter when absent")
  Rel(responder, cb, "Uses", "HTTPS / iOS UI")
  Rel(approver, cb, "Approves / closes", "HTTPS / iOS UI")
  Rel(admin, cb, "Configures", "HTTPS / iOS UI")
  Rel(mesh, tel, "Emits OTLP traces, logs, metrics")
  Rel(cb, tel, "Bounded PromQL / LogQL / TraceQL", "Bulkhead + RetryBudget")
  Rel(cb, git, "Opens field-level revert PRs (saga)", "git")
  Rel(git, mesh, "Syncs config")
  Rel(cb, llm, "Bounded loop + <untrusted> delimiting", "HTTPS, x-goog-api-key")
```

### C4 Level 2: Containers (R17 / 14A / §19)

```mermaid
C4Container
  title CHA-BAGAN OPS AI — Containers (R17 / 14A)
  Person(user, "Operator", "viewer / responder / approver / admin")
  System_Boundary(b, "CHA-BAGAN OPS AI") {
    Container(ui, "Web UI", "React 18 + Vite", "Bilingual EN/বাংলা iOS-style UI: Incidents, Causal Twin & Proof, Animated AI Guide, Resilience Fabric, Settings")
    Container(lb, "Load balancer", "nginx", "Round-robin over api-1/api-2; passive health; SSE passthrough")
    Container(api1, "API instance 1", "FastAPI / uvicorn", "IncidentCommand driving port; /readyz, /metrics, /proof, /twin, /architecture/resilience")
    Container(api2, "API instance 2", "FastAPI / uvicorn", "Identical, stateless")
    Container(worker, "Worker", "Python", "Claims outbox items with lease; re-runs safety chain before dispatch; executes Saga; verifies via Wilson 95%")
    ContainerDb(db, "State store", "PostgreSQL 16 (SQLite single-host)", "Event store, incident projection, idempotency keys, transactional outbox, kv")
    Container(bus, "DomainEventBus + Telemetry", "In-process Pub/Sub + OTLP", "Delivers events to Metrics, OtlpLogBuffer (/v1/logs), Tracer (/v1/traces), and Notifier")
    Container(gitrepo, "GitOps workspace", "git (or isolated branch copy)", "Real commits under var/gitops-repo, or simulated per-branch dirs (prs/branches/) when no git binary exists")
    Container(otel, "OTel Collector", "otelcol-contrib", "otlp + prometheus receivers; memory_limiter, batch, resource, transform, tail_sampling")
  }
  System_Ext(backends, "Prometheus / Loki / Tempo", "One backend per signal")
  System_Ext(llm, "Gemini API", "Optional")
  Rel(user, ui, "Uses")
  Rel(ui, lb, "JSON + SSE")
  Rel(lb, api1, "HTTP")
  Rel(lb, api2, "HTTP")
  Rel(api1, db, "SQL (1 tx per command)")
  Rel(api2, db, "SQL")
  Rel(api1, bus, "Publishes committed events")
  Rel(worker, db, "Claim / complete outbox, append events")
  Rel(worker, gitrepo, "Saga: branch, commit, CI, open PR; compensate on failure")
  Rel(api1, backends, "Evidence queries (live adapter)")
  Rel(api1, otel, "Own spans & logs (OTLP/HTTP)")
  Rel(otel, backends, "Export")
  Rel(api1, llm, "Reasoning (Bulkhead, Breaker, RetryBudget)")
```

The local multi-instance equivalent of this topology is `scripts/start_stack.sh` (verified on Linux). When deployed to Vercel (`VERCEL=1`, `[tool.vercel]` in `pyproject.toml`), `backend/api/main.py` short-circuits static asset requests (`/` and `/assets/*` with `Cache-Control` headers) before container init, drains transactional outbox work inline via `_drain_outbox_if_serverless()`, isolates simulated branches in `prs/branches/` when `git` is absent, and connects to PostgreSQL via `DATABASE_URL` / `POSTGRES_URL*` (falling back to `/tmp/chabagan-var/chabagan.db` when unset).

---

## 5. Hexagonal Architecture (Ports & Adapters)

```mermaid
flowchart LR
  classDef drv fill:#dbeafe,stroke:#1d4ed8,stroke-width:2px,color:#0f172a
  classDef dom fill:#ede9fe,stroke:#6d28d9,stroke-width:2px,color:#0f172a
  classDef prt fill:#fef3c7,stroke:#b45309,stroke-width:2px,color:#0f172a
  classDef adp fill:#dcfce7,stroke:#15803d,stroke-width:2px,color:#0f172a
  classDef app fill:#f1f5f9,stroke:#334155,stroke-width:2px,color:#0f172a

  subgraph Driving["Driving Adapters (Inbound)"]
    API["FastAPI routes<br/>backend/api/main.py"]:::drv
    UI["React 18 iOS UI<br/>#/architecture · #/incidents"]:::drv --> API
    W["Worker<br/>backend/app/worker.py"]:::drv
    EB["DomainEventBus<br/>backend/app/events.py"]:::drv
  end
  subgraph Core["Domain core (backend/domain) - ZERO frameworks"]
    direction TB
    SLO["slo.py / slo72.py<br/>SLI, exclusions, ladder, budget"]:::dom
    ATT["attribution.py / evidence.py<br/>classify, rank, rule out, joins"]:::dom
    CAU["causal.py<br/>5-layer DAG + falsification matrix"]:::dom
    TWN["twin.py<br/>15m counterfactual + R0 + Little's Law"]:::dom
    PRV["provenance.py<br/>CaMeL taint lattice gate"]:::dom
    PRF["proof.py<br/>9-link SHA-256 ledger"]:::dom
    SAF["safety.py<br/>Safety Chain (11 classes / 10 active)"]:::dom
    GR["guardrails.py<br/>5+1 layers outside model"]:::dom
    AG["agent.py<br/>bounded loop"]:::dom
    LC["lifecycle.py<br/>State machine + Event Sourcing"]:::dom
    VER["verification.py<br/>cause vs symptom + Wilson 95%"]:::dom
    LRN["learning.py<br/>calibration, service-scoped corrections"]:::dom
    P(("ports.py")):::prt
  end
  subgraph Driven["Driven adapters (backend/adapters)"]
    RES["resilience.py<br/>Bulkhead + RetryBudget"]:::adp
    FT["fixture telemetry"]:::adp
    LT["live Prometheus/Loki/Tempo"]:::adp
    FO["failover composite + breakers"]:::adp
    RG["reasoning: gemini / rules / fault"]:::adp
    GP["remediation: local Git PR saga"]:::adp
    SC["remediation: simulated cluster"]:::adp
    ST["store: SQLite / PostgreSQL<br/>events + outbox + idempotency"]:::adp
    NT["notify: log"]:::adp
  end
  API --> APP["IncidentService<br/>backend/app/service.py"]:::app
  W --> APP
  APP --> EB
  APP --> Core
  P -.-> RES --> FO --> FT & LT
  P -.-> RG
  P -.-> GP & SC
  P -.-> ST
  P -.-> NT
```

Declared ports in [`backend/domain/ports.py`](../backend/domain/ports.py): `MetricsQuery`, `LogQuery`, `TraceQuery`, `ChangeEventSource`, `Remediation`, `Reasoning`, `Notification`, `AuditStore`, `Clock`, and `IncidentCommand`.

---

## 6. Eight-Stage Chain & Lifecycle State Machine

```mermaid
flowchart LR
  classDef sObs fill:#dbeafe,stroke:#1d4ed8,stroke-width:2px,color:#0f172a
  classDef sCau fill:#ede9fe,stroke:#6d28d9,stroke-width:2px,color:#0f172a
  classDef sTwn fill:#ffedd5,stroke:#c2410c,stroke-width:2px,color:#0f172a
  classDef sSaf fill:#fee2e2,stroke:#b91c1c,stroke-width:2px,color:#0f172a
  classDef sVer fill:#dcfce7,stroke:#15803d,stroke-width:2px,color:#0f172a

  M["1. Measure<br/>SLI, exclusions, ladder"]:::sObs --> C["2. Correlate<br/>PromQL/LogQL/TraceQL, joins"]:::sObs
  C --> A["3. Attribute & Falsify<br/>Mechanism, 5-layer DAG, rule out"]:::sCau
  A --> T["3b. Digital Twin<br/>15m Forecast, R0, Little's Law"]:::sTwn
  T --> D["4. Decide<br/>Recovery ladder + Safety Chain"]:::sSaf
  D --> X["5. Act<br/>Outbox → Worker → Git Saga"]:::sSaf
  X --> V["6. Verify<br/>Cause vs Symptom + Wilson 95%"]:::sVer
  V --> CL["7. Close<br/>Human only + SHA-256 Proof"]:::sVer
  CL --> L["8. Learn<br/>Calibration + Service-Scoped Rules"]:::sVer
```

```mermaid
stateDiagram-v2
  [*] --> DETECTED
  DETECTED --> ATTRIBUTING
  ATTRIBUTING --> ATTRIBUTED
  ATTRIBUTING --> NEEDS_REVIEW
  ATTRIBUTING --> ESCALATED
  ATTRIBUTED --> PLANNING
  ATTRIBUTED --> NEEDS_REVIEW
  NEEDS_REVIEW --> ATTRIBUTING
  PLANNING --> AWAITING_APPROVAL
  PLANNING --> EXECUTING
  AWAITING_APPROVAL --> EXECUTING
  AWAITING_APPROVAL --> PLANNING
  AWAITING_APPROVAL --> ESCALATED
  EXECUTING --> VERIFYING
  EXECUTING --> ESCALATED
  VERIFYING --> RESOLVED
  VERIFYING --> PLANNING
  VERIFYING --> ESCALATED
  RESOLVED --> ATTRIBUTING: reopen
```

---

## 7. Formal Mathematical Foundations & Safety Invariants

**1. Multi-Window Burn Rate (R1 / Google SRE):**

```math
\text{burn} = \frac{e_{\text{user}}}{1 - \text{objective}}, \qquad \text{Fire}(T_k) \iff \text{burn}_{\text{long},k} \ge F_k \;\land\; \text{burn}_{\text{short},k} \ge F_k
```

**2. Little's Law Peak-Load Capacity Cliff ([`twin.py`](../backend/domain/twin.py)):**

```math
L = \lambda \cdot W \implies \lambda_{\text{cliff}} = \frac{\text{maxLimit} \cdot N_{\text{pods}}}{W_{\text{sec}}}, \qquad \text{headroom} = \frac{\lambda_{\text{cliff}}}{\lambda_{\text{observed}}}
```

**3. Metastable Failure Stability Index ([`twin.py`](../backend/domain/twin.py)):**

```math
R_0 > 1 \;\land\; \text{causeRemoved} \implies \text{minLoadShedPct} = \left(1 - \frac{1}{R_0}\right) \times 100
```

**4. One-Sided 95% Wilson Binomial Upper Bound ([`verification.py`](../backend/domain/verification.py)):**

```math
u_{0.95}(k,n) = \frac{\hat{p} + \frac{z^2}{2n} + z\sqrt{\frac{\hat{p}(1-\hat{p})}{n} + \frac{z^2}{4n^2}}}{1 + \frac{z^2}{n}}, \qquad z = 1.6449, \qquad \text{Verified} \iff u_{0.95} < (1 - \text{objective})
```

**5. Cryptographic Decision Proof Recurrence ([`proof.py`](../backend/domain/proof.py)):**

```math
h_{-1} = 0^{64}, \qquad h_i = \text{SHA256}\!\left(h_{i-1} \parallel \text{stage}_i \parallel \text{SHA256}\left(\text{canon}(\text{payload}_i)\right)\right), \qquad i = 0, \dots, 8
```

---

## 8. Six-Layer Code-Enforced Guardrails & Eleven-Guard Safety Chain

Guardrails live strictly in Python code outside any model ([`guardrails.py`](../backend/domain/guardrails.py), [`provenance.py`](../backend/domain/provenance.py), [`safety.py`](../backend/domain/safety.py)):

| Guardrail Layer | Enforced Invariant |
|---|---|
| **1. Input** | Telemetry wrapped in `<untrusted>`; `_scan_views` normalizes NFKC, zero-width chars, full-width homoglyphs, spaced letters, and leetspeak against English & Bangla injection patterns (`INJECTION_PATTERNS`). |
| **2. Output** | Strict JSON schema validation; every cited evidence ID must exist in `EvidenceSet.ids()`; numeric confidence keys rejected and free-text probabilities stripped (`strip_probability_claims`). |
| **3. Tool** | Allowlist (`TOOL_SCHEMAS`), strict argument types/bounds, `dry_run` + `idempotency_key` mandatory on write tools. |
| **4. Policy** | Kill switch forces `L0`; model cannot self-escalate autonomy or request approval bypass; Git PRs locked to `L1`. |
| **5. Budget** | Enforces `max_agent_steps`, `max_tool_calls`, `max_tokens`, `max_wall_clock_seconds`, `max_identical_plans`, `max_consecutive_rejections`. |
| **6. Provenance (CaMeL)** | Rejects wildcard/mass targets and blocks any write parameter traceable only to `UNTRUSTED_TELEMETRY_TEXT` rather than `VERIFIED_STRUCTURED` change history. |

**Safety Chain of Responsibility (`config/safety.yaml`, 10 active in chain + `budget` guard class = 11 total):**  
Active chain: `human_recency` → `emergency` → `target_value` → `self_heal` → `sync_window` → **`counterfactual_twin`** → `idempotency` → `blast_radius` → `autonomy` → `approval` (with `budget` evaluated in `BudgetGuard` / `run_chain`).

---

## 9. Section 19 Mandatory Design Patterns Verification Matrix

| Pattern | Required For | Where Implemented | Status |
|---|---|---|---|
| **Pipes and Filters** | Eight-stage chain | `app/service.py::_pipeline`, `stage_completed` events | **Verified** |
| **Strategy + Specification** | Exclusions, budgeting, ladder, autonomy | `domain/slo.py`, `domain/slo72.py`, `config/*.yaml` | **Verified** |
| **Chain of Responsibility** | Safety gate (10 active + `budget` = 11 classes) | `domain/safety.py::run_chain` | **Verified** |
| **State** | Section 9 lifecycle | `domain/lifecycle.py` | **Verified** |
| **Command + Saga** | Idempotent actions & Git PR revert | `adapters/remediation/gitpr.py` (real `git` + isolated simulated fallback) | **Verified** |
| **Transactional Outbox** | Action dispatch & lease claim | `adapters/store/sql.py::append(..., outbox=...)` | **Verified** |
| **Event Sourcing + CQRS** | Append-only events, projections, SHA-256 ledger | `events` table, `Incident.rebuild`, `domain/proof.py` | **Verified** |
| **Anti-Corruption Layer** | Telemetry & model output | `adapters/fixture/loader.py`, `evidence.py`, `guardrails.py` | **Verified** |
| **Circuit Breaker** | Outbound LLM & telemetry paths | `gemini.py::CircuitBreaker`, `telemetry/live.py::_Breaker` | **Verified** |
| **Bulkhead** | Isolated concurrency compartments per adapter | `adapters/resilience.py::Bulkhead` (`gemini`, `telemetry`, `remediation`) | **Verified** |
| **Retry Budget** | Bounded sliding-window retry ratio | `adapters/resilience.py::RetryBudget` + `/architecture/resilience` | **Verified** |
| **Observer / Domain Events** | Formal pub/sub decoupling commits from side-effects | `app/events.py::DomainEventBus` -> Metrics, `OtlpLogBuffer`, Notifier | **Verified** |

---

## 10. Observability, Multi-Instance Serving & Honest Scope (§14D)

- **Metrics (`/metrics`), Traces (`/observability/spans`), Logs (`/observability/logs`):** Emits Prometheus counters/histograms (with live `p50`/`p95`/`p99` ms via `Metrics.percentiles()`), OTLP/HTTP `/v1/traces` spans, and OTLP/HTTP `/v1/logs` structured records.
- **Multi-Service SLO Directory (`/slo`):** `config/slo.yaml` declares edge-path services (`payments-api`, `ledger-service`, `kyc-service`, `fx-rates-service`) and internal-only services (`settlement-service`, `notification-service`), with `payments-api` as the primary edge-path indicator.
- **Honest Evidence Disclosure (§14D):**
  - Counterfactual Digital Twin forecasts, simulated GitOps controller flaps/sync windows, and post-action verification curves are explicitly labeled **`Simulated`** in the API and UI.
  - Telemetry uses bundled scenarios unless `CHABAGAN_TELEMETRY_PRIMARY=live` points to live Prometheus/Loki/Tempo stacks; Docker build and external GitHub push CI were not executed in the local sandbox.
