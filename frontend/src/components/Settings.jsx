import { useEffect, useState } from "react";
import { ROLES, api, getIdentity, setIdentity } from "../api.js";
import { Card, Pill, Segmented, fmtTime, tr, useColorScheme, useLang } from "./ui.jsx";

export default function Settings({ toast, onIdentity }) {
  const [id, setId] = useState(getIdentity());
  const [lang] = useLang();
  const [scheme, changeScheme] = useColorScheme();
  const [auto, setAuto] = useState(null);
  const [slo, setSlo] = useState(null);
  const [selectedSvc, setSelectedSvc] = useState("");
  const [objective, setObjective] = useState("");
  const [busy, setBusy] = useState(false);
  const [down, setDown] = useState([]);

  const load = async () => {
    try {
      const [a, s] = await Promise.all([api("/autonomy"), api("/slo")]);
      setAuto(a); setSlo(s);
      const svcs = s.services || [];
      const curName = (selectedSvc && svcs.some((x) => x.service === selectedSvc)) ? selectedSvc : svcs[0]?.service || "";
      setSelectedSvc(curName);
      const curSvc = svcs.find((x) => x.service === curName) || svcs[0];
      if (curSvc) setObjective(String(curSvc.objective));
      const r = await fetch("/readyz").then((x) => x.json()).catch(() => ({}));
      setDown(r.dependencies?.telemetry?.down || []);
    } catch (e) { toast({ tone: "red", title: e.code, body: e.message }); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); if (ok) toast({ tone: "green", ...ok }); } catch (e) {
      toast({ tone: "red", title: `${e.status || ""} ${e.code}`, body: `${e.message}${e.detail ? ` — ${e.detail}` : ""}`, ms: 9000 });
    } finally { setBusy(false); load(); }
  };

  const saveIdentity = (next) => { setId(next); setIdentity(next); onIdentity(next); };
  const s = (slo?.services || []).find((x) => x.service === selectedSvc) || slo?.services?.[0];
  const ex = slo?.overrides?.slo?.exclusions || {};

  return (
    <div className="pad">
      <header className="page-h"><div><h1>{tr(lang, "settingsTitle")}</h1><p className="muted">{tr(lang, "settingsSub")}</p></div></header>
      <div className="grid-2">
        <Card title={tr(lang, "identityTitle")} subtitle="Sent as X-Actor and X-Role; the server enforces every permission">
          <label className="field"><span>Name</span>
            <input value={id.actor} onChange={(e) => saveIdentity({ ...id, actor: e.target.value.slice(0, 60) || "anonymous" })} /></label>
          <div className="role-grid" role="radiogroup" aria-label="Role">
            {ROLES.map((r) => (
              <label key={r.id} className={`choice ${id.role === r.id ? "on" : ""}`}>
                <input type="radio" name="role" checked={id.role === r.id} onChange={() => saveIdentity({ ...id, role: r.id })} />
                <span><strong>{r.label}</strong><br /><span className="small muted">{r.can}</span></span>
              </label>
            ))}
          </div>
        </Card>

        <Card title={tr(lang, "autonomyTitle")} subtitle="Applies to every open incident; safety guards apply at every level"
          action={auto?.kill_switch ? <Pill tone="red">Kill switch ON</Pill> : <Pill tone="green">{auto?.level || "…"}</Pill>}>
          <div className="row wrap gap-s">
            {["L0", "L1", "L2", "L3"].map((l) => (
              <button key={l} className={`btn ${auto?.level === l ? "primary" : ""}`} disabled={busy}
                onClick={() => run(() => api("/autonomy", { method: "PUT", body: { level: l } }), { title: `Autonomy ${l}` })}>
                {l}<span className="btn-sub">{auto?.levels?.[l]}</span>
              </button>
            ))}
          </div>
          <div className="kill">
            <div>
              <strong>Kill switch</strong>
              <p className="small muted">Stops every automatic action at once; the agent can only observe and explain (L0). Admin only.</p>
            </div>
            <button className={`switch ${auto?.kill_switch ? "on" : ""}`} role="switch" aria-checked={!!auto?.kill_switch} aria-label="Kill switch" disabled={busy}
              onClick={() => run(() => api("/autonomy", { method: "PUT", body: { kill_switch: !auto?.kill_switch } }),
                { title: auto?.kill_switch ? "Kill switch off" : "Kill switch ON", body: auto?.kill_switch ? "autonomy restored" : "all automatic actions stopped" })}>
              <span />
            </button>
          </div>
          {(auto?.audit || []).length > 0 && <p className="small muted">Last change by {auto.audit[0].after?.changed_by} at {fmtTime(auto.audit[0].after?.changed_at, true)}</p>}
        </Card>

        <Card title={tr(lang, "sloObjectiveTitle")} subtitle="Saving recomputes indicators, budgets and tiers for stored observations (no re-ingest). Admin only.">
          {s && (
            <>
              {(slo.services || []).length > 1 && (
                <label className="field"><span>Service</span>
                  <select value={s.service} onChange={(e) => {
                    const nextName = e.target.value;
                    setSelectedSvc(nextName);
                    const nextSvc = slo.services.find((x) => x.service === nextName);
                    if (nextSvc) setObjective(String(nextSvc.objective));
                  }}>
                    {slo.services.map((sv) => (
                      <option key={sv.service} value={sv.service}>
                        {sv.service} ({sv.edge_path ? `${(sv.objective * 100).toFixed(2)}% edge` : `${(sv.objective * 100).toFixed(2)}% internal`})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="field"><span>Objective for {s.service} (e.g. 0.999 = 99.9%)</span>
                <input value={objective} onChange={(e) => setObjective(e.target.value)} inputMode="decimal" /></label>
              <label className="field"><span>Missing history assumption</span>
                <select value={s.missing_history} disabled={busy}
                  onChange={(e) => run(() => api("/slo", { method: "PUT", body: { missing_history: e.target.value } }), { title: "Assumption changed", body: "incidents recomputed" })}>
                  <option value="assume_clean">assume clean (unseen history was healthy)</option>
                  <option value="assume_sustained">assume sustained (unseen history burned the same)</option>
                </select></label>
              <h4>Exclusions</h4>
              {(s.exclusions || []).map((e) => {
                const on = ex[e.id] ?? e.enabled !== false;
                return (
                  <div key={e.id} className="kill">
                    <div><strong>{e.id}</strong><p className="small muted">{e.explain}</p></div>
                    <button className={`switch ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={`Exclusion ${e.id}`} disabled={busy}
                      onClick={() => run(() => api("/slo", { method: "PUT", body: { exclusions: { [e.id]: !on } } }), { title: `${e.id} ${on ? "disabled" : "enabled"}`, body: "incidents recomputed" })}>
                      <span />
                    </button>
                  </div>
                );
              })}
              {(slo.services || []).length > 1 && (
                <div className="row wrap gap-s" style={{ marginTop: 10 }}>
                  {slo.services.map((sv) => (
                    <Pill key={sv.service} tone={sv.edge_path ? "blue" : "gray"}>
                      {sv.service} · {sv.edge_path ? `${(sv.objective * 100).toFixed(2)}%` : "internal"}
                    </Pill>
                  ))}
                </div>
              )}
              <div className="action-bar">
                <button className="btn primary" disabled={busy || objective === String(s.objective)}
                  onClick={() => run(() => api("/slo", { method: "PUT", body: { service: s.service, objective: Number(objective) } }), { title: `Objective saved (${s.service})`, body: "incidents recomputed" })}>Save objective</button>
                <a className="btn sm" href="/slo/export?format=openslo" target="_blank" rel="noreferrer">OpenSLO YAML</a>
                <a className="btn sm" href="/slo/export?format=prometheus" target="_blank" rel="noreferrer">Prometheus rules</a>
              </div>
            </>
          )}
        </Card>

        <Card title={tr(lang, "failoverTitle")} subtitle="Two telemetry paths; analysis fails over, and goes read-only when both are down. Admin only.">
          {["primary", "secondary"].map((p) => {
            const isDown = down.includes(p);
            return (
              <div key={p} className="kill">
                <div><strong>{p} path</strong><p className="small muted">{isDown ? "marked down: calls fail and the breaker opens" : "serving"}</p></div>
                <button className={`switch ${!isDown ? "on" : ""}`} role="switch" aria-checked={!isDown} aria-label={`${p} telemetry path`} disabled={busy}
                  onClick={() => run(() => api("/admin/telemetry", { method: "PUT", body: { down: isDown ? down.filter((x) => x !== p) : [...down, p] } }),
                    { title: `${p} ${isDown ? "restored" : "down"}` })}>
                  <span />
                </button>
              </div>
            );
          })}
          <p className="small">{down.length >= 2 ? "Both paths down: new investigations escalate in read-only mode; nothing is executed." : down.length ? "Failover active: the other path serves every query." : "Normal."}</p>
        </Card>

        <Card title={tr(lang, "appearanceTitle")} subtitle={tr(lang, "appearanceSub")}>
          <Segmented label={tr(lang, "appearanceTitle")} value={scheme} onChange={changeScheme} options={[
            { id: "system", label: tr(lang, "schemeSystem") },
            { id: "light", label: tr(lang, "schemeLight") },
            { id: "dark", label: tr(lang, "schemeDark") },
          ]} />
        </Card>

        <Card title={tr(lang, "resetTitle")} subtitle={tr(lang, "resetSub")}>
          <p className="small muted">Clears incidents, outbox events, and audit logs so you can run a clean judge walkthrough from Scenario A/I/O.</p>
          <div className="action-bar">
            <button type="button" className="btn primary" disabled={busy || id.role !== "admin"}
              onClick={() => run(() => api("/admin/reset", { method: "POST" }), { title: "Demo reset complete", body: "incident queue restored to clean baseline" })}>
              {tr(lang, "resetBtn")}
            </button>
          </div>
          {id.role !== "admin" && <p className="small muted" style={{ marginTop: 8 }}>Switch role to <code>admin</code> in Identity to enable reset.</p>}
        </Card>
      </div>
    </div>
  );
}
