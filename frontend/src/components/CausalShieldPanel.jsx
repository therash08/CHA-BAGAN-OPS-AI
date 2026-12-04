import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Card, Label, Pill, Stat, tr, useLang } from "./ui.jsx";

const LAYER_X = {
  change: 24,
  control_plane: 204,
  mechanism: 388,
  telemetry_signature: 568,
  edge_sli: 748,
};

const NODE_CLASS = {
  verified_cause: "cause",
  verified: "cause",
  burning: "cause",
  falsified: "ok",
  latent_risk: "sym",
  leading: "hl",
  candidate: "hl",
  co_candidate: "hl",
  healthy: "ok",
};

const VERDICT_TONE = {
  VERIFIED: "green",
  FALSIFIED: "blue",
  INCONCLUSIVE: "purple",
};

const OUTCOME_TONE = {
  recovers: "green",
  sync_delayed: "teal",
  partial_mitigation: "blue",
  metastable_persists: "orange",
  controller_flap: "red",
  silent_regression: "red",
  invalid_target: "red",
  sustained_burn: "red",
  healthy_baseline: "green",
};

const ACTION_COLORS = ["var(--green)", "var(--blue)", "var(--orange)", "var(--purple)"];

function CausalDAG({ graph }) {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const byLayer = { change: [], control_plane: [], mechanism: [], telemetry_signature: [], edge_sli: [] };
  for (const n of nodes) {
    (byLayer[n.layer] ||= []).push(n);
  }
  const pos = {};
  const maxNodes = Math.max(1, ...Object.values(byLayer).map((a) => a.length));
  const svgH = Math.max(270, maxNodes * 54 + 44);
  const midY = svgH / 2;
  for (const [layer, arr] of Object.entries(byLayer)) {
    const x = LAYER_X[layer] ?? 24;
    const stepY = arr.length <= 1 ? 0 : Math.min(54, Math.floor((svgH - 64) / Math.max(1, arr.length)));
    const startY = Math.max(36, midY - ((arr.length - 1) * stepY) / 2);
    arr.forEach((n, idx) => {
      pos[n.id] = { x, y: Math.round(startY + idx * stepY) };
    });
  }

  return (
    <div className="guide-canvas-wrap">
      <svg className="guide-svg" viewBox={`0 0 920 ${svgH}`} role="img" aria-label="Structural causal DAG">
        <defs>
          <marker id="dag-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="currentColor" opacity="0.55" />
          </marker>
        </defs>
        {[
          { x: 96, t: "Changes" },
          { x: 276, t: "Control Plane" },
          { x: 460, t: "Mechanism" },
          { x: 640, t: "Signals" },
          { x: 820, t: "Edge SLI" },
        ].map((h) => (
          <g key={h.t}>
            <rect x={h.x - 54} y={4} width="108" height="20" rx="10" fill="var(--fill)" />
            <text x={h.x} y={18} textAnchor="middle" className="gn-s" style={{ fontWeight: 600 }}>{h.t}</text>
          </g>
        ))}
        {edges.map((e, i) => {
          const a = pos[e.from];
          const b = pos[e.to];
          if (!a || !b) return null;
          const x1 = a.x + 144;
          const y1 = a.y + 20;
          const x2 = b.x - 3;
          const y2 = b.y + 20;
          const cx = Math.round((x1 + x2) / 2);
          const cls =
            e.kind === "causal_verified"
              ? "guide-edge hot"
              : e.kind === "falsified_path"
                ? "guide-edge falsified-dash"
                : e.kind === "leading_indicator" || e.kind === "latent_path"
                  ? "guide-edge active"
                  : "guide-edge";
          return <path key={i} d={`M${x1} ${y1} C${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`} className={cls} markerEnd="url(#dag-arrow)" />;
        })}
        {nodes.map((n) => {
          const p = pos[n.id];
          if (!p) return null;
          const cls = NODE_CLASS[n.status] || "";
          const label = String(n.label || n.id).slice(0, 21);
          const sub = String(n.status || "").replaceAll("_", " ").slice(0, 22);
          return (
            <g key={n.id} className={`guide-node ${cls}`}>
              <rect x={p.x} y={p.y} width="144" height="40" rx="10" />
              <text x={p.x + 72} y={p.y + 17} textAnchor="middle" className="gn-t" style={{ fontSize: 11.5 }}>{label}</text>
              <text x={p.x + 72} y={p.y + 31} textAnchor="middle" className="gn-s" style={{ fontSize: 10 }}>{sub}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function TwinChart({ twin, focusId }) {
  const base = twin?.baseline?.trajectory || [];
  const actions = twin?.actions || [];
  const allPts = [...base.map((p) => p.error_rate), ...actions.flatMap((a) => (a.trajectory || []).map((p) => p.error_rate))];
  const maxY = Math.max(0.02, ...allPts, 0.16);
  const W = 760;
  const H = 220;
  const padL = 48;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const xFor = (t) => padL + (t / 15) * plotW;
  const yFor = (r) => padT + plotH - Math.min(1, Math.max(0, r / maxY)) * plotH;
  const pathOf = (pts) => (pts || []).map((p, idx) => `${idx === 0 ? "M" : "L"}${xFor(p.t_min).toFixed(1)} ${yFor(p.error_rate).toFixed(1)}`).join(" ");

  return (
    <div className="guide-canvas-wrap">
      <svg className="twin-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="15-minute counterfactual forecast">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + plotH * (1 - f);
          const val = maxY * f;
          return (
            <g key={f}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} className="twin-grid" />
              <text x={padL - 6} y={y + 4} textAnchor="end" className="gn-s" style={{ fontSize: 10 }}>{(val * 100).toFixed(1)}%</text>
            </g>
          );
        })}
        {[0, 3, 6, 9, 12, 15].map((t) => (
          <text key={t} x={xFor(t)} y={H - 10} textAnchor="middle" className="gn-s" style={{ fontSize: 10 }}>{t}m</text>
        ))}
        {base.length > 0 && (
          <path d={pathOf(base)} className="twin-line base" />
        )}
        {actions.map((a, idx) => {
          const dim = focusId && focusId !== a.action_id;
          return (
            <path
              key={a.action_id || idx}
              d={pathOf(a.trajectory)}
              className="twin-line"
              style={{
                stroke: ACTION_COLORS[idx % ACTION_COLORS.length],
                opacity: dim ? 0.25 : 1,
                strokeWidth: focusId === a.action_id ? 3.4 : 2.5,
              }}
            />
          );
        })}
      </svg>
    </div>
  );
}

export default function CausalShieldPanel({ incident, toast }) {
  const [lang] = useLang();
  const [proof, setProof] = useState(null);
  const [proofErr, setProofErr] = useState(false);
  const [focusId, setFocusId] = useState(null);
  const att = incident.attribution || {};
  const cg = att.causal_graph || {};
  const twin = att.counterfactual_twin || {};
  const prov = att.provenance || {};
  const meta = twin.metastability || {};
  const cliffs = twin.peak_cliffs || [];
  const actions = twin.actions || [];
  const summary = cg.summary || {};

  const loadProof = () => {
    setProofErr(false);
    return api(`/incidents/${incident.id}/proof`)
      .then((r) => setProof(r))
      .catch(() =>
        api(`/incidents/${incident.id}/proof`)
          .then((r) => setProof(r))
          .catch(() => setProofErr(true))
      );
  };

  useEffect(() => {
    let alive = true;
    setProofErr(false);
    api(`/incidents/${incident.id}/proof`)
      .then((r) => alive && setProof(r))
      .catch(() =>
        api(`/incidents/${incident.id}/proof`)
          .then((r) => alive && setProof(r))
          .catch(() => alive && setProofErr(true))
      );
    return () => { alive = false; };
  }, [incident.id, incident.version]);

  const copyProof = async () => {
    if (!proof) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(proof, null, 2));
      toast?.({ tone: "green", title: "Copied", body: "SHA-256 decision proof copied" });
    } catch {
      toast?.({ tone: "orange", title: "Clipboard blocked", body: "Use Download Proof .json" });
    }
  };

  const downloadProof = () => {
    if (!proof) return;
    const blob = new Blob([JSON.stringify(proof, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${incident.id}-decision-proof.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="stack">
      <Card
        title={tr(lang, "causalTitle")}
        subtitle={lang === "bn" ? "৫-স্তর কজাল DAG ও প্রতিপক্ষীয় হাইপোথিসিস যাচাই" : "5-layer structural causal DAG and adversarial falsification against observed telemetry"}
        action={
          <div className="row wrap gap-s">
            {summary.recency_bias_defeated && <Pill tone="blue">Recency bias defeated</Pill>}
            <Pill tone={summary.cause_verified ? "green" : "purple"}>
              {summary.falsified_hypotheses || 0} falsified · {summary.verified_paths || 0} verified
            </Pill>
          </div>
        }
      >
        {(cg.nodes || []).length > 0 && <CausalDAG graph={cg} />}
        <div className="stack" style={{ gap: 10 }}>
          {(cg.falsification_tests || []).map((t) => (
            <div key={t.id} className="falsify-row">
              <div className="row between wrap gap-s">
                <strong>{t.hypothesis}</strong>
                <Pill tone={VERDICT_TONE[t.verdict] || "gray"}>{t.verdict}</Pill>
              </div>
              <div className="small muted" style={{ marginTop: 4 }}><strong>If true:</strong> {t.counterfactual_prediction}</div>
              <div className="small" style={{ marginTop: 2 }}><strong>Observed:</strong> {t.observed}</div>
              <div className="small muted mono" style={{ marginTop: 2 }}>Discriminator: {t.discriminator}</div>
            </div>
          ))}
          {!(cg.falsification_tests || []).length && (
            <p className="muted">No competing hypotheses recorded for this incident.</p>
          )}
        </div>
      </Card>

      <Card
        title={tr(lang, "twinTitle")}
        subtitle={`${twin.horizon_minutes || 15}-minute pre-execution outcome forecast, metastability R₀ & Little's Law bounds`}
        action={<Label kind="Simulated" />}
      >
        <div className="stats">
          <Stat
            label="Metastability R₀"
            value={meta.r0 != null ? `${meta.r0}` : "—"}
            tone={meta.state === "metastable_storm" ? "red" : meta.state === "at_risk" ? "orange" : "green"}
            hint={meta.state?.replaceAll("_", " ")}
          />
          <Stat label="Min Load Shed" value={meta.min_load_shed_pct ? `${meta.min_load_shed_pct}%` : "0%"} />
          <Stat label="Load / Latency" value={`${twin.parameters?.rps ?? "—"} rps · ${twin.parameters?.latency_ms ?? "—"} ms`} />
          <Stat label="Baseline 15m Burn" value={twin.baseline ? `${twin.baseline.budget_consumed_15m_pct}%` : "—"} hint="of 30d budget if ignored" />
        </div>
        {meta.statement && <p className="small" style={{ marginBottom: 10 }}>{meta.statement}</p>}
        {(twin.assumptions_used || []).length > 0 && (
          <p className="small muted" style={{ marginBottom: 10 }}>
            <strong>Heuristic assumptions:</strong> {twin.assumptions_used.join(" · ")}
          </p>
        )}
        <TwinChart twin={twin} focusId={focusId} />
        <div className="row wrap gap-s" style={{ marginBottom: 12 }}>
          <Pill tone="red">Do Nothing (dashed)</Pill>
          {actions.map((a, idx) => (
            <button
              key={a.action_id || idx}
              type="button"
              className={`btn sm ${focusId === a.action_id ? "primary" : ""}`}
              onClick={() => setFocusId((f) => (f === a.action_id ? null : a.action_id))}
            >
              <span className="dot" style={{ background: ACTION_COLORS[idx % ACTION_COLORS.length], width: 8, height: 8, borderRadius: 9, display: "inline-block" }} />
              {a.type} ({a.predicted_outcome.replaceAll("_", " ")})
              {a.budget_saved_15m_pct > 0 ? ` · saves ${a.budget_saved_15m_pct}%` : ""}
              {twin.recommended_action_id === a.action_id ? " ★" : ""}
            </button>
          ))}
        </div>
        {actions.length > 0 && (
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>Action</th><th>Mode</th><th>Predicted Outcome</th><th className="num">15m Burn</th><th className="num">Budget Saved</th></tr></thead>
              <tbody>
                {actions.map((a) => (
                  <tr
                    key={a.action_id}
                    className={`${a.oscillation_detected || a.silent_regression_at_min ? "hot" : ""} ${focusId === a.action_id ? "arch-row-focus" : ""}`}
                    onMouseEnter={() => setFocusId(a.action_id)}
                    onMouseLeave={() => setFocusId(null)}
                  >
                    <td className="mono">{a.type}</td>
                    <td className="small">{a.mode}</td>
                    <td><Pill tone={OUTCOME_TONE[a.predicted_outcome] || "gray"}>{a.predicted_outcome.replaceAll("_", " ")}</Pill></td>
                    <td className="num mono">{a.budget_consumed_15m_pct}%</td>
                    <td className="num mono">{a.budget_saved_15m_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {cliffs.length > 0 && (
          <div className="note warn" style={{ marginTop: 12 }}>
            <strong>Little&apos;s Law Capacity Cliff Predictor (L = λ × W)</strong>
            {cliffs.map((c) => (
              <div key={c.change_id + c.field} className="small">
                <span className="mono">{c.change_id}</span>: {c.statement}{" "}
                {c.breaches_at_observed_peak && (
                  <Pill tone="red">Breaches observed peak ({c.observed_peak_rps} rps)</Pill>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid-2 tight">
        <Card
          title={tr(lang, "provenanceTitle")}
          subtitle={prov.reference || "Control/Data isolation across 6 guardrail layers"}
          action={
            <div className="row wrap gap-s">
              <Pill tone={prov.taint_isolated ? "green" : "red"}>{prov.taint_isolated ? "Taint isolated ✓" : "Taint violation"}</Pill>
              {(prov.tainted_inputs_quarantined || 0) > 0 && (
                <Pill tone="red">{prov.tainted_inputs_quarantined} injection(s) quarantined</Pill>
              )}
            </div>
          }
        >
          <div className="table-scroll">
            <table className="data">
              <thead><tr><th>Channel</th><th>Trust Tier</th><th className="num">Count</th><th>Control Flow?</th></tr></thead>
              <tbody>
                {(prov.channels || []).map((ch) => (
                  <tr key={ch.channel}>
                    <td>{ch.channel}</td>
                    <td className="mono small">{ch.tier}</td>
                    <td className="num mono">{ch.count}</td>
                    <td>{ch.can_drive_control_flow ? <Pill tone="green">Allowed</Pill> : <Pill tone="orange">Data only</Pill>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card
          title={tr(lang, "proofTitle")}
          subtitle="Tamper-evident 9-stage SHA-256 chain from observation to Wilson 95% closure"
          action={
            <Pill tone={proof?.verification?.valid || incident.decision_proof?.verification?.valid ? "green" : proofErr ? "orange" : "gray"}>
              {proof?.verification?.valid || incident.decision_proof?.verification?.valid ? "Chain valid ✓" : proofErr ? "Summary only" : "Verifying…"}
            </Pill>
          }
        >
          {proof && (
            <>
              <div className="proof-hash">
                <span className="small muted">SHA-256 Head</span>
                <code className="mono small">{proof.chain_head}</code>
              </div>
              {proof.event_chain && (
                <p className={`small ${proof.event_chain.valid ? "tone-text-green" : "tone-text-red"}`} style={{ margin: "6px 0" }}>
                  DB event chain: {proof.event_chain.checked_events || 0} persisted events{" "}
                  {proof.event_chain.valid ? "verified ✓" : `tamper detected at seq ${proof.event_chain.tampered_seq ?? "?"}`}
                </p>
              )}
              <ol className="proof-chain">
                {(proof.links || []).map((l) => (
                  <li key={l.stage} className={l.populated ? "on" : ""}>
                    <span className="mono small">{l.index + 1}. {l.stage}</span>
                    <span className="mono small muted">{l.link_hash.slice(0, 14)}…</span>
                  </li>
                ))}
              </ol>
              <div className="action-bar">
                <button type="button" className="btn sm" onClick={copyProof}>Copy Proof JSON</button>
                <button type="button" className="btn sm" onClick={downloadProof}>Download Proof .json</button>
              </div>
            </>
          )}
          {!proof && proofErr && incident.decision_proof?.chain_head && (
            <>
              <div className="proof-hash">
                <span className="small muted">SHA-256 Head (cached summary)</span>
                <code className="mono small">{incident.decision_proof.chain_head}</code>
              </div>
              <div className="action-bar">
                <button type="button" className="btn sm primary" onClick={loadProof}>Reload Full Proof</button>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
