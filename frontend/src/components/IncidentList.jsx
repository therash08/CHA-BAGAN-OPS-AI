import { useEffect, useMemo, useState } from "react";
import { api, getIdentity, setIdentity } from "../api.js";
import { Empty, Segmented, SeverityBadge, Sheet, StatusBadge, ago, fmtBurn, fmtPct, tr, useLang } from "./ui.jsx";

const OPEN = new Set(["DETECTED", "ATTRIBUTING", "ATTRIBUTED", "PLANNING", "AWAITING_APPROVAL", "EXECUTING", "VERIFYING"]);
const SEV_ORDER = { "SEV-1": 0, "SEV-2": 1, "SEV-3": 2, UNATTRIBUTED: 3 };

export function ReplaySheet({ open, onClose, onCreated, toast }) {
  const [mode, setMode] = useState("fixtures");
  const [fixtures, setFixtures] = useState(null);
  const [pick, setPick] = useState("");
  const [rawJson, setRawJson] = useState("");
  const [label, setLabel] = useState("custom-upload");
  const [reasoning, setReasoning] = useState("rules");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!open) return;
    api("/fixtures").then((r) => {
      setFixtures(r.fixtures);
      // the demo's starting point; a judge can still pick any other scenario
      setPick((p) => p || (r.fixtures.find((f) => f.fixture === "corrected/scenario-A.compact.json") || {}).fixture || "");
    }).catch((e) => { setFixtures([]); toast({ tone: "red", title: e.code, body: e.message }); });
  }, [open, toast]);
  const groups = useMemo(() => {
    const g = {};
    for (const f of fixtures || []) {
      if (q && !`${f.fixture} ${f.title}`.toLowerCase().includes(q.toLowerCase())) continue;
      (g[f.group] ||= []).push(f);
    }
    const GROUP_ORDER = ["Part I corrected", "Part II advanced", "Part II variants", "Part I (as written)"];
    return Object.entries(g).sort(([a], [b]) => {
      const ia = GROUP_ORDER.indexOf(a);
      const ib = GROUP_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [fixtures, q]);

  const onFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setLabel(f.name.replace(/\.json$/i, ""));
    setRawJson(await f.text());
  };

  const go = async () => {
    setBusy(true);
    try {
      let r;
      if (mode === "upload") {
        let doc;
        try { doc = JSON.parse(rawJson); } catch {
          toast({ tone: "red", title: "Invalid JSON", body: "Observation document must be valid JSON" });
          setBusy(false);
          return;
        }
        r = await api("/incidents/upload", { method: "POST", timeoutMs: 60000, body: { document: doc, label: label.trim() || "upload", reasoning } });
      } else {
        r = await api("/incidents/replay", { method: "POST", timeoutMs: 60000, body: { fixture: pick, reasoning } });
      }
      onCreated(r.id);
      onClose();
    } catch (e) {
      toast({ tone: "red", title: `${e.status} ${e.code}`, body: `${e.message}${e.detail ? ` — ${e.detail}` : ""}` });
    } finally { setBusy(false); }
  };

  const ready = mode === "upload" ? !!rawJson.trim() : !!pick;

  return (
    <Sheet open={open} onClose={onClose} title="Replay or upload observation"
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!ready || busy} onClick={go}>{busy ? "Starting…" : "Start investigation"}</button>
      </>}>
      <Segmented label="Source mode" value={mode} onChange={setMode} options={[
        { id: "fixtures", label: "Bundled fixtures" },
        { id: "upload", label: "Upload JSON" },
      ]} />
      {mode === "fixtures" ? (
        <>
          <label className="field"><span>Search</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="scenario, title…" /></label>
          <div className="fixture-list" role="radiogroup" aria-label="Observation documents" aria-busy={fixtures === null}>
            {fixtures === null && <p className="muted small" role="status">Loading the bundled scenarios…</p>}
            {groups.map(([g, list]) => (
              <div key={g}>
                <div className="group-h">{g}</div>
                {list.map((f) => (
                  <label key={f.fixture} className={`choice ${pick === f.fixture ? "on" : ""}`}>
                    <input type="radio" name="fixture" value={f.fixture} checked={pick === f.fixture} onChange={() => setPick(f.fixture)} />
                    <span><strong>{f.title || f.fixture}</strong><br /><span className="mono small muted">{f.fixture} · {f.size_kb} KB</span></span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <label className="field"><span>Label</span><input value={label} onChange={(e) => setLabel(e.target.value)} /></label>
          <label className="field"><span>Choose JSON file</span><input type="file" accept=".json,application/json" onChange={onFile} /></label>
          <label className="field"><span>Observation document JSON</span>
            <textarea rows={6} className="mono small" value={rawJson} onChange={(e) => setRawJson(e.target.value)} placeholder='{"scenario":"custom","window":{"start":...},...}' />
          </label>
        </>
      )}
      <label className="field"><span>Reasoning adapter</span>
        <select value={reasoning} onChange={(e) => setReasoning(e.target.value)}>
          <option value="rules">Rules (deterministic, no model)</option>
          <option value="auto">Auto (Gemini if a key is configured, else rules)</option>
          <option value="gemini">Gemini (needs GEMINI_API_KEY on the server)</option>
          <option value="fault">Scenario R — Fault replay (llm-faults.json guardrail drill)</option>
        </select>
      </label>
    </Sheet>
  );
}

export default function IncidentList({ onOpen, onOpenGuide, onOpenArch, health, toast, reloadKey }) {
  const [rows, setRows] = useState(null);
  const [dash, setDash] = useState(null);
  const [view, setView] = useState("open");
  const [replay, setReplay] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [lang] = useLang();

  useEffect(() => {
    let alive = true;
    const load = () => {
      api("/incidents").then((r) => alive && setRows(r.incidents)).catch((e) => alive && setRows((x) => x || []) && toast({ tone: "red", title: e.code, body: e.message }));
      api("/dashboard").then((d) => alive && setDash(d)).catch(() => {});
    };
    load();
    const t = setInterval(load, 10000);
    return () => { alive = false; clearInterval(t); };
  }, [reloadKey, toast]);

  const runDemoA = async () => {
    setDemoBusy(true);
    try {
      const who = getIdentity();
      if (who.role === "viewer") {
        setIdentity({ ...who, role: "responder" });
        toast({ tone: "blue", title: "Demo role → responder", body: "Switched from viewer so you can run Scenario A" });
      }
      const res = await api("/incidents/replay", {
        method: "POST",
        timeoutMs: 60000,
        body: { fixture: "corrected/scenario-A.compact.json", reasoning: "rules" },
      });
      toast({ tone: "green", title: `Created ${res.id}`, body: res.title });
      onOpen(res.id);
    } catch (e) {
      toast({ tone: "red", title: e.code || "Error", body: e.message });
    } finally { setDemoBusy(false); }
  };

  const list = useMemo(() => {
    const xs = (rows || []).filter((r) => view === "all" || (view === "open" ? OPEN.has(r.status) : view === "attention" ? ["AWAITING_APPROVAL", "NEEDS_REVIEW", "ESCALATED"].includes(r.status) : r.status === "RESOLVED"));
    return xs.sort((a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9) || (b.updated_at || "").localeCompare(a.updated_at || ""));
  }, [rows, view]);

  const counts = useMemo(() => {
    const r = rows || [];
    return { open: r.filter((x) => OPEN.has(x.status)).length, attention: r.filter((x) => ["AWAITING_APPROVAL", "NEEDS_REVIEW", "ESCALATED"].includes(x.status)).length,
      resolved: r.filter((x) => x.status === "RESOLVED").length, all: r.length };
  }, [rows]);

  return (
    <div className="pad">
      <header className="page-h">
        <div>
          <h1>{tr(lang, "incidentsTitle")}</h1>
          <p className="muted">{tr(lang, "incidentsSub")}</p>
        </div>
        <div className="row gap-s wrap">
          {onOpenArch && <button className="btn" onClick={onOpenArch}>{tr(lang, "navArch")}</button>}
          {onOpenGuide && <button className="btn" onClick={onOpenGuide}>{tr(lang, "openGuideBtn")}</button>}
          <button className="btn primary" onClick={() => setReplay(true)}>{tr(lang, "newInvestigation")}</button>
        </div>
      </header>
      <div className="kpi-strip">
        <div className="kpi-tile">
          <div className="stat-l">{tr(lang, "kpiStatus")}</div>
          <div className={`stat-v ${health?.ready ? "tone-text-green" : "tone-text-red"}`}>
            {health?.ready ? (health.mode === "read_only" ? tr(lang, "readyRo") : tr(lang, "readyOk")) : tr(lang, "readyBad")}
          </div>
          <div className="stat-h">{health?.dependencies?.state_store?.kind || "sqlite"} · {health?.instance || "api-1"}</div>
        </div>
        <div className="kpi-tile">
          <div className="stat-l">{tr(lang, "kpiBudget")}</div>
          <div className="stat-v">{dash?.platform?.budget?.remaining != null ? fmtPct(dash.platform.budget.remaining, 1) : "—"}</div>
          <div className="stat-h">payments-api SLO (99.9%)</div>
        </div>
        <div className="kpi-tile">
          <div className="stat-l">{tr(lang, "kpiAI")}</div>
          <div className={`stat-v ${health?.dependencies?.reasoning?.gemini_key_present ? "tone-text-green" : ""}`}>
            {health?.dependencies?.reasoning?.gemini_key_present ? "Gemini Flash" : "Rules"}
          </div>
          <div className="stat-h">breaker {health?.dependencies?.reasoning?.breaker || "closed"} · 6-layer CaMeL guard · 10 active safety guards</div>
        </div>
        <div className="kpi-tile">
          <div className="stat-l">{tr(lang, "kpiIncidents")}</div>
          <div className={`stat-v ${counts.attention > 0 ? "tone-text-orange" : ""}`}>{counts.open}</div>
          <div className="stat-h">{counts.attention} {tr(lang, "filterNeedsYou").toLowerCase()} · {counts.resolved} {tr(lang, "filterResolved").toLowerCase()}</div>
        </div>
      </div>
      <Segmented label="Incident filter" value={view} onChange={setView} options={[
        { id: "attention", label: tr(lang, "filterNeedsYou"), count: counts.attention },
        { id: "open", label: tr(lang, "filterOpen"), count: counts.open },
        { id: "resolved", label: tr(lang, "filterResolved"), count: counts.resolved },
        { id: "all", label: tr(lang, "filterAll"), count: counts.all },
      ]} />
      {rows === null && <p className="muted">Loading…</p>}
      {rows && !list.length && (
        rows.length > 0 ? (
          <Empty title={tr(lang, "emptyFilterTitle")} body={tr(lang, "emptyFilterBody")} />
        ) : (
          <div className="hero-empty">
            <div className="hero-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" /></svg>
            </div>
            <h2>{tr(lang, "emptyTitle")}</h2>
            <p className="lead">{tr(lang, "emptyBody")}</p>
            <div className="hero-actions">
              <button type="button" className="btn primary" disabled={demoBusy} onClick={runDemoA}>
                {demoBusy ? "…" : tr(lang, "runDemoA")}
              </button>
              <button type="button" className="btn" onClick={() => setReplay(true)}>{tr(lang, "customReplay")}</button>
              {onOpenArch && <button type="button" className="btn" onClick={onOpenArch}>{tr(lang, "openArchStudio")}</button>}
              {onOpenGuide && <button type="button" className="btn" onClick={onOpenGuide}>{tr(lang, "openGuideBtn")}</button>}
            </div>
            <div className="quick-steps">
              <div className="quick-step"><strong>{tr(lang, "quickStep1Title")}</strong><span>{tr(lang, "quickStep1Body")}</span></div>
              <div className="quick-step"><strong>{tr(lang, "quickStep2Title")}</strong><span>{tr(lang, "quickStep2Body")}</span></div>
              <div className="quick-step"><strong>{tr(lang, "quickStep3Title")}</strong><span>{tr(lang, "quickStep3Body")}</span></div>
            </div>
          </div>
        )
      )}
      <ul className="inc-list">
        {list.map((r) => {
          const ind = { burn: r.burn };
          const cause = r.cause_detail;
          return (
            <li key={r.id}>
              <button className="inc-row" onClick={() => onOpen(r.id)} aria-label={`${r.id} ${r.title}, ${r.severity}, ${r.status}`}>
                <div className={`sev-bar tone-${{ "SEV-1": "red", "SEV-2": "orange", "SEV-3": "yellow" }[r.severity] || "gray"}`} aria-hidden="true" />
                <div className="inc-main">
                  <div className="row wrap gap-s">
                    <SeverityBadge value={r.severity} />
                    <StatusBadge value={r.status} />
                    <span className="mono small muted">{r.id}</span>
                  </div>
                  <div className="inc-title">{r.title}</div>
                  <div className="small muted inc-sub">
                    {cause ? <>Cause <span className="mono">{cause.target}</span>{cause.field ? <> · <span className="mono">{cause.field.split(".").pop()}</span> {cause.previous_value} → {cause.current_value}</> : null}</>
                      : r.attribution_status ? `${r.attribution_status.replaceAll("_", " ")}${r.mechanism && r.mechanism !== "none" ? ` · ${r.mechanism.replaceAll("_", " ")}` : ""}` : "investigating…"}
                  </div>
                </div>
                <div className="inc-side">
                  <div className={`burn ${ind.burn >= 14.4 ? "tone-text-red" : ind.burn >= 1 ? "tone-text-orange" : ""}`}>{fmtBurn(ind.burn)}</div>
                  <div className="small muted">burn</div>
                  <div className="small muted">{ago(r.updated_at)}</div>
                </div>
                <span className="chev" aria-hidden="true">›</span>
              </button>
            </li>
          );
        })}
      </ul>
      <ReplaySheet open={replay} onClose={() => setReplay(false)} onCreated={onOpen} toast={toast} />
    </div>
  );
}
