import { useEffect, useRef, useState } from "react";

export const SEV = {
  "SEV-1": { tone: "red", label: "SEV-1", hint: "critical: user-visible, edge-wide" },
  "SEV-2": { tone: "orange", label: "SEV-2", hint: "major: user-visible, partial" },
  "SEV-3": { tone: "yellow", label: "SEV-3", hint: "minor: limited user impact" },
  "SEV-4": { tone: "gray", label: "SEV-4", hint: "no user impact" },
};

export const STATUS = {
  DETECTED: { tone: "blue", label: "Detected" },
  ATTRIBUTING: { tone: "blue", label: "Investigating" },
  ATTRIBUTED: { tone: "blue", label: "Attributed" },
  NEEDS_REVIEW: { tone: "purple", label: "Needs review" },
  PLANNING: { tone: "blue", label: "Planning" },
  AWAITING_APPROVAL: { tone: "orange", label: "Awaiting approval" },
  EXECUTING: { tone: "teal", label: "Executing" },
  VERIFYING: { tone: "teal", label: "Verifying" },
  RESOLVED: { tone: "green", label: "Resolved" },
  ESCALATED: { tone: "red", label: "Escalated" },
};

export const LIFECYCLE = ["DETECTED", "ATTRIBUTING", "PLANNING", "AWAITING_APPROVAL", "EXECUTING", "VERIFYING", "RESOLVED"];

export function SeverityBadge({ value, large }) {
  const s = SEV[value] || { tone: "gray", label: value || "—", hint: "not yet assessed" };
  return (
    <span className={`badge sev tone-${s.tone} ${large ? "lg" : ""}`} title={s.hint} aria-label={`Severity ${s.label}: ${s.hint}`}>
      <span className="dot" aria-hidden="true" />
      {s.label}
    </span>
  );
}

export function StatusBadge({ value }) {
  const s = STATUS[value] || { tone: "gray", label: value };
  return (
    <span className={`badge status tone-${s.tone}`} aria-label={`Status ${s.label}`}>
      {s.label}
    </span>
  );
}

export function Pill({ tone = "gray", children, title }) {
  return <span className={`pill tone-${tone}`} title={title}>{children}</span>;
}

export function Card({ title, subtitle, action, children, className = "", id }) {
  return (
    <section className={`card ${className}`} aria-labelledby={id ? `${id}-h` : undefined}>
      {(title || action) && (
        <header className="card-h">
          <div>
            {title && <h3 id={id ? `${id}-h` : undefined}>{title}</h3>}
            {subtitle && <p className="sub">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, tone, hint }) {
  return (
    <div className="stat" title={hint}>
      <div className="stat-l">{label}</div>
      <div className={`stat-v ${tone ? `tone-text-${tone}` : ""}`}>{value}</div>
      {hint && <div className="stat-h">{hint}</div>}
    </div>
  );
}

export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          role="tab"
          aria-selected={value === o.id}
          className={value === o.id ? "on" : ""}
          onClick={() => onChange(o.id)}
        >
          {o.label}
          {o.count != null && <span className="count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Sheet({ open, onClose, title, children, footer }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="grabber" aria-hidden="true" />
        <header className="sheet-h">
          <h2>{title}</h2>
          <button className="btn plain" onClick={onClose} aria-label="Close">Close</button>
        </header>
        <div className="sheet-b">{children}</div>
        {footer && <footer className="sheet-f">{footer}</footer>}
      </div>
    </div>
  );
}

export function Toasts({ items, dismiss }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast tone-${t.tone || "gray"}`}>
          <div>
            <strong>{t.title}</strong>
            {t.body && <div className="toast-b">{t.body}</div>}
          </div>
          <button className="btn plain sm" onClick={() => dismiss(t.id)} aria-label="Dismiss">✕</button>
        </div>
      ))}
    </div>
  );
}

export function useToasts() {
  const [items, setItems] = useState([]);
  const push = (t) => {
    const id = Math.random().toString(36).slice(2);
    setItems((xs) => [...xs, { ...t, id }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), t.ms || 6000);
  };
  const dismiss = (id) => setItems((xs) => xs.filter((x) => x.id !== id));
  return { items, push, dismiss };
}

export function Empty({ title, body, action }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}

export function Label({ kind }) {
  // Honest provenance labels (Real / Simulated / Fixture)
  const tone = { Simulated: "purple", Fixture: "blue", Real: "green" }[kind] || "gray";
  return <Pill tone={tone} title={`Data provenance: ${kind}`}>{kind}</Pill>;
}

export function fmtPct(x, digits = 2) {
  if (x == null || Number.isNaN(x)) return "—";
  return `${(x * 100).toFixed(digits)}%`;
}

export function fmtNum(x) {
  if (x == null) return "—";
  return Number(x).toLocaleString();
}

export function fmtBurn(x) {
  if (x == null) return "—";
  return `${Number(x).toFixed(x >= 10 ? 0 : 1)}×`;
}

export function fmtTime(ts, withDate = false) {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  const opts = { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Dhaka" };
  if (withDate) Object.assign(opts, { month: "short", day: "numeric" });
  return `${d.toLocaleString("en-GB", opts)} BST`;
}

export function ago(ts) {
  if (!ts) return "";
  const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60) return `${Math.round(s)} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

const LANG_KEY = "banglashield_lang";
const LANG_EVENT = "banglashield-lang";
const SCHEME_KEY = "color-scheme";
const SCHEME_EVENT = "banglashield-scheme";

export function getColorScheme() {
  try {
    const v = localStorage.getItem(SCHEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch { return "system"; }
}

export function setColorScheme(mode) {
  const m = mode === "light" || mode === "dark" ? mode : "system";
  try {
    if (m === "system") localStorage.removeItem(SCHEME_KEY);
    else localStorage.setItem(SCHEME_KEY, m);
  } catch { /* ignore */ }
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute("content", m === "system" ? "light dark" : m);
  window.dispatchEvent(new CustomEvent(SCHEME_EVENT, { detail: m }));
  return m;
}

export function useColorScheme() {
  const [scheme, setState] = useState(getColorScheme);
  useEffect(() => {
    const on = (e) => setState(e.detail || getColorScheme());
    const onStorage = (e) => { if (e.key === SCHEME_KEY) setColorScheme(getColorScheme()); };
    window.addEventListener(SCHEME_EVENT, on);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(SCHEME_EVENT, on); window.removeEventListener("storage", onStorage); };
  }, []);
  return [scheme, setColorScheme];
}

export function getLang() {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === "bn" ? "bn" : "en";
  } catch { return "en"; }
}

export function setLang(next) {
  const v = next === "bn" ? "bn" : "en";
  try { localStorage.setItem(LANG_KEY, v); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: v }));
  return v;
}

export function useLang() {
  const [lang, setState] = useState(getLang);
  useEffect(() => {
    const on = (e) => setState(e.detail || getLang());
    window.addEventListener(LANG_EVENT, on);
    return () => window.removeEventListener(LANG_EVENT, on);
  }, []);
  return [lang, setLang];
}

export const T = {
  en: {
    brandSub: "Kolapata Pay · FinTech Ops AI",
    navIncidents: "Incidents",
    navArch: "Architecture",
    navGuide: "AI Guide",
    navPlatform: "Platform",
    navSettings: "Settings",
    navShortIncidents: "Incidents",
    navShortArch: "Arch",
    navShortGuide: "AI Guide",
    navShortPlatform: "Platform",
    navShortSettings: "Settings",
    archTitle: "CAUSAL-SHIELD v2.0 Architecture",
    archSub: "Interactive 5-plane neuro-symbolic causal control loop, hexagonal ports & adapters, and live safety shield simulator",
    archTabPlanes: "5-Plane Control Loop",
    archTabHex: "Hexagonal Ports & Adapters",
    archTabShield: "Guardrails & Safety Shield",
    openArchStudio: "Open Architecture Studio",
    kpiStatus: "System Status",
    kpiBudget: "30d Error Budget",
    kpiAI: "AI Engine",
    kpiIncidents: "Active Queue",
    runDemoA: "Run Scenario A Demo",
    customReplay: "Custom / Upload",
    openGuideBtn: "Interactive AI Guide",
    guideTitle: "Interactive AI & Guardrail Guide",
    guideSub: "Watch step by step how CHA-BAGAN OPS AI finds causes, blocks prompt injections, and verifies recovery",
    guidePlay: "Play tour",
    guidePause: "Pause tour",
    guidePrev: "Previous",
    guideNext: "Next step",
    readyOk: "All systems ready",
    readyRo: "Read-only mode",
    readyBad: "API not ready",
    incidentsTitle: "Incidents",
    incidentsSub: "Kolapata Pay (BDT) payment rails · PataPay / ChayaWallet / card checkout SLO in BST (UTC+6)",
    newInvestigation: "New investigation",
    filterNeedsYou: "Needs you",
    filterOpen: "Open",
    filterResolved: "Resolved",
    filterAll: "All",
    emptyTitle: "No incidents yet",
    emptyFilterTitle: "Nothing in this view",
    emptyBody: "Replay a Kolapata Pay incident scenario to watch AI attribution, safety guardrails, and verified recovery.",
    emptyFilterBody: "Try another filter tab above.",
    quickStep1Title: "1. Replay",
    quickStep1Body: "Start with Scenario A to ingest real mesh telemetry, metrics, logs, and traces.",
    quickStep2Title: "2. Attribute & Decide",
    quickStep2Body: "See cause vs symptom on the service graph and approve guarded fixes in one click.",
    quickStep3Title: "3. Verify & Learn",
    quickStep3Body: "Confirm both cause removal and recovery before closing with an audit-ready review.",
    impactHealthy: "Customer checkout is healthy — internal mesh fault contained",
    impactSuffix: "of Kolapata Pay checkout requests are failing",
    backToIncidents: "Incidents",
    controlsBtn: "Incident controls",
    lcDetect: "Detect",
    lcAttribute: "Attribute",
    lcPlan: "Plan",
    lcApprove: "Approve",
    lcAct: "Act",
    lcVerify: "Verify",
    lcResolved: "Resolved",
    tabOverview: "Overview",
    tabCausal: "Causal Twin",
    tabEvidence: "Evidence",
    tabAgent: "Agent",
    tabPlan: "Plan",
    tabVerify: "Verify",
    tabHistory: "History",
    tabReview: "Review",
    causalTitle: "Causal Mechanism & Falsification",
    twinTitle: "Counterfactual Digital Twin",
    provenanceTitle: "CaMeL Taint Provenance",
    proofTitle: "Cryptographic Decision Proof",
    resilienceTitle: "Section 19 Resilience Fabric",
    guideModeTour: "Incident Tour (8 Steps)",
    guideModeArch: "CAUSAL-SHIELD Architecture",
    whatHappened: "What happened",
    evidenceTimeline: "Evidence timeline",
    metricSeries: "Metric series",
    queriesIssued: "Queries issued",
    agentTrajectory: "Agent trajectory",
    eventHistory: "Event history",
    postIncidentReview: "Post-incident review",
    actAsApproverPrompt: "Approval needs the approver role.",
    actAsApproverBtn: "Act as approver (demo identity)",
    approveBtn: "Approve",
    rejectBtn: "Reject",
    executeBtn: "Execute",
    closeIncidentBtn: "Close incident",
    lifeApproved: "Approved",
    lifeQueued: "Queued for the worker",
    lifeExecuted: "Executed",
    lifeFailed: "Failed",
    lifeRefused: "Refused at dispatch",
    lifeRejected: "Rejected",
    verificationTitle: "Verification",
    platformTitle: "Platform",
    errorBudgetTitle: "Error budget",
    workerQueueTitle: "Worker & queue",
    dependenciesTitle: "Dependencies",
    alertRulesTitle: "Alert rules",
    sloDefTitle: "SLO definition",
    calibrationTitle: "Calibration",
    calibrationNote: "Updates automatically as operators confirm or correct attributions on any incident; no invented confidence %.",
    prsTitle: "Remediation pull requests",
    perServiceTitle: "Per-service SLO summary",
    classifierTitle: "AI Log Classifier (Gemini + Guardrail)",
    classifierSub: "Paste an Envoy/mesh log line or pick a preset; <untrusted> input is scanned before classification",
    classifyBtn: "Classify log",
    settingsTitle: "Settings",
    settingsSub: "Who you are, appearance theme, agent autonomy, and SLO controls",
    identityTitle: "Your identity (demo)",
    autonomyTitle: "Agent autonomy",
    sloObjectiveTitle: "SLO objective",
    failoverTitle: "Telemetry failover drill",
    appearanceTitle: "Appearance",
    appearanceSub: "Choose Light, Dark, or match your device setting",
    schemeSystem: "System",
    schemeLight: "Light",
    schemeDark: "Dark",
    resetTitle: "Demo data reset",
    resetSub: "Restore the clean baseline incident queue before a live judge run. Admin only.",
    resetBtn: "Reset demo database",
  },
  bn: {
    brandSub: "কলাপাতা পে · ফিনটেক অপস এআই",
    navIncidents: "ঘটনাসমূহ (Incidents)",
    navArch: "আর্কিটেকচার (Architecture)",
    navGuide: "এআই গাইড (AI Guide)",
    navPlatform: "প্ল্যাটফর্ম (Platform)",
    navSettings: "সেটিংস (Settings)",
    navShortIncidents: "ঘটনা",
    navShortArch: "আর্কিটেকচার",
    navShortGuide: "গাইড",
    navShortPlatform: "প্ল্যাটফর্ম",
    navShortSettings: "সেটিংস",
    archTitle: "CAUSAL-SHIELD v2.0 আর্কিটেকচার",
    archSub: "ইন্টারেক্টিভ ৫-প্লেন কজাল কন্ট্রোল লুপ, হেক্সাগোনাল আর্কিটেকচার এবং লাইভ সেফটি শিল্ড সিমুলেটর",
    archTabPlanes: "৫-প্লেন কন্ট্রোল লুপ",
    archTabHex: "হেক্সাগোনাল পোর্ট ও অ্যাডাপ্টার",
    archTabShield: "গার্ডরেইল ও সেফটি শিল্ড",
    openArchStudio: "আর্কিটেকচার স্টুডিও খুলুন",
    kpiStatus: "সিস্টেম অবস্থা",
    kpiBudget: "৩০ দিনের বাজেট",
    kpiAI: "এআই ইঞ্জিন",
    kpiIncidents: "সক্রিয় তালিকা",
    runDemoA: "Scenario A ডেমো চালান",
    customReplay: "কাস্টম / আপলোড",
    openGuideBtn: "এআই গাইড দেখুন",
    guideTitle: "ইন্টার‍্যাক্টিভ এআই ও গার্ডরেইল গাইড",
    guideSub: "ধাপে ধাপে দেখুন কীভাবে CHA-BAGAN OPS AI মূল কারণ খুঁজে বের করে, ইনজেকশন আটকায় ও রিকভারি যাচাই করে",
    guidePlay: "ট্যুর চালান",
    guidePause: "বিরতি দিন",
    guidePrev: "পূর্ববর্তী",
    guideNext: "পরবর্তী ধাপ",
    readyOk: "সব সিস্টেম সচল",
    readyRo: "শুধু দেখার মোড (Read-only)",
    readyBad: "এপিআই প্রস্তুত নয়",
    incidentsTitle: "ঘটনাসমূহ (Incidents)",
    incidentsSub: "কলাপাতা পে (BDT) পেমেন্ট নেটওয়ার্ক · বিকাশ / নগদ / কার্ড চেকআউট SLO · সময় BST (UTC+6)",
    newInvestigation: "নতুন তদন্ত শুরু করুন",
    filterNeedsYou: "সিদ্ধান্ত প্রয়োজন",
    filterOpen: "চলমান",
    filterResolved: "সমাধান হয়েছে",
    filterAll: "সবগুলো",
    emptyTitle: "এখনও কোনো ইনসিডেন্ট নেই",
    emptyFilterTitle: "এই ফিল্টারে কোনো তথ্য নেই",
    emptyBody: "কলাপাতা পে-এর একটি সিনারিও রিপ্লে করে এআই বিশ্লেষণ, গার্ডরেইল ও নিরাপদ সমাধান দেখুন।",
    emptyFilterBody: "উপরের অন্য একটি ফিল্টার ট্যাব নির্বাচন করুন।",
    quickStep1Title: "১. রিপ্লে (Replay)",
    quickStep1Body: "Scenario A দিয়ে রিয়েল মেট্রিক্স, লগ ও ট্রেস ডেটা লোড করুন।",
    quickStep2Title: "২. কারণ নির্ণয় ও অনুমোদন",
    quickStep2Body: "সার্ভিস গ্রাফে মূল কারণ দেখুন এবং এক ক্লিকে সমাধান অনুমোদন করুন।",
    quickStep3Title: "৩. যাচাই ও সমাপ্তি",
    quickStep3Body: "কারণ ও উপসর্গ উভয়ই ঠিক হয়েছে নিশ্চিত করে অডিট-রেডি রিভিউসহ বন্ধ করুন।",
    impactHealthy: "গ্রাহকের চেকআউট স্বাভাবিক — অভ্যন্তরীণ মেশ ত্রুটি নিয়ন্ত্রিত",
    impactSuffix: "কলাপাতা পে চেকআউট রিকোয়েস্ট ব্যর্থ হচ্ছে",
    backToIncidents: "ঘটনাসমূহ",
    controlsBtn: "নিয়ন্ত্রণ (Controls)",
    lcDetect: "শনাক্ত",
    lcAttribute: "কারণ নির্ণয়",
    lcPlan: "পরিকল্পনা",
    lcApprove: "অনুমোদন",
    lcAct: "প্রয়োগ",
    lcVerify: "যাচাই",
    lcResolved: "সমাধান",
    tabOverview: "সংক্ষিপ্ত",
    tabCausal: "কজাল টুইন",
    tabEvidence: "প্রমাণ",
    tabAgent: "এজেন্ট",
    tabPlan: "পরিকল্পনা",
    tabVerify: "যাচাই",
    tabHistory: "ইতিহাস",
    tabReview: "রিভিউ",
    causalTitle: "কজাল মেকানিজম ও প্রতিপক্ষীয় যাচাই",
    twinTitle: "কাউন্টারফ্যাকচুয়াল ডিজিটাল টুইন",
    provenanceTitle: "CaMeL টেইন্ট প্রভিন্যান্স",
    proofTitle: "ক্রিপ্টোগ্রাফিক ডিসিশন প্রুফ",
    resilienceTitle: "সেকশন ১৯ রেজিলিয়েন্স ফ্যাব্রিক",
    guideModeTour: "ইনসিডেন্ট ট্যুর (৮ ধাপ)",
    guideModeArch: "CAUSAL-SHIELD আর্কিটেকচার",
    whatHappened: "কী ঘটেছে (মূল কারণ)",
    evidenceTimeline: "প্রমাণের সময়রেখা",
    metricSeries: "মেট্রিক সিরিজ",
    queriesIssued: "চালানো কোয়েরিসমূহ",
    agentTrajectory: "এজেন্টের ধাপসমূহ",
    eventHistory: "ইভেন্ট ইতিহাস",
    postIncidentReview: "ঘটনা-পরবর্তী পর্যালোচনা",
    actAsApproverPrompt: "অনুমোদনের জন্য approver রোল প্রয়োজন।",
    actAsApproverBtn: "অ্যাপ্রুভার হিসেবে কাজ করুন (ডেমো)",
    approveBtn: "অনুমোদন করুন",
    rejectBtn: "বাতিল করুন",
    executeBtn: "কার্যকর করুন",
    closeIncidentBtn: "ইনসিডেন্ট বন্ধ করুন",
    lifeApproved: "অনুমোদিত",
    lifeQueued: "ওয়ার্কারের জন্য কিউতে আছে",
    lifeExecuted: "কার্যকর হয়েছে",
    lifeFailed: "ব্যর্থ হয়েছে",
    lifeRefused: "ডিসপ্যাচে বাতিল",
    lifeRejected: "প্রত্যাখ্যাত",
    verificationTitle: "রিকভারি যাচাইকরণ",
    platformTitle: "প্ল্যাটফর্ম",
    errorBudgetTitle: "এরর বাজেট",
    workerQueueTitle: "ওয়ার্কার ও কিউ",
    dependenciesTitle: "নির্ভরশীল সিস্টেমসমূহ",
    alertRulesTitle: "অ্যালার্ট নিয়মসমূহ",
    sloDefTitle: "SLO সংজ্ঞা",
    calibrationTitle: "এআই ক্যালিব্রেশন",
    calibrationNote: "অপারেটর কারণ নিশ্চিত বা সংশোধন করলে স্বয়ংক্রিয়ভাবে আপডেট হয়; কোনো অনুমানকৃত % দেখানো হয় না।",
    prsTitle: "সমাধান পুল রিকোয়েস্ট (PR)",
    perServiceTitle: "সার্ভিস-ভিত্তিক SLO সারসংক্ষেপ",
    classifierTitle: "এআই লগ ক্লাসিফায়ার (Gemini + গার্ডরেইল)",
    classifierSub: "যেকোনো প্রক্সি লগ দিন বা প্রিসেট বেছে নিন; প্রম্পট ইনজেকশন আগে থেকেই স্ক্যান করা হয়",
    classifyBtn: "লগ বিশ্লেষণ করুন",
    settingsTitle: "সেটিংস (Settings)",
    settingsSub: "পরিচয়, থিম মোড, অটোনমি এবং SLO কনফিগারেশন",
    identityTitle: "আপনার পরিচয় (ডেমো)",
    autonomyTitle: "এজেন্ট অটোনমি",
    sloObjectiveTitle: "SLO লক্ষ্য",
    failoverTitle: "টেলিমেট্রি ফেইলওভার ড্রিল",
    appearanceTitle: "থিম ও দৃশ্যপট (Appearance)",
    appearanceSub: "সিস্টেম, লাইট অথবা ডার্ক মোড বেছে নিন",
    schemeSystem: "সিস্টেম",
    schemeLight: "লাইট",
    schemeDark: "ডার্ক",
    resetTitle: "ডেমো ডেটা রিসেট",
    resetSub: "জাজিং ডেমোর আগে ইনসিডেন্ট তালিকা পরিষ্কার অবস্থায় ফিরিয়ে আনুন (শুধু অ্যাডমিন)।",
    resetBtn: "ডেমো ডেটা রিসেট করুন",
  },
};

export function tr(lang, key) {
  return (T[lang] || T.en)[key] || T.en[key] || key;
}
