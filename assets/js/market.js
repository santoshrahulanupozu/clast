/* Customer page: the buyer says what the aggregate is for; listed batches are ranked by the route checks for that use,
   and each one opens a test passport with the results, who tested them and what is still missing. */
(function () {
  "use strict";
  const { $, $$, fmt, esc, icon } = CL;
  const RT = CL.routes, B = CL.batches;
  const S = { use: "base", t: 4000, r: 30, q: 500, site: { pipe: false, sulf: false } };
  const SITE = {
    concrete: [],
    base: [["pipe", "Metal pipe or underdrains nearby", "High-pH leachate harms aluminum and galvanized pipe."], ["sulf", "High-sulfate soil", "No unbound RCA base on high-sulfate soils."]],
    fill: [],
  };
  const LV = { meets: "good", open: "", caution: "warn", fail: "bad" };

  function readURL() {
    const p = new URLSearchParams(location.search);
    if (["base", "concrete", "fill"].includes(p.get("use"))) S.use = p.get("use");
    ["t", "r", "q"].forEach((k) => { const v = Number(p.get(k)); if (p.has(k) && Number.isFinite(v) && v >= 0) S[k] = v; });
    return p.get("lot");
  }
  function writeURL() {
    const p = new URLSearchParams();
    if (S.use !== "base") p.set("use", S.use);
    if (S.use === "concrete") { p.set("t", S.t); p.set("r", S.r); }
    if (S.q !== 500) p.set("q", S.q);
    history.replaceState(null, "", location.pathname + (p.toString() ? "?" + p : ""));
  }

  /* ---------- evaluate one batch for this buyer ---------- */
  function evalFor(b) {
    const x = B.toX(b, S.use === "concrete" ? { t: S.t, r: S.r } : {});
    const site = {}; SITE[S.use].forEach(([k]) => (site[k] = S.site[k]));
    const list = RT.evaluate(x, { site })[S.use];
    const T = RT.todo(S.use, x, { abs: true }).filter((t) => !t.project);
    const req = T.filter((t) => t.need === "req"), reqDone = req.filter((t) => t.done != null).length;
    const reports = Object.values(b.tests || {}).filter((r) => RT.has(r.v) && r.report).length;
    return { b, x, list, lv: RT.level(list), pill: RT.pill(list), T, req, reqDone, reports };
  }

  function ring(done, total) {
    const C = 2 * Math.PI * 21, f = total ? done / total : 0, col = f === 1 ? "var(--good)" : "var(--ember)";
    return `<span class="ring" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="21" style="fill:none;stroke:var(--line);stroke-width:4.5"/>
      <circle cx="26" cy="26" r="21" style="fill:none;stroke:${col};stroke-width:4.5;stroke-linecap:round;stroke-dasharray:${(C * f).toFixed(1)} ${C.toFixed(1)};transition:stroke-dasharray .4s"/></svg><b>${done}/${total}</b></span>`;
  }

  function card(e, i) {
    const { b, list, lv, pill, req, reqDone, reports } = e;
    const prod = B.PRODUCTS[b.product], cover = S.q > 0 ? Math.min(1, b.qty / S.q) : 1;
    const kv = list.filter((c) => !RT.untested(c) && c[1] !== "info").map((c) => `<span class="${c[1]}" title="${esc(c[5])}">${esc(c[2])} <b>${esc(c[3])}</b></span>`).join("");
    const noStrength = S.use === "concrete" && !RT.has(e.x.fc);
    return `<article class="card mcard${i === 0 && lv !== "fail" ? " top" : ""}" style="animation-delay:${Math.min(i, 6) * 45}ms">
      <div class="mc-art">${RT.art(S.use)}</div>
      <div class="mc-main">
        <div class="mc-top"><h3>${esc(b.id)}</h3><span class="pill ${LV[lv]}">${icon(pill[1])}${esc(pill[2])}</span>${b.practice ? '<span class="tag">Practice data</span>' : ""}</div>
        <div class="mc-sub">${esc(prod.n)} · ${esc(B.SOURCES[b.src])} · ${esc(b.yard || "Yard")}</div>
        ${kv ? `<div class="mc-kv">${kv}</div>` : '<div class="mc-sub">No results yet for this use.</div>'}
        <div class="mc-sub">${fmt(b.qty, 0)} t available${S.q > 0 ? ` · ${cover >= 1 ? `covers your ${fmt(S.q, 0)} t` : `${Math.round(cover * 100)}% of your ${fmt(S.q, 0)} t`}` : ""}</div>
        ${S.q > 0 ? `<div class="qty-bar${cover >= 1 ? " ok" : ""}" aria-hidden="true"><i style="width:${(cover * 100).toFixed(0)}%"></i></div>` : ""}
      </div>
      <div class="mc-side">
        <div class="pp">${ring(reqDone, req.length)}<span class="pp-t"><b>Tests on file</b>${reqDone} of ${req.length} required${reports ? ` · ${reports} ${reports === 1 ? "report" : "reports"}` : ""}</span></div>
        <div class="mc-btns">
          <button type="button" class="btn sm ink" data-pass="${esc(b.id)}">${icon("shield")}Test passport</button>
          ${noStrength && CL.ASSESS ? `<a class="btn sm ghost" href="${B.assessURL(b, { t: S.t, r: S.r })}">${icon("sliders")}Check my mix</a>` : `<button type="button" class="btn sm ghost" data-ask="${esc(b.id)}">Ask the yard</button>`}
        </div>
      </div>
    </article>`;
  }

  function render() {
    const listed = B.all().filter((b) => b.listed).map(evalFor);
    listed.sort((a, b) => RT.score(a.list) - RT.score(b.list) || (b.reqDone / (b.req.length || 1)) - (a.reqDone / (a.req.length || 1)) || b.reports - a.reports || b.b.qty - a.b.qty);
    const fit = listed.filter((e) => e.lv !== "fail"), unfit = listed.filter((e) => e.lv === "fail");
    const meets = fit.filter((e) => e.lv === "meets").length;
    $("#res-sum").textContent = listed.length
      ? `${fit.length} of ${listed.length} listed ${listed.length === 1 ? "batch" : "batches"} can be used for ${RT.NAMES[S.use].toLowerCase()}${meets ? ` · ${meets} ${meets === 1 ? "meets" : "meet"} every limit` : ""}`
      : "";
    $("#mlist").innerHTML = fit.length ? fit.map(card).join("")
      : `<div class="card none-yet"><h3>No listed batch fits yet</h3><p class="muted">${listed.length ? "Every listed batch fails a limit for this use. See them below, or try another use." : "No batches are listed. In the contractor view, list a batch to see it here."}</p>
         <a class="btn sm ghost" href="contractor.html">Open the contractor view</a></div>`;
    $("#unfit").innerHTML = unfit.length ? `<details class="unfit"><summary>${icon("x")}Not suitable for ${RT.NAMES[S.use].toLowerCase()} (${unfit.length})</summary><div class="mlist">${unfit.map(card).join("")}</div></details>` : "";
    $$("[data-pass]").forEach((el) => el.addEventListener("click", () => passport(el.dataset.pass)));
    $$("[data-ask]").forEach((el) => el.addEventListener("click", () => ask(el.dataset.ask)));
  }

  /* ---------- the test passport ---------- */
  function fdate(d) { return d ? new Date(d + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""; }
  function evidence(b, k) {
    const r = b.tests[k], t = RT.TEST[k];
    return `<div class="ev"><span>${esc(t.short || t.n)}: ${esc(RT.show(k, r.v))}${k === "fc" && RT.has(r.r) ? ` with ${r.r}% RCA` : ""}</span><span>${esc(t.code)}</span>
      ${r.date ? `<span>Tested ${esc(fdate(r.date))}</span>` : '<span class="miss">No test date</span>'}${r.lab ? `<span>${esc(r.lab)}</span>` : '<span class="miss">No lab named</span>'}
      ${r.report ? `<span class="rep">${icon("file")}Report on file</span>` : ""}${b.produced && r.date && r.date < b.produced ? '<span class="miss">Tested before this lot was produced</span>' : ""}</div>`;
  }
  function passport(id) {
    const b = B.get(id);
    if (!b || !b.listed) { CL.toast("That batch is not listed."); return; }
    const e = evalFor(b), T = b.tests || {};
    const fedBy = (cid) => RT.TESTS.filter((t) => RT.feedsOf(t, b.src).includes(cid) && T[t.k] && RT.has(T[t.k].v)).map((t) => t.k);
    const inChecks = new Set(e.list.flatMap((c) => fedBy(c[0])));
    const others = RT.TESTS.filter((t) => T[t.k] && RT.has(T[t.k].v) && !inChecks.has(t.k) && t.routes.includes(S.use));
    const left = e.T.filter((t) => t.done == null);
    const proj = RT.todo(S.use, e.x, { abs: true }).filter((t) => t.project);
    CL.drawer.open(b.id, "Test passport · " + RT.LONG[S.use], `
      <div class="passport-head">${CL.markSVG({ size: 30, cls: "mk" })}<span class="pp-t"><b>${esc(B.PRODUCTS[b.product].n)}</b>${esc(b.yard || "")} · ${esc(B.SOURCES[b.src])} · ${fmt(b.qty, 0)} t · produced ${esc(fdate(b.produced))}</span></div>
      <p><span class="pill ${LV[e.lv]}">${icon(e.pill[1])}${esc(e.pill[2])}</span> <span class="muted" style="font-size:.88rem;margin-left:6px">${e.reqDone} of ${e.req.length} required tests on file</span></p>
      ${b.note ? `<p class="muted" style="font-size:.9rem">${esc(b.note)}</p>` : ""}
      <h4 class="dh2">Checks for ${esc(RT.NAMES[S.use].toLowerCase())}</h4>
      ${RT.checkRows(e.list, new Set(e.list.filter((c) => c[1] === "fail" || c[1] === "warn").map((c) => c[0])), (cid) => fedBy(cid).map((k) => evidence(b, k)).join(""))}
      ${others.length ? `<h4 class="dh2">Other results on file</h4><div class="other">${others.map((t) => evidence(b, t.k)).join("")}</div>` : ""}
      ${left.length ? `<h4 class="dh2">Still to ask for</h4><ul class="ticks hot ask">${left.map((t) => `<li>${esc(t.n)}${t.need === "opt" ? ' <span class="muted">(if needed)</span>' : ""}<code>${esc(t.code)}</code></li>`).join("")}</ul>` : ""}
      ${proj.length ? `<h4 class="dh2">For your project</h4><ul class="ticks ask">${proj.map((t) => `<li>${esc(t.n)}: ${esc(t.why.toLowerCase())}<code>${esc(t.code)}</code></li>`).join("")}</ul>` : ""}
      <div class="dr-btns"><button type="button" class="btn sm" id="pp-ask">Ask the yard</button><button type="button" class="btn sm ghost" id="pp-dl">${icon("download")}Download passport</button>
        ${S.use === "concrete" && CL.ASSESS ? `<a class="btn sm ghost" href="${B.assessURL(b, { t: S.t, r: S.r })}">${icon("sliders")}Check my mix in Assess</a>` : ""}</div>`);
    $("#pp-ask").addEventListener("click", () => ask(b.id));
    $("#pp-dl").addEventListener("click", () => {
      const out = { lot: b.id, product: B.PRODUCTS[b.product].n, supplier: b.yard, source: B.SOURCES[b.src], quantity_t: b.qty, produced: b.produced,
        checked_for: RT.LONG[S.use], status: e.pill[2], checks: e.list.map(([cid, s, n, v, lim, note]) => ({ id: cid, check: n, status: s, value: v, limit: lim, note })),
        results: Object.fromEntries(Object.entries(T).filter(([, r]) => RT.has(r.v)).map(([k, r]) => [RT.TEST[k].n, { value: RT.show(k, r.v), method: RT.TEST[k].code, tested_on: r.date || null, lab: r.lab || null, report_file: r.report || null }])),
        still_to_ask_for: left.map((t) => t.n), note: "Results compared with published US limits by CLAST.", practice_data: !!b.practice };
      CL.save(JSON.stringify(out, null, 2), `${b.id}_test_passport.json`, "application/json");
    });
  }
  function ask(id) {
    CL.toast(`Inquiry ready: ${fmt(S.q, 0)} t of ${id}.`);
  }

  /* ---------- inputs ---------- */
  function sync() {
    $$("#use button").forEach((el) => el.setAttribute("aria-pressed", el.dataset.v === S.use));
    $$(".conc").forEach((el) => (el.hidden = S.use !== "concrete"));
    if (document.activeElement !== $("#n-t")) $("#n-t").value = S.t;
    if (document.activeElement !== $("#n-r")) $("#n-r").value = S.r;
    if (document.activeElement !== $("#n-q")) $("#n-q").value = S.q;
    $("#site").innerHTML = SITE[S.use].map(([k, n]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${!!S.site[k]}">${S.site[k] ? icon("check") : icon("plus")}${esc(n)}</button>`).join("");
    $("#site-hint").textContent = SITE[S.use].map((s) => s[2]).join(" ");
    $(".need-site").hidden = !SITE[S.use].length;
    $$("#site .chip").forEach((el) => el.addEventListener("click", () => { S.site[el.dataset.k] = !S.site[el.dataset.k]; changed(); }));
  }
  function changed() { sync(); writeURL(); render(); }

  /* ---------- the yard's stock (practice truck-scale data) ---------- */
  async function yard() {
    const site = await CL.data("site");
    const inv = CL.objs(site.inventory), last = inv[inv.length - 1];
    $("#asof").textContent = `Stock as of ${new Date(last.week_end + "T12:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}: ${fmt(last.processed_stock_t, 0)} t processed, ${fmt(last.raw_stock_t, 0)} t raw concrete waiting (practice data).`;
    const ys = inv.map((r) => r.processed_stock_t), lo = Math.min(...ys), hi = Math.max(...ys);
    const [y0, y1] = CL.nice(lo - 200, hi + 200, 3);
    CL.chart($("#spark"), {
      height: 130, margin: { t: 10, r: 6, b: 22, l: 44 }, label: "Recycled aggregate stockpile by week",
      x: { domain: [0, inv.length - 1], ticks: [0, 6, 12], fmt: (i) => new Date(inv[i].week_end + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) },
      y: { domain: [y0, y1], n: 3, fmt: (v) => fmt(v / 1000, 1) + "k" },
      draw({ g, sx, sy, h }) {
        const p = ys.map((v, i) => [sx(i), sy(v)]);
        CL.svg("path", { d: CL.path(p) + `L${sx(ys.length - 1)},${h}L0,${h}Z`, style: "fill:var(--ember);opacity:.1" }, g);
        CL.svg("path", { d: CL.path(p), style: "fill:none;stroke:var(--ember);stroke-width:2" }, g);
        CL.svg("circle", { cx: sx(ys.length - 1), cy: sy(ys[ys.length - 1]), r: 4, style: "fill:var(--ember);stroke:var(--surface);stroke-width:2" }, g);
      },
      tip(mx, my, { sx, sy, inv: iv, hl }) {
        const i = Math.max(0, Math.min(ys.length - 1, Math.round(iv.x(mx))));
        CL.svg("circle", { cx: sx(i), cy: sy(ys[i]), r: 4.5, style: "fill:var(--ember);stroke:var(--surface);stroke-width:2" }, hl);
        return { x: sx(i), y: sy(ys[i]), html: `<b>Week ending ${esc(inv[i].week_end)}</b><div class="row"><span>In stock</span><span>${fmt(ys[i], 0)} t</span></div>` };
      },
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const lot = readURL();
    $$("#use button").forEach((el) => el.addEventListener("click", () => { S.use = el.dataset.v; changed(); }));
    const num = (id, k, lo, hi) => $(id).addEventListener("input", (e) => { const v = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(v) && v >= lo && v <= hi) { S[k] = v; writeURL(); render(); } });
    num("#n-t", "t", 1000, 12000); num("#n-r", "r", 5, 100); num("#n-q", "q", 0, 1e7);
    ["#n-t", "#n-r", "#n-q"].forEach((s) => $(s).addEventListener("blur", sync));
    sync(); render();
    yard().catch(() => { $("#spark").innerHTML = '<p class="muted">Stock chart unavailable (open the site through its web server).</p>'; });
    if (lot) passport(lot);
    window.addEventListener("storage", (e) => { if (e.key && e.key.indexOf("clast-batches") === 0) { B.refresh(); render(); } });
  });
})();
