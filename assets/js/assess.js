/* Assess page: the customer's material and requirement -> strength, ranked reuse routes, energy and cost. */
(function () {
  "use strict";
  const { $, $$, fmt, esc, icon } = CL;
  const PSI = 145.038;
  // Optional test results are null when not tested: la, p200, cbr, ph, plus fc (28-day trial batch, psi), dl (harmful material %),
  // fmt (foreign material %), so4 (sulfate ppm). src = where the concrete came from; pb = price basis.
  const DEFAULTS = { t: 4000, q: 500, r: 50, ty: "coarse", a: 5.0, c: 350, w: 0.45, g: 28, s: 0, dy: 25, dq: 25,
    src: "unsure", la: null, p200: null, cbr: null, ph: null, fc: null, dl: null, fmt: null, so4: null, pb: "fay" };
  const CHOICES = { ty: ["coarse", "fine", "both"], src: ["known", "unknown", "unsure"], pb: ["fay", "bhh"] };
  const TESTS = ["la", "p200", "cbr", "ph", "fc", "dl", "fmt", "so4"];
  const RT = CL.routes;
  let batchId = null;   // set when Assess was opened from a batch in the contractor workspace
  const S = Object.assign({}, DEFAULTS);
  let model, xgb, site, train, routes, energy, georgia, half;

  /* ---------- state <-> URL ---------- */
  function readURL() {
    const p = new URLSearchParams(location.search);
    batchId = p.get("batch") || null;
    for (const k in DEFAULTS) {
      if (!p.has(k)) continue;
      const v = p.get(k);
      if (CHOICES[k]) S[k] = CHOICES[k].includes(v) ? v : DEFAULTS[k];
      else if (TESTS.includes(k)) S[k] = v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
      else S[k] = Number.isFinite(Number(v)) ? Number(v) : DEFAULTS[k];
    }
  }
  let urlT;
  function writeURL() {
    clearTimeout(urlT);
    urlT = setTimeout(() => {
      const p = new URLSearchParams();
      if (batchId) p.set("batch", batchId);
      for (const k in DEFAULTS) if (S[k] !== DEFAULTS[k] && S[k] !== null) p.set(k, S[k]);
      history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : "") + location.hash);
    }, 250);
  }

  /* ---------- inputs ---------- */
  const PAIRS = [["target", "t"], ["rca", "r"], ["abs", "a"], ["cem", "c"], ["wc", "w"], ["dy", "dy"], ["dq", "dq"]];
  function syncInputs() {
    PAIRS.forEach(([id, k]) => {
      const sl = $("#" + id), nb = $("#" + id + "-n");
      sl.value = S[k]; CL.fill(sl);
      if (document.activeElement !== nb) nb.value = k === "w" ? S[k].toFixed(2) : k === "a" ? S[k].toFixed(1) : S[k];
    });
    $("#qty").value = S.q;
    if (document.activeElement !== $("#age-n")) $("#age-n").value = S.g;
    $$("#age .chip").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.v) === S.g));
    $$("#target-presets .chip").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.v) === S.t));
    $$("#type button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === S.ty));
    $$("#src button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === S.src));
    $$("#pb button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === S.pb));
    TESTS.forEach((k) => { const el = $("#" + k); if (document.activeElement !== el) el.value = S[k] === null ? "" : S[k]; });
    $("#scc").checked = !!S.s;
    const noRca = S.r === 0;
    $("#abs").disabled = noRca; $("#abs-n").disabled = noRca;
    $("#type").classList.toggle("disabled", noRca);
    $("#target-mpa").textContent = `= ${fmt(S.t / PSI, 1)} MPa. For example 4,000 psi is a common paving benchmark.`;
  }
  function bind() {
    PAIRS.forEach(([id, k]) => {
      const sl = $("#" + id), nb = $("#" + id + "-n");
      sl.addEventListener("input", () => { S[k] = Number(sl.value); nb.value = sl.value; changed(); });
      nb.addEventListener("input", () => { const v = Number(nb.value); if (nb.value !== "" && Number.isFinite(v)) { S[k] = Math.max(Number(nb.min || 0), v); changed(); } });
      nb.addEventListener("blur", () => syncInputs());
    });
    $("#qty").addEventListener("input", (e) => { const v = Number(e.target.value); S.q = Number.isFinite(v) && v >= 0 ? v : 0; changed(); });
    $("#age-n").addEventListener("input", (e) => { const v = Math.round(Number(e.target.value)); if (v >= 1) { S.g = v; changed(); } });
    $("#age-n").addEventListener("blur", () => syncInputs());
    $$("#age .chip").forEach((b) => b.addEventListener("click", () => { S.g = Number(b.dataset.v); changed(); }));
    $$("#target-presets .chip").forEach((b) => b.addEventListener("click", () => { S.t = Number(b.dataset.v); changed(); }));
    $$("#type button").forEach((b) => b.addEventListener("click", () => { S.ty = b.dataset.v; changed(); }));
    $$("#src button").forEach((b) => b.addEventListener("click", () => { S.src = b.dataset.v; changed(); }));
    $$("#pb button").forEach((b) => b.addEventListener("click", () => { S.pb = b.dataset.v; changed(); }));
    TESTS.forEach((k) => {
      const el = $("#" + k);
      el.addEventListener("input", () => { const v = Number(el.value); S[k] = el.value === "" || !Number.isFinite(v) ? null : v; changed(); });
      el.addEventListener("blur", () => syncInputs());
    });
    $("#scc").addEventListener("change", (e) => { S.s = e.target.checked ? 1 : 0; changed(); });
    $("#reset").addEventListener("click", () => { Object.assign(S, DEFAULTS); changed(); CL.toast("Inputs reset to the example mix."); });
    $("#print").addEventListener("click", () => window.print());
    $("#share").addEventListener("click", async () => {
      writeURL();
      setTimeout(async () => {
        try { await navigator.clipboard.writeText(location.href); CL.toast("Link copied. It opens this page with your inputs."); }
        catch (e) { CL.toast("Copy the address bar to share these inputs."); }
      }, 300);
    });
  }
  // Several inputs can change in one event; run update once after them (not tied to screen repaints, so it also works in a background tab).
  let queued = false;
  function changed() {
    syncInputs(); writeURL();
    if (!queued) { queued = true; queueMicrotask(() => { queued = false; update(); }); }
  }

  /* ---------- model helpers ---------- */
  const mix = (rca) => ({ cement: S.c, wc: S.w, rca, age: S.g, absorption: S.a });
  const PCTS = Array.from({ length: 21 }, (_, i) => i * 5);

  function status(p, target) {
    if (p - half >= target) return "meets";
    if (p >= target) return "borderline";
    return "unlikely";
  }

  /* ---------- 01 strength ---------- */
  function drawGauge(p, target) {
    const el = $("#gauge"), W = el.clientWidth || 600, H = 64;
    const lo = Math.max(0, p - half), hi = p + half;
    const max = Math.ceil(Math.max(80, hi + 6, target + 6) / 10) * 10;
    const pad = 10, x = (v) => pad + (Math.min(Math.max(v, 0), max) / max) * (W - 2 * pad);
    const y = 30;
    let ticks = "";
    for (let v = 0; v <= max; v += max > 100 ? 20 : 10)
      ticks += `<line x1="${x(v)}" x2="${x(v)}" y1="${y + 8}" y2="${y + 12}" style="stroke:var(--line-2)"/><text x="${x(v)}" y="${y + 26}" text-anchor="middle" style="fill:var(--faint);font:400 10.5px var(--f-mono)">${v}</text>`;
    const tx = x(target), ok = p - half >= target;
    const px = xgb ? xgb.predict(mix(S.r)) : null;
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <line x1="${pad}" x2="${W - pad}" y1="${y}" y2="${y}" style="stroke:var(--line-2);stroke-width:4;stroke-linecap:round"/>
      <rect x="${x(lo)}" y="${y - 7}" width="${Math.max(2, x(hi) - x(lo))}" height="14" rx="3" style="fill:var(--ember);opacity:.22"/>
      <line x1="${x(lo)}" x2="${x(hi)}" y1="${y}" y2="${y}" style="stroke:var(--ember);stroke-width:4;stroke-linecap:round"/>
      ${ticks}
      <line x1="${tx}" x2="${tx}" y1="${y - 18}" y2="${y + 9}" style="stroke:var(--ink-2);stroke-width:1.5;stroke-dasharray:3 3"/>
      <text x="${tx}" y="${y - 22}" text-anchor="${tx > W - 90 ? "end" : tx < 90 ? "start" : "middle"}" style="fill:var(--ink-2);font:500 11px var(--f-mono)">TARGET ${fmt(target, 1)}</text>
      ${px == null ? "" : `<rect x="${x(px) - 6}" y="${y - 6}" width="12" height="12" rx="1.5" transform="rotate(45 ${x(px)} ${y})" style="fill:var(--surface);stroke:var(--stone);stroke-width:2"/>`}
      <rect x="${x(p) - 8}" y="${y - 8}" width="16" height="16" rx="2" transform="rotate(45 ${x(p)} ${y})" style="fill:var(--ember);stroke:var(--surface);stroke-width:2.5"/>
    </svg>`;
    el.setAttribute("data-ok", ok);
  }

  function verdictText(st, p, target) {
    const psi = fmt(S.t, 0), low = fmt(p - half, 1);
    if (st === "meets") return { pill: ["good", "check", "Likely meets " + psi + " psi"], text: `Even the low end of the range (${low} MPa) is above the target, so this mix is a candidate for new concrete, the route that keeps the most value. Confirm with a trial batch.` };
    if (st === "borderline") return { pill: ["warn", "alert", "Borderline for " + psi + " psi"], text: `The prediction (${fmt(p, 1)} MPa) meets the target, but the low end of the range (${low} MPa) does not. Test a trial batch before using this RCA in concrete, or lower the RCA %.` };
    return { pill: ["bad", "x", "Unlikely to meet " + psi + " psi"], text: `${fmt(p, 1)} MPa is predicted. Lower the RCA % (see the chart below), or use the material outside concrete, where other tests decide. See possible reuse.` };
  }

  function warnings() {
    const out = [], R = site.model.range, L = { cement_kg_m3: "Cement", wc: "Water–cement ratio", rca_pct: "RCA replacement", age_days: "Curing age" };
    const v = { cement_kg_m3: S.c, wc: S.w, rca_pct: S.r, age_days: S.g };
    const bad = Object.keys(v).filter((k) => v[k] < R[k][0] || v[k] > R[k][1]).map((k) => `${L[k]} ${v[k]} (the data cover ${R[k][0]} to ${R[k][1]})`);
    const A = site.model.absorption_range;
    if (S.r > 0 && (S.a < A[0] || S.a > A[1])) bad.push(`Water absorption ${S.a}% (the data cover ${A[0]} to ${A[1]}%)`);
    if (bad.length) out.push(["bad", "alert", `<b>Outside the range of the data</b>, so the estimate is not reliable: ${bad.join("; ")}.`]);
    if (S.r > 0 && S.ty !== "coarse") out.push(["warn", "alert", "<b>Fine RCA.</b> For new studies with fine RCA, predictions missed by about 7.2 MPa on average, against 4.9 MPa for coarse RCA. Treat the result with extra care."]);
    if (S.s) out.push(["warn", "alert", "<b>Self-consolidating concrete.</b> Only 3 studies in the data, and their predictions missed by about 14.8 MPa on average. The estimate is not reliable for SCC."]);
    $("#warnings").innerHTML = out.map(([c, i, t]) => `<div class="notice ${c}">${icon(i)}<div>${t}</div></div>`).join("");
  }

  let curveChart;
  function drawCurve(curve, target) {
    const all = curve.flatMap((v) => [v - half, v + half]).concat([target]);
    const [y0, y1] = CL.nice(Math.max(0, Math.min(...all) - 2), Math.max(...all) + 2, 5);
    const opts = {
      height: 300, margin: { l: 44, r: 14 }, label: "Predicted strength by RCA replacement",
      x: { domain: [0, 100], ticks: [0, 20, 40, 60, 80, 100], fmt: (v) => v + "%", title: "RCA replacement" },
      y: { domain: [y0, y1], title: "Compressive strength (MPa)" },
      draw({ g, sx, sy, w }) {
        const top = curve.map((v, i) => [sx(PCTS[i]), sy(v + half)]), bot = curve.map((v, i) => [sx(PCTS[i]), sy(Math.max(y0, v - half))]).reverse();
        CL.svg("path", { d: CL.path(top.concat(bot)) + "Z", style: "fill:var(--ember);opacity:.13" }, g);
        CL.svg("line", { x1: 0, x2: w, y1: sy(target), y2: sy(target), style: "stroke:var(--ink-2);stroke-width:1.5;stroke-dasharray:6 4" }, g);
        CL.svg("text", { x: w, y: sy(target) - 8, "text-anchor": "end", style: "fill:var(--ink-2);font:500 12px var(--f-text)" }, g).textContent = `Target ${fmt(S.t, 0)} psi`;
        CL.svg("path", { d: CL.path(curve.map((v, i) => [sx(PCTS[i]), sy(v)])), style: "fill:none;stroke:var(--ember);stroke-width:2.25;stroke-linejoin:round" }, g);
        curve.forEach((v, i) => CL.svg("circle", { cx: sx(PCTS[i]), cy: sy(v), r: 3.2, style: `fill:${v >= target ? "var(--ember)" : "var(--surface)"};stroke:var(--ember);stroke-width:1.6` }, g));
        const r = Math.min(100, S.r), pv = model.predict(mix(r));
        CL.svg("line", { x1: sx(r), x2: sx(r), y1: sy(pv), y2: sy(y0), style: "stroke:var(--ember);stroke-width:1;opacity:.5" }, g);
        CL.svg("rect", { x: sx(r) - 7, y: sy(pv) - 7, width: 14, height: 14, rx: 2, transform: `rotate(45 ${sx(r)} ${sy(pv)})`, style: "fill:var(--ember);stroke:var(--surface);stroke-width:2.5" }, g);
        CL.svg("text", { x: sx(r) + (r > 80 ? -14 : 14), y: sy(pv) - 12, "text-anchor": r > 80 ? "end" : "start", style: "fill:var(--ink);font:600 12px var(--f-display)" }, g).textContent = `Your mix · ${fmt(pv, 1)}`;
      },
      tip(mx, my, { sx, sy, inv, hl, h }) {
        const i = Math.max(0, Math.min(20, Math.round(inv.x(mx) / 5))), v = curve[i];
        CL.svg("line", { x1: sx(PCTS[i]), x2: sx(PCTS[i]), y1: 0, y2: h, style: "stroke:var(--line-2);stroke-width:1" }, hl);
        CL.svg("circle", { cx: sx(PCTS[i]), cy: sy(v), r: 5.5, style: "fill:var(--ember);stroke:var(--surface);stroke-width:2" }, hl);
        const st = v - half >= target ? ["good", "Low end meets target"] : v >= target ? ["warn", "Prediction meets target"] : ["bad", "Below target"];
        return { x: sx(PCTS[i]), y: sy(v), html: `<b>${PCTS[i]}% RCA</b><div class="row"><span>Predicted</span><span>${fmt(v, 1)} MPa</span></div><div class="row"><span>90% range</span><span>${fmt(Math.max(0, v - half), 1)}–${fmt(v + half, 1)}</span></div><div style="margin-top:4px;color:var(--${st[0]})">${st[1]}</div>` };
      },
    };
    if (curveChart) curveChart.update(opts); else curveChart = CL.chart($("#curve"), opts);
  }

  function highestOk(vals, target) {
    let last = null;
    for (let i = 0; i < vals.length; i++) { if (vals[i] < target) break; last = PCTS[i]; }
    return last;
  }

  function nearest() {
    const K = site.model.inputs, mu = site.model.mean, sd = site.model.std;
    const x = [S.c, S.w, S.r, S.g, S.r === 0 ? 0 : (S.r * S.a) / 100];
    const zx = K.map((k, i) => (x[i] - mu[k]) / sd[k]);
    const scored = train.map((t) => { let d = 0; K.forEach((k, i) => { const z = (t[k] - mu[k]) / sd[k] - zx[i]; d += z * z; }); return [d, t]; });
    scored.sort((a, b) => a[0] - b[0]);
    $("#near tbody").innerHTML = scored.slice(0, 5).map(([, t]) => `<tr>
      <td><b style="font-weight:500;color:var(--ink)">${esc(site.refs[t.study] || t.study)}</b><div class="muted" style="font-size:.8rem">${esc(t.study)} · ${esc(t.mix)}</div></td>
      <td class="n">${fmt(t.cement_kg_m3, 0)}</td><td class="n">${fmt(t.wc, 2)}</td><td class="n">${fmt(t.rca_pct, 0)}</td><td class="n">${fmt(t.age_days, 0)}</td>
      <td class="n">${t.rca_absorption_pct == null ? '<span class="muted">–</span>' : fmt(t.rca_absorption_pct, 1)}</td><td class="n" style="color:var(--ink);font-weight:500">${fmt(t.strength_mpa, 1)}</td></tr>`).join("");
  }

  /* ---------- 02 reuse ---------- */
  // Route thresholds, tests to run and route pictures live in routes.js (shared with the contractor and customer pages).
  const bullets = (s) => String(s || "").split("•").map((x) => x.trim()).filter(Boolean);
  const { ICONS, tally, art } = RT;
  const SEG = RT.SEG;
  /** The page state as the route engine's input. */
  const xNow = () => ({ r: S.r, ty: S.ty, t: S.t, a: S.a, src: S.src, la: S.la, p200: S.p200, cbr: S.cbr, ph: S.ph, fc: S.fc, dl: S.dl, fmt: S.fmt, so4: S.so4 });

  let sel = null, userSel = false, reuseBuilt = false;
  const openChecks = new Set();
  const { RKEYS, NAMES, LONG } = RT;

  function buildReuse() {
    $("#rtabs").innerHTML = RKEYS.map((k) => `<button type="button" role="tab" class="rtile" id="rt-${k}" data-k="${k}" aria-controls="rp-${k}">
      <span class="rt-art">${art(k)}</span><span class="rt-body"></span></button>`).join("");
    $("#rpanels").innerHTML = RKEYS.map((k) => `<section class="rp" role="tabpanel" id="rp-${k}" aria-labelledby="rt-${k}" tabindex="0" hidden>
      <div class="rp-head"><div class="rp-title"></div>
        <button type="button" class="btn ghost sm rp-src" data-k="${k}">${icon("book")}Sources and notes</button></div>
      <div class="rp-grid"><div class="rp-checks"></div><div class="rp-tests"></div></div></section>`).join("");
    $$("#rtabs .rtile").forEach((b, i, all) => {
      b.addEventListener("click", () => pickRoute(b.dataset.k, false));
      b.addEventListener("keydown", (e) => {
        if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
        e.preventDefault();
        const vis = $$("#rtabs .rtile"), j = vis.indexOf(b), n = vis[(j + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : vis.length - 1)) % vis.length];
        pickRoute(n.dataset.k, true);
      });
    });
    $$("#rpanels .rp-src").forEach((b) => b.addEventListener("click", () => openSources(b.dataset.k)));
    $("#rpanels").addEventListener("toggle", (e) => {
      const d = e.target; if (!d.matches || !d.matches("details.chk")) return;
      if (d.open) openChecks.add(d.dataset.id); else openChecks.delete(d.dataset.id);
    }, true);
    $("#rpanels").addEventListener("click", (e) => {
      const b = e.target.closest("[data-goto]"); if (!b) return;
      const inp = $("#" + b.dataset.goto);
      const more = inp.closest("details"); if (more) more.open = true;
      inp.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
      setTimeout(() => { inp.focus({ preventScroll: true }); inp.closest(".test").classList.add("ping"); setTimeout(() => inp.closest(".test").classList.remove("ping"), 1400); }, 350);
    });
    setTimeout(() => $$("#rtabs .rtile").forEach((t) => t.classList.add("played")), 1400);
    reuseBuilt = true;
  }
  function pickRoute(k, focus) {
    if (k === sel) { if (focus) $("#rt-" + k).focus(); return; }
    sel = k; userSel = true;
    showRoute(true);
    if (focus) $("#rt-" + k).focus();
  }
  function showRoute(animate) {
    RKEYS.forEach((k) => {
      const on = k === sel, t = $("#rt-" + k), p = $("#rp-" + k);
      t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
      p.hidden = !on;
      if (on && animate) { p.classList.remove("enter"); void p.offsetWidth; p.classList.add("enter"); }
    });
  }
  let lastR = null;
  function openSources(k) {
    const r = lastR[k], R = Object.fromEntries(routes.map((x) => [x.route, x]))[LONG[k]] || {};
    const list = r.list.map(([id, s, n, , , note]) => `<li class="src-chk ${s}">${icon(ICONS[s])}<div><b>${esc(n)}</b> <span class="cid">${id}</span><br>${esc(note)}</div></li>`).join("");
    CL.drawer.open(LONG[k], "Sources and notes", `
      <p>${esc(r.long)}</p>
      <h4 class="dh">What the specifications say</h4><p>${esc(R.allowed_by_sources || "")}</p>
      <h4 class="dh">Research mark</h4><p>${esc(String(R.draft_mark || "").replace(/^DRAFT:\s*/, ""))}</p>
      <h4 class="dh">Why</h4><ul class="ticks hot">${bullets(R.why).map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
      <h4 class="dh">Every check, in full</h4><ul class="src-list">${list}</ul>
      <p class="muted" style="font-size:.84rem">Codes such as C2 or B3 are the route thresholds. Codes such as RB-02 or EV-08 point to rows in the research evidence workbook.</p>
      <a class="link" href="research.html#thresholds">How the thresholds were set ${icon("arrow")}</a>`);
  }

  function drawRoutes(st, p, hp, hl, target) {
    if (!reuseBuilt) buildReuse();
    const K = RT.evaluate(xNow(), { pred: { p, half } }), psi = fmt(S.t, 0);
    const failC = K.concrete.find((c) => c[1] === "fail");
    const allPass = (l) => l.every((c) => c[1] === "pass" || c[1] === "info");
    const meas = S.fc != null, fcTxt = meas ? fmt(S.fc, 0) + " psi" : "";
    const R = {
      concrete: { list: K.concrete,
        pill: failC ? ["bad", "x", failC[0] === "C1" ? (meas ? "Trial batch below target" : `Not at ${S.r}% RCA`) : "Fails a check"]
          : meas ? (allPass(K.concrete) ? ["good", "check", "Strong candidate"] : K.concrete.some((c) => c[1] === "none") ? ["warn", "alert", "Finish the checks"] : ["warn", "alert", "Check the cautions"])
          : st === "meets" && allPass(K.concrete) ? ["good", "check", "Strong candidate"] : ["warn", "alert", "Trial batch first"],
        text: meas ? (S.fc >= S.t ? `Your trial batch reached ${fcTxt}, at or above ${psi} psi. ${allPass(K.concrete) ? "Every other check passes too." : K.concrete.some((c) => c[1] === "none") ? "Finish the checks below." : "Read the cautions below."}` : `Your trial batch reached ${fcTxt}, below ${psi} psi.${hp != null ? ` The model suggests ${hp}% RCA or less.` : ""}`)
          : st === "meets" ? `Likely to reach ${psi} psi at ${S.r}% RCA. Confirm with a trial batch.`
          : st === "borderline" ? `Meets ${psi} psi on average, but not at the low end. Run a trial batch${hl != null ? `, or use ${hl}% RCA or less` : ""}.`
          : hp != null ? `Below ${psi} psi at ${S.r}% RCA. Use ${hp}% RCA or less to meet it.` : `Misses ${psi} psi even with no RCA. Use a richer mix first.`,
        long: meas ? (S.fc >= S.t ? `Your trial batch reached ${fcTxt} at 28 days, at or above ${psi} psi. A measured result with the actual RCA outranks the prediction. New concrete keeps the most value from the material.` : `Your trial batch reached ${fcTxt} at 28 days, below ${psi} psi.${hp != null ? ` The model suggests ${hp}% RCA or less would meet it.` : ""}`)
          : st === "meets" ? `Likely to reach ${psi} psi at ${S.r}% RCA. New concrete keeps the most value from the material. Confirm with a trial batch.`
          : st === "borderline" ? `The prediction meets ${psi} psi but the low end does not. Test a trial batch${hl != null ? `, or lower the RCA to ${hl}%, where even the low end meets it` : ""}.`
          : hp != null ? `Below ${psi} psi at ${S.r}% RCA. At ${hp}% RCA or less the prediction meets the target.` : `Even with no RCA this mix misses ${psi} psi. A richer mix is needed before RCA is added.` },
      base: { list: K.base,
        pill: K.base.some((c) => c[1] === "fail") ? ["bad", "x", "Fails a check"] : allPass(K.base) ? ["good", "check", "Meets the tested limits"] : ["good", "check", "Potentially suitable"],
        text: "Strength does not decide this route. Road base is judged on aggregate tests: gradation, CBR and abrasion.",
        long: "Concrete strength does not decide this route. Road base is judged on aggregate tests (gradation, CBR, abrasion), with limits from GDOT Section 815. Field studies in Florida found RCA base performing better than limerock." },
      fill: { list: K.fill, pill: K.fill.some((c) => c[1] === "warn") ? ["warn", "alert", "Check the pH"] : ["warn", "info", "Suitable with conditions"],
        text: "Clean concrete, placed to an engineered plan with size and compaction limits.",
        long: "Engineered fill needs clean concrete and an engineered plan with size and compaction limits (Georgia EPD, 2023). Where it sits against a wall, leachate pH should stay within 9.5." },
    };
    lastR = R;
    // Rank: routes with a failed check go last; otherwise keep the value order (concrete, base, fill).
    const order = RKEYS.map((k, i) => ({ k, i, f: R[k].list.some((c) => c[1] === "fail") ? 1 : 0 })).sort((a, b) => a.f - b.f || a.i - b.i).map((x) => x.k);
    if (!userSel || !sel) sel = order[0];
    const first = order[0];
    $("#reuse-intro").textContent = first === "concrete"
      ? (meas ? "Your trial batch meets the target, so new concrete comes first. It keeps the most value." : st === "meets" ? "Your mix is likely to meet the target, so new concrete comes first. It keeps the most value."
        : "New concrete is possible with a trial batch. Road base is the safe fallback.")
      : first === "fill" ? "New concrete and road base each fail a check, so engineered fill comes first."
      : failC && failC[0] === "C1" && meas ? "Your trial batch is below the target, so road base comes first."
      : failC && failC[0] !== "C1" ? `New concrete fails the ${failC[2].toLowerCase()} check, so road base comes first.`
      : `At ${S.r}% RCA this mix is unlikely to reach the target, so road base comes first.`;

    // tiles: reorder only when the ranking changes
    const box = $("#rtabs");
    if (Array.from(box.children).map((c) => c.dataset.k).join() !== order.join()) order.forEach((k) => box.appendChild($("#rt-" + k)));
    order.forEach((k, i) => {
      const o = R[k], t = tally(o.list);
      const sub = [t.pass && `${t.pass} passed`, t.warn && `${t.warn} caution`, t.fail && `${t.fail} failed`, t.none && `${t.none} to test`, !t.pass && !t.warn && !t.fail && t.info && `${t.info} conditions`].filter(Boolean).join(" · ");
      const tile = $("#rt-" + k);
      tile.classList.toggle("best", i === 0);
      tile.querySelector(".rt-body").innerHTML = `
        <span class="rt-rank">${i === 0 ? `${icon("target")}Best fit` : `Option ${i + 1}`}</span>
        <span class="rt-name">${NAMES[k]}</span>
        <span class="pill ${o.pill[0]}">${icon(o.pill[1])}${o.pill[2]}</span>
        <span class="meter" aria-hidden="true">${o.list.map((c) => `<i class="${SEG[c[1]]}"></i>`).join("")}</span>
        <span class="rt-sub">${sub}</span>`;
      tile.setAttribute("aria-label", `${i === 0 ? "Best fit" : "Option " + (i + 1)}: ${LONG[k]}. ${o.pill[2]}. ${sub}`);

      const pan = $("#rp-" + k);
      pan.querySelector(".rp-title").innerHTML = `<div class="rp-eyebrow">${i === 0 ? "Best fit for your result" : "Option " + (i + 1)}</div>
        <h3>${LONG[k]}</h3><p>${esc(o.text)}</p>`;
      const nChecks = o.list.filter((c) => c[1] !== "info").length;
      pan.querySelector(".rp-checks").innerHTML = `<div class="rp-label"><span>Checks</span><span class="muted">${t.pass || 0} of ${nChecks} passed${t.info ? ` · ${t.info} to note` : ""}</span></div>
        ${RT.checkRows(o.list, openChecks)}`;
      const T = RT.todo(k, xNow()), left = T.filter((x) => x.done == null).length, nreq = T.filter((x) => x.done == null && x.need === "req").length;
      pan.querySelector(".rp-tests").innerHTML = `<div class="rp-label"><span>Tests to run</span><span class="muted">${left ? `${nreq} needed${left - nreq ? ` · ${left - nreq} if needed` : ""}` : "All entered"}</span></div>
        <ol class="tl">${T.map((x, j) => `<li class="${x.done != null ? "done" : x.need}">
          <span class="tn">${x.done != null ? icon("check") : j + 1}</span>
          <span class="tt"><b>${esc(x.n)}${x.need === "opt" && x.done == null ? '<em>If needed</em>' : ""}</b><span>${x.done != null ? `Entered: ${esc(x.done)}` : esc(x.why)}</span><code>${esc(x.code)}</code></span>
          ${x.k && x.done == null && document.getElementById(x.k) ? `<button type="button" class="add" data-goto="${x.k}" aria-label="Add ${esc(x.n)} result">Add</button>` : "<span></span>"}</li>`).join("")}</ol>
        <p class="tl-foot">${icon("info")}<span>Enter results under <b>Lab results</b> to tick them off.</span></p>`;
    });
    showRoute(false);
  }

  /* ---------- 03 energy and cost ---------- */
  const E = {};
  function lerp(col, d) { return CL.interp(d, E.km, E[col]); }
  function tie(level, col) {
    const ys = E[col];
    if (level < Math.min(...ys) || level > Math.max(...ys)) return null;
    return CL.interp(level, ys, E.km);
  }
  let chE, chC;
  function versusChart(holder, col, level, unit, fmtv, prev) {
    const ys = E[col], lo = Math.min(...ys, level), hi = Math.max(...ys, level);
    const [y0, y1] = CL.nice(lo - (hi - lo) * 0.08, hi + (hi - lo) * 0.08, 5);
    const be = tie(level, col);
    const opts = {
      height: 250, margin: { l: 46, r: 12 }, label: unit + " by recycling yard distance",
      x: { domain: [5, 100], ticks: [5, 25, 50, 75, 100], title: "Recycling yard to site (km)" },
      y: { domain: [y0, y1], fmt: fmtv, title: unit },
      draw({ g, sx, sy, w }) {
        CL.svg("line", { x1: 0, x2: w, y1: sy(level), y2: sy(level), style: "stroke:var(--stone);stroke-width:2;stroke-dasharray:6 4" }, g);
        CL.svg("path", { d: CL.path(E.km.map((k, i) => [sx(k), sy(ys[i])])), style: "fill:none;stroke:var(--ember);stroke-width:2.5" }, g);
        CL.svg("text", { x: w, y: sy(ys[ys.length - 1]) - 9, "text-anchor": "end", style: "fill:var(--ink-2);font:500 12px var(--f-text)" }, g).textContent = "Recycled";
        // The recycled line rises left to right, so the space below-right of the crossing is clear for labels.
        // The recycled line rises left to right, so above-left and below-right of the crossing are clear.
        if (be != null) {
          CL.svg("circle", { cx: sx(be), cy: sy(level), r: 8, style: "fill:var(--surface);stroke:var(--ink-2);stroke-width:1.5" }, g);
          CL.svg("circle", { cx: sx(be), cy: sy(level), r: 2.5, style: "fill:var(--ink-2)" }, g);
          const early = be < 32;
          CL.svg("text", { x: sx(be) + (early ? 12 : -12), y: sy(level) + (early ? 22 : -13), "text-anchor": early ? "start" : "end",
            style: "fill:var(--ink);font:600 12px var(--f-display)" }, g).textContent = `Break-even ${fmt(be, 1)} km`;
        }
        const yv = lerp(col, S.dy);
        CL.svg("circle", { cx: sx(Math.min(100, S.dy)), cy: sy(yv), r: 6, style: "fill:var(--ember);stroke:var(--surface);stroke-width:2.5" }, g);
      },
      tip(mx, my, { sx, sy, inv, hl, h }) {
        const k = Math.max(5, Math.min(100, Math.round(inv.x(mx)))), v = lerp(col, k);
        CL.svg("line", { x1: sx(k), x2: sx(k), y1: 0, y2: h, style: "stroke:var(--line-2)" }, hl);
        CL.svg("circle", { cx: sx(k), cy: sy(v), r: 5, style: "fill:var(--ember);stroke:var(--surface);stroke-width:2" }, hl);
        return { x: sx(k), y: sy(v), html: `<b>Yard ${k} km</b><div class="row"><span><i class="sw" style="background:var(--ember)"></i>Recycled</span><span>${fmtv(v)}</span></div><div class="row"><span><i class="sw" style="background:var(--stone)"></i>Quarried</span><span>${fmtv(level)}</span></div>` };
      },
    };
    if (prev) { prev.update(opts); return prev; }
    return CL.chart(holder, opts);
  }
  function drawCost() {
    // price basis: Fayette County bids (standard) or the hauler interview prices (comparison)
    E.recycled_cost_usd_t = S.pb === "bhh" ? E.rc_bhh : E.rc_fay;
    E.conventional_cost_usd_t = S.pb === "bhh" ? E.cc_bhh : E.cc_fay;
    const re = lerp("recycled_energy_mj_t", S.dy), rc = lerp("recycled_cost_usd_t", S.dy);
    const ce = lerp("conventional_energy_mj_t", S.dq), cc = lerp("conventional_cost_usd_t", S.dq);
    const q = S.q, win = '<span class="win">lower</span>';
    const side = (name, color, e, c, eWin, cWin, km) => `<div><div class="who"><i style="background:${color}"></i>${name}<span class="muted" style="font-weight:400;font-size:.88rem">· ${km} km away</span></div>
      <div class="rows"><span>Energy per tonne</span><b>${fmt(e, 0)}<small>MJ</small>${eWin ? win : ""}</b>
      <span>Cost per tonne</span><b>${CL.usd(c)}${cWin ? win : ""}</b>
      <span>Energy for ${fmt(q, 0)} t</span><b>${fmt((e * q) / 1000, 1)}<small>GJ</small></b>
      <span>Cost for ${fmt(q, 0)} t</span><b>$${fmt(c * q, 0)}</b></div></div>`;
    const te = tie(ce, "recycled_energy_mj_t"), tc = tie(cc, "recycled_cost_usd_t");
    const clause = (v, lev, col, verb) => (v != null ? `${verb} while the yard is closer than <b>${fmt(v, 1)} km</b>`
      : lev < Math.min(...E[col]) ? `never ${verb}, <b>even with the yard 5 km away</b>` : `${verb} <b>at every yard distance up to 100 km</b>`);
    const dE = (ce - re) * q / 1000, dC = (cc - rc) * q;
    $("#vs").innerHTML = side("Recycled concrete", "var(--ember)", re, rc, re < ce, rc < cc, S.dy) + side("Quarried stone", "var(--stone)", ce, cc, ce < re, cc < rc, S.dq) +
      `<div class="vs-sum">For ${fmt(q, 0)} t, recycled ${dE >= 0 ? "saves" : "uses"} <b>${fmt(Math.abs(dE), 1)} GJ</b> ${dE >= 0 ? "" : "more "}of energy and ${dC >= 0 ? "saves" : "costs"} <b>$${fmt(Math.abs(dC), 0)}</b>${dC >= 0 ? "" : " more"}.
       With the quarry ${S.dq} km away, recycled ${clause(te, ce, "recycled_energy_mj_t", "uses less energy")}, and ${clause(tc, cc, "recycled_cost_usd_t", "costs less")}.</div>`;
    $$(".q-lab").forEach((e) => (e.textContent = `Quarried stone, ${S.dq} km`));
    chE = versusChart($("#ch-energy"), "recycled_energy_mj_t", ce, "MJ per tonne", (v) => fmt(v, 0), chE);
    chC = versusChart($("#ch-cost"), "recycled_cost_usd_t", cc, "$ per tonne", (v) => "$" + fmt(v, 0), chC);
  }
  function drawGeorgia() {
    const g = Object.fromEntries(georgia.map((r) => [r.code, r.value]));
    const diff = (Math.round(g.L12 * 1000) - Math.round(g.L13 * 1000)) / 1000;
    const F = site.fayette, n = F.recycled_gab.filter((v, i) => v <= F.virgin_gab[i]).length;
    $("#georgia").innerHTML = `<div class="card-label">${icon("coin")} Price standard</div>
      <h3>Real Georgia quotes: Fayette County's public bids</h3>
      <p class="muted" style="margin:0 0 10px">In Fayette County's August 2024 bids (RFQ 2449-A, delivered to the county), recycled graded aggregate base had a median of
      <b style="color:var(--ink)">${CL.usd(CL.roundHalfUp(g.L13))}</b> per short ton against <b style="color:var(--ink)">${CL.usd(CL.roundHalfUp(g.L12))}</b> for virgin base,
      so recycled was <b style="color:var(--ink)">${CL.usd(CL.roundHalfUp(diff))}</b> per ton cheaper. ${n} of ${F.recycled_gab.length} bidders priced recycled at or below virgin.
      These are real quotes, so CLAST uses them as its standard. "Hauler interview" shows an Atlanta hauler's spoken prices, where recycled costs more.</p>
      <p class="muted" style="margin:0">Measured road distances from six metro Atlanta job sites: the nearest GDOT-listed RCA yard was a median ${g.L6} km away and the nearest quarry ${g.L7} km.</p>`;
    $("#atlanta").textContent = `Use the Atlanta case (${Math.round(g.L6)} km and ${Math.round(g.L7)} km)`;
    $("#atlanta").addEventListener("click", () => { S.dy = Math.round(g.L6); S.dq = Math.round(g.L7); changed(); CL.toast("Distances set to the metro Atlanta medians."); });
  }

  /* ---------- save as a batch (contractor) ---------- */
  // The current material, lab results and prediction go to the contractor workspace (stored in this browser only).
  function snapshot() { return { p: model.predict(mix(S.r)), half, t: S.t, r: S.r, a: S.a, c: S.c, w: S.w, g: S.g, at: CL.batches.today() }; }
  function mergeTests(old) {
    const out = Object.assign({}, old || {});
    // A result keeps its date, lab and report while its value is unchanged; a new value starts without them.
    const put = (k, v, extra) => {
      if (v == null) { delete out[k]; return; }
      const prev = out[k];
      out[k] = prev && prev.v === v ? Object.assign({}, prev, extra || {}) : Object.assign({ v, date: "", lab: "", report: "" }, extra || {});
    };
    if (S.r > 0) put("abs", S.a);
    TESTS.forEach((k) => put(k, S[k], k === "fc" ? { r: S.r } : null));
    return out;
  }
  function batchBar() {
    const b = batchId && CL.batches.get(batchId);
    $("#batch-bar").innerHTML = b
      ? `<span class="bb-ico">${icon("layers")}</span><div class="bb-t"><b>Batch ${esc(b.id)} is open</b><span>Changes here are saved to the batch only when you update it.</span></div>
         <div class="bb-btns"><button type="button" class="btn sm" id="bb-save">Update batch</button><a class="btn sm ghost" href="contractor.html#${encodeURIComponent(b.id)}">Back to workspace</a></div>`
      : `<span class="bb-ico">${icon("layers")}</span><div class="bb-t"><b>Is this material in your stockpile?</b><span>Save it as a batch, add the tests you have done, and list it for customers.</span></div>
         <div class="bb-btns"><button type="button" class="btn sm" id="bb-save">Save as batch</button><a class="btn sm ghost" href="contractor.html">Contractor workspace</a></div>`;
    $("#bb-save").addEventListener("click", saveBatch);
  }
  function savedView(b, verb) {
    batchId = b.id; writeURL(); batchBar();
    return `<div class="notice good">${icon("check")}<div><b>Batch ${esc(b.id)} ${verb}.</b> Add the dates and labs of your results in the workspace, then list it for customers.</div></div>
      <div class="bb-btns"><a class="btn sm" href="contractor.html#${encodeURIComponent(b.id)}">Open in workspace ${icon("arrow", "arrow")}</a><button type="button" class="btn sm ghost" data-close>Stay here</button></div>`;
  }
  function saveBatch() {
    const B = CL.batches, b = batchId && B.get(batchId);
    if (b) {
      B.save(Object.assign(b, { src: S.src, plan: { t: S.t, r: S.r }, pred: snapshot(), tests: mergeTests(b.tests) }));
      batchBar();
      CL.toast(`Batch ${b.id} updated.`);
      return;
    }
    const prod = S.ty === "coarse" ? "57" : S.ty === "fine" ? "fine" : "gab";
    const n = TESTS.filter((k) => S[k] != null).length + (S.r > 0 ? 1 : 0);
    CL.drawer.open("Save as batch", "Contractor workspace", `
      <form class="bb-form" id="bb-form" novalidate>
        <p>Saves this material, your lab results and the predicted strength as a stockpile batch. In the workspace you can add more tests and list it for customers.</p>
        <label class="field"><span class="label">Lot ID</span><input class="input" id="bb-id" value="${esc(B.nextId())}" maxlength="24" required></label>
        <label class="field"><span class="label">Product</span><select class="input" id="bb-prod">${Object.entries(B.PRODUCTS).map(([k, v]) => `<option value="${k}"${k === prod ? " selected" : ""}>${esc(v.n)}</option>`).join("")}</select></label>
        <div class="grid g2" style="gap:14px">
          <label class="field"><span class="label">Quantity (t)</span><input class="input" id="bb-qty" type="number" min="0" step="10" value="${S.q}"></label>
          <label class="field"><span class="label">Produced on</span><input class="input" id="bb-date" type="date" value="${B.today()}" max="${B.today()}"></label>
        </div>
        <p class="muted" style="font-size:.86rem">Source: <b>${esc(B.SOURCES[S.src])}</b> (from panel E). ${n} ${n === 1 ? "result" : "results"} will be saved. Saved in this browser only.</p>
        <p class="bb-err" id="bb-err" role="alert"></p>
        <button type="submit" class="btn">Save batch</button>
      </form>`);
    const f = $("#bb-form");
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const id = $("#bb-id").value.trim().toUpperCase(), qty = Number($("#bb-qty").value), date = $("#bb-date").value || B.today();
      const err = !id ? "Enter a lot ID." : !/^[A-Z0-9][A-Z0-9-]*$/.test(id) ? "Use letters, numbers and dashes only." : B.get(id) ? `${id} is already used. Pick another lot ID.`
        : !(qty >= 0) ? "Enter the quantity in tonnes." : date > B.today() ? "The date cannot be in the future." : "";
      if (err) { $("#bb-err").textContent = err; return; }
      const nb = B.save({ id, practice: false, yard: "My yard", product: $("#bb-prod").value, src: S.src, qty, produced: date,
        plan: { t: S.t, r: S.r }, pred: snapshot(), tests: mergeTests({}), listed: false, note: "" });
      f.outerHTML = savedView(nb, "saved");
      const c = document.querySelector(".drawer [data-close]"); if (c) c.addEventListener("click", () => CL.drawer.close());
    });
  }

  /* ---------- update everything ---------- */
  function update() {
    if (!model) return;
    const target = S.t / PSI;
    const p = model.predict(mix(S.r));
    const st = status(p, target);
    tween($("#pred"), p);
    $("#pred-psi").textContent = `≈ ${fmt(p * PSI, 0)} psi`;
    $("#pred-label").textContent = `Predicted compressive strength at ${S.g} days`;
    const v = verdictText(st, p, target);
    $("#verdict-pill").innerHTML = `<span class="pill lg ${v.pill[0]}">${icon(v.pill[1])}${v.pill[2]}</span>`;
    $("#verdict").textContent = v.text;
    drawGauge(p, target);
    $("#range-text").innerHTML = `<b>90% range:</b> ${fmt(Math.max(0, p - half), 1)} – ${fmt(p + half, 1)} MPa`;
    $("#range-help").textContent = `On mixes from a new source, measured strength fell within ±${fmt(half, 1)} MPa of the prediction about 9 times in 10.`;
    secondModel(p);
    drivers();
    warnings();
    const curve = PCTS.map((q) => model.predict(mix(q)));
    drawCurve(curve, target);
    const hp = highestOk(curve, target), hl = highestOk(curve.map((x) => x - half), target);
    $("#hp").textContent = hp == null ? "None" : hp + "%";
    $("#hl").textContent = hl == null ? "None" : hl + "%";
    nearest();
    drawRoutes(st, p, hp, hl, target);
    drawCost();
    $("#rnav-v").textContent = fmt(p, 1) + " MPa";
    $("#rnav-live").className = "rnav-live " + v.pill[0];
  }
  // Second model (XGBoost, final Step 3 settings) next to the random forest, so the user sees how far the two agree.
  function secondModel(p) {
    const el = $("#xgb-row");
    if (!xgb) { el.innerHTML = ""; return; }
    const q = xgb.predict(mix(S.r)), h = xgb.meta.half_width, d = Math.abs(q - p);
    el.innerHTML = `<span class="k"><i class="mk"></i>Second model · XGBoost</span><span><span class="v num">${fmt(q, 1)} MPa</span> &nbsp;90% range ${fmt(Math.max(0, q - h), 1)} – ${fmt(q + h, 1)} MPa</span><span>The two models differ by <b class="num">${fmt(d, 1)} MPa</b> for this mix.</span>`;
  }
  // Input drivers (SHAP values of the second model, XGBoost), as in the research; fixed order so rows do not jump.
  function drivers() {
    const card = $("#drivers-card");
    if (!xgb) { card.hidden = true; return; }
    card.hidden = false;
    const s = xgb.shap(mix(S.r)), q = xgb.predict(mix(S.r));
    const load = S.r === 0 ? 0 : (S.r * S.a) / 100;
    const rows = [
      [3, "Curing age", `${fmt(S.g, 0)} days`],
      [1, "Water–cement ratio", fmt(S.w, 2)],
      [0, "Cement", `${fmt(S.c, 0)} kg/m³`],
      [2, "RCA replacement", `${fmt(S.r, 0)}%`],
      [4, "Absorption load", `${fmt(load, 2)} (RCA % × absorption ÷ 100)`],
    ];
    const scale = Math.max(4, ...s.drivers.map(Math.abs));
    const sign = (v) => (v >= 0.05 ? "+" : v <= -0.05 ? "−" : "±") + fmt(Math.abs(v), 1);
    $("#drivers").innerHTML = rows.map(([k, name, val]) => {
      const v = s.drivers[k], w = (Math.abs(v) / scale) * 50;
      const pos = v >= 0 ? `left:50%;width:${w}%` : `left:${50 - w}%;width:${w}%`;
      const say = Math.abs(v) < 0.05 ? `${name} changes the prediction by less than 0.1 MPa` : `${name} ${v >= 0 ? "raises" : "lowers"} the prediction by ${fmt(Math.abs(v), 1)} MPa`;
      return `<div class="drv" role="listitem" title="${say}"><span class="nm">${name}<small>${val}</small></span>
        <span class="track" aria-hidden="true"><i class="bar ${v >= 0 ? "up" : "down"}" style="${pos}"></i></span><span class="val">${sign(v)} MPa</span></div>`;
    }).join("") + `<div class="drv total" role="listitem"><span class="nm">XGBoost prediction<small>average ${fmt(s.average, 1)} MPa + the five inputs</small></span><span></span><span class="val">${fmt(q, 1)} MPa</span></div>`;
    $("#drivers-lede").textContent = `How much each input moves the prediction up or down from the model's average of ${fmt(s.average, 1)} MPa.`;
    $("#drivers-note").textContent = "Worked out from the second model (XGBoost) with SHAP values, the same method as the research. The random forest gives the main prediction above; it is not broken down here.";
  }
  // Glides a number to its new value instead of jumping.
  function tween(el, to) {
    const from = Number(el.dataset.v);
    el.dataset.v = to;
    cancelAnimationFrame(el._raf);
    if (!Number.isFinite(from) || matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = fmt(to, 1); return; }
    const t0 = performance.now(), ms = 320;
    const step = (t) => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e, 1); if (k < 1) el._raf = requestAnimationFrame(step); };
    el._raf = requestAnimationFrame(step);
  }

  /* ---------- start ---------- */
  document.addEventListener("DOMContentLoaded", async () => {
    readURL();
    bind();
    syncInputs();
    $(".results").classList.add("wait");
    try {
      site = await CL.data("site");
      half = site.model.half_width;
      train = CL.objs(site.train);
      routes = CL.objs(site.routes);
      georgia = CL.objs(site.georgia);
      energy = CL.objs(site.energy);
      ["distance_km", "recycled_energy_mj_t", "recycled_cost_usd_t", "conventional_energy_mj_t", "conventional_cost_usd_t"].forEach((c) => (E[c] = energy.map((r) => r[c])));
      E.km = E.distance_km;
      E.rc_fay = E.recycled_cost_usd_t; E.cc_fay = E.conventional_cost_usd_t;
      const alt = CL.objs(site.energy_interview);
      if (alt.some((r, i) => r.distance_km !== E.km[i])) throw new Error("price tables use different distances");
      E.rc_bhh = alt.map((r) => r.recycled_cost_usd_t); E.cc_bhh = alt.map((r) => r.conventional_cost_usd_t);
      drawGeorgia();
      [model, xgb] = await Promise.all([
        CLASTForest.loadForest("model/forest.bin", (f) => ($("#loadbar").style.width = (f * 100).toFixed(0) + "%")),
        CLASTXGB.loadXGB("model/xgb.json").catch(() => null), // the page still works with the forest alone
      ]);
      $("#loading").remove();
      $(".results").classList.remove("wait");
      $(".results").classList.add("ready");
      if (batchId && !CL.batches.get(batchId)) batchId = null;
      update();
      batchBar();
      new ResizeObserver(() => { if (model) drawGauge(model.predict(mix(S.r)), S.t / PSI); }).observe($("#gauge"));
      document.addEventListener("clast:theme", () => update());
      // results nav: highlight the section in view
      const links = $$("#rnav a[href^='#']");
      const spy = new IntersectionObserver((es) => es.forEach((e) => {
        if (e.isIntersecting) links.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + e.target.id));
      }), { rootMargin: "-35% 0px -60% 0px" });
      $$(".res-sec").forEach((s) => spy.observe(s));
      // the live value shows once the result card has scrolled away
      new IntersectionObserver((es) => $("#rnav").classList.toggle("live", !es[0].isIntersecting && es[0].boundingClientRect.top < 0)).observe($("#hero-res"));
    } catch (e) {
      $("#loading").innerHTML = `<div class="notice bad">${icon("alert")}<div><b>The model could not load.</b> ${esc(e.message)}. Open the site through a web server (see README), not as a file.</div></div>`;
    }
  });
})();
