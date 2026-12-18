/* Batches: the contractor's stockpile lots and their lab results, shared by the contractor workspace,
   the customer page and Assess. Demonstration storage: saved in this browser only (localStorage), so one person can
   switch between the contractor and customer views. A real service would keep them on a server with accounts. */
(function () {
  "use strict";
  const CL = window.CL;
  const KEY = "clast-batches-v1";
  const PRODUCTS = {
    gab: { n: "Graded aggregate base", ty: "both", use: "base" },
    "57": { n: "#57 stone (coarse RCA)", ty: "coarse", use: "concrete" },
    fine: { n: "Fine RCA (manufactured sand)", ty: "fine", use: "concrete" },
    raw: { n: "Crushed concrete, unsorted", ty: "both", use: "fill" },
  };
  const SOURCES = { known: "Pavement or structure", unknown: "Demolition", unsure: "Not sure" };
  const today = () => new Date().toISOString().slice(0, 10);
  const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

  /* Practice batches for a simulated yard. Values are typical of published US RCA data, not real tickets or lab reports. */
  function seeds() {
    const lab = "Practice lab (simulated)";
    const t = (v, d, extra) => Object.assign({ v, date: daysAgo(d), lab, report: "" }, extra || {});
    return [
      { id: "PYA-26-031", practice: true, yard: "Practice Yard A", product: "gab", src: "known", qty: 1800, produced: daysAgo(44),
        plan: { t: 4000, r: 50 }, listed: true, updated: daysAgo(6), note: "From a city street rebuild (known pavement source).",
        tests: { abs: t(5.1, 38, { report: "PYA-031_absorption.pdf" }), p200: t(6.8, 36, { report: "PYA-031_gradation.pdf" }), cbr: t(138, 30, { report: "PYA-031_CBR.pdf" }),
          la: t(41, 36), mdd: t(124.6, 30), fmt: t(0.3, 36), fm1: t(0.08, 36), so4: t(1200, 29), ph: t(10.8, 29) } },
      { id: "PYA-26-034", practice: true, yard: "Practice Yard A", product: "57", src: "known", qty: 650, produced: daysAgo(30),
        plan: { t: 4000, r: 30 }, listed: true, updated: daysAgo(4), note: "Crushed from an airport apron (known source), washed.",
        tests: { abs: t(4.6, 26, { report: "PYA-034_C127.pdf" }), la: t(36, 26), grad: t("fits", 26), dl: t(0.2, 24), cl: t(1.1, 24), asr: t("low", 20, { report: "PYA-034_T303.pdf" }),
          fc: t(4650, 8, { r: 30, report: "PYA-034_trial_C39.pdf" }) } },
      { id: "PYA-26-036", practice: true, yard: "Practice Yard A", product: "raw", src: "unknown", qty: 2400, produced: daysAgo(14),
        plan: { t: 3000, r: 50 }, listed: false, updated: daysAgo(2), note: "Mixed building demolition. Not listed yet.",
        tests: { abs: t(7.9, 10) } },
      { id: "PYA-26-038", practice: true, yard: "Practice Yard A", product: "fine", src: "known", qty: 300, produced: daysAgo(9),
        plan: { t: 3000, r: 20 }, listed: true, updated: daysAgo(1), note: "Fines screened from batch 031.",
        tests: { abs: t(9.4, 7), cl: t(2.4, 6) } },
    ];
  }

  let mem = null, persistent = true;
  function load() {
    if (mem) return mem;
    try {
      const raw = localStorage.getItem(KEY);
      mem = raw ? JSON.parse(raw) : null;
    } catch (e) { persistent = false; mem = null; }
    if (!mem || !Array.isArray(mem.batches)) mem = { v: 1, batches: seeds() };
    return mem;
  }
  function store() {
    try { localStorage.setItem(KEY, JSON.stringify(mem)); persistent = true; } catch (e) { persistent = false; }
  }
  function all() { return load().batches; }
  function get(id) { return all().find((b) => b.id === id) || null; }
  function save(b) {
    const list = all(), i = list.findIndex((x) => x.id === b.id);
    b.updated = today();
    if (i >= 0) list[i] = b; else list.unshift(b);
    store();
    return b;
  }
  function remove(id) { const d = load(); d.batches = d.batches.filter((b) => b.id !== id); store(); }
  function reset() { mem = { v: 1, batches: seeds() }; store(); }
  function nextId() {
    const yr = String(new Date().getFullYear()).slice(2);
    const n = all().map((b) => Number((b.id.match(/-(\d+)$/) || [])[1]) || 0);
    return `MY-${yr}-${String(Math.max(0, ...n.filter((v) => v < 900)) + 1).padStart(3, "0")}`;
  }
  /** Reloads from storage (another tab may have changed it). */
  function refresh() { mem = null; return all(); }

  /** Batch -> the engine's input x. req overrides the concrete plan (target psi t, RCA % r). */
  function toX(b, req = {}) {
    const T = b.tests || {}, v = (k) => (T[k] && CL.routes.has(T[k].v) ? T[k].v : null);
    const x = { r: req.r != null ? req.r : b.plan.r, t: req.t != null ? req.t : b.plan.t, ty: PRODUCTS[b.product].ty, src: b.src, a: v("abs"), fcr: T.fc && CL.routes.has(T.fc.r) ? T.fc.r : null };
    CL.routes.TESTS.forEach((t) => { x[t.k] = v(t.k); });   // x.abs is the same value as x.a (the tests list reads abs)
    return x;
  }
  /** The prediction saved from Assess, if it still matches the batch (same target, RCA % and absorption). */
  function freshPred(b) {
    const p = b.pred, a = b.tests && b.tests.abs ? b.tests.abs.v : null;
    if (!p || p.t !== b.plan.t || p.r !== b.plan.r || p.a !== a) return null;
    return p;
  }
  /** Data checks on a result: no future dates; a test dated before the lot was produced may not describe it. */
  function flags(b, k) {
    const t = b.tests && b.tests[k];
    if (!t) return [];
    const out = [];
    if (!t.date || !t.lab) out.push(["warn", "Add the test date and lab"]);
    if (t.date && b.produced && t.date < b.produced) out.push(["warn", "Tested before this lot was produced"]);
    return out;
  }
  /** Assess link that opens this batch's material and results. */
  function assessURL(b, req = {}) {
    const x = toX(b, req), p = new URLSearchParams();
    p.set("batch", b.id);
    p.set("ty", x.ty); p.set("r", x.r); p.set("t", x.t); p.set("src", b.src);
    if (x.a != null) p.set("a", x.a);
    ["la", "p200", "cbr", "ph", "fc", "dl", "fmt", "so4"].forEach((k) => { if (x[k] != null) p.set(k, x[k]); });
    return "assess.html?" + p;
  }

  CL.batches = { PRODUCTS, SOURCES, all, get, save, remove, reset, nextId, refresh, toX, freshPred, flags, assessURL, today, get persistent() { return persistent; } };
})();
