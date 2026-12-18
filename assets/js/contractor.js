/* Contractor workspace: stockpile batches, their lab results, and the reuse each batch qualifies for.
   Results feed the same route checks as Assess (routes.js). Listed batches show on the customer page with their results. */
(function () {
  "use strict";
  const { $, $$, fmt, esc, icon } = CL;
  const RT = CL.routes, B = CL.batches;
  let cur = null, filter = "all", editing = null;
  const LV = { meets: "good", open: "", caution: "warn", fail: "bad" };
  const LVTXT = { meets: "Meets the limits", caution: "Caution", fail: "Fails a check" };

  /* ---------- evaluation helpers ---------- */
  function evalB(b) {
    const x = B.toX(b), pred = B.freshPred(b);
    const R = RT.evaluate(x, { pred: pred ? { p: pred.p, half: pred.half } : null });
    return { x, R, pred };
  }
  const levels = (R) => Object.fromEntries(RT.RKEYS.map((k) => [k, RT.level(R[k])]));
  /** Best route now: the best level first, then the higher-value route. */
  function bestRoute(R) {
    return RT.RKEYS.slice().sort((a, b) => RT.score(R[a]) - RT.score(R[b]) || RT.RKEYS.indexOf(a) - RT.RKEYS.indexOf(b))[0];
  }
  const missing = (k, x) => RT.todo(k, x, { abs: true }).filter((t) => t.done == null && t.need === "req" && !t.project);
  const nResults = (b) => Object.values(b.tests || {}).filter((t) => RT.has(t.v)).length;
  /** Results without a date or lab block listing: a buyer needs to know where each number came from. */
  const unsourced = (b) => Object.keys(b.tests || {}).filter((k) => RT.has(b.tests[k].v) && (!b.tests[k].date || !b.tests[k].lab));
  function lvPill(R, k) {
    const lv = RT.level(R[k]), p = RT.pill(R[k]);
    return `<span class="pill ${LV[lv]}">${icon(p[1])}${esc(p[2])}</span>`;
  }

  /* ---------- summary and list ---------- */
  function renderStats() {
    const all = B.all();
    const listed = all.filter((b) => b.listed), ready = all.filter((b) => { const { R } = evalB(b); return RT.RKEYS.some((k) => RT.level(R[k]) === "meets"); });
    const results = all.reduce((s, b) => s + nResults(b), 0);
    $("#ws-stats").innerHTML = [
      ["Batches", all.length, ""], ["Listed for customers", fmt(listed.reduce((s, b) => s + (b.qty || 0), 0), 0), "t"],
      ["Lab results on file", results, ""], ["Ready for a route", ready.length, `of ${all.length}`]]
      .map(([k, v, u]) => `<div class="metric"><div class="k">${k}</div><div class="v">${v}<small>${u}</small></div></div>`).join("");
  }
  function renderList() {
    const all = B.all();
    $("#bl").innerHTML = all.length ? all.map((b) => {
      const { R } = evalB(b), k = bestRoute(R), lv = RT.level(R[k]);
      return `<button type="button" class="bl-item${b.id === cur ? " on" : ""}" data-id="${esc(b.id)}" aria-current="${b.id === cur}">
        <span class="bl-top"><b>${esc(b.id)}</b>${b.listed ? '<span class="tag live">Listed</span>' : '<span class="tag">Draft</span>'}</span>
        <span class="bl-prod">${esc(B.PRODUCTS[b.product].n)} · ${fmt(b.qty, 0)} t</span>
        <span class="bl-foot"><span class="bl-route ${LV[lv]}"><i></i>${RT.NAMES[k]} · ${lv === "open" ? RT.pill(R[k])[2] : LVTXT[lv]}</span><span class="muted">${nResults(b)} results</span></span>
      </button>`;
    }).join("") : `<p class="muted" style="padding:16px">No batches yet. Add one${CL.ASSESS ? ", or save one from Assess" : ""}.</p>`;
    $$("#bl .bl-item").forEach((el) => el.addEventListener("click", () => select(el.dataset.id, true)));
  }

  /* ---------- batch detail ---------- */
  function renderDetail(flash) {
    const b = B.get(cur), box = $("#ws-detail");
    if (!b) { box.innerHTML = `<div class="card pad empty"><h3>No batch selected</h3><p class="muted">Pick a batch on the left, or add a new one.</p></div>`; return; }
    const { x, R, pred } = evalB(b), uns = unsourced(b);
    const prod = B.PRODUCTS[b.product];
    box.innerHTML = `
      <div class="card bd-head">
        <div class="bd-id">
          <div class="card-label">${esc(b.yard || "My yard")}</div>
          <h2>${esc(b.id)}</h2>
          <div class="bd-meta"><span>${esc(prod.n)}</span><span>${esc(B.SOURCES[b.src])}</span><span>${fmt(b.qty, 0)} t</span><span>Produced ${esc(fdate(b.produced))}</span></div>
          ${b.note ? `<p class="muted bd-note">${esc(b.note)}</p>` : ""}
        </div>
        <div class="bd-side">
          <label class="switch" title="${uns.length ? "Add the date and lab of every result first" : ""}"><input type="checkbox" id="bd-list" ${b.listed ? "checked" : ""} ${!b.listed && uns.length ? "disabled" : ""}><span class="track"></span>${b.listed ? "Listed for customers" : "List for customers"}</label>
          ${!b.listed && uns.length ? `<span class="bd-why">${icon("alert")}Add the date and lab for ${uns.length} ${uns.length === 1 ? "result" : "results"} first</span>` : ""}
          <div class="bd-btns">
            ${CL.ASSESS ? `<a class="btn sm ghost" href="${B.assessURL(b)}">${icon("sliders")}Open in Assess</a>` : ""}
            ${b.listed ? `<a class="btn sm ghost" href="market.html?lot=${encodeURIComponent(b.id)}">${icon("ext")}Customer view</a>` : ""}
            <button type="button" class="icon-btn" id="bd-more" aria-label="Edit details">${icon("edit")}</button>
            <button type="button" class="icon-btn" id="bd-dl" aria-label="Download the batch record">${icon("download")}</button>
          </div>
        </div>
      </div>

      <section class="bd-sec" aria-labelledby="h-ladder">
        <div class="bd-sec-head"><h3 id="h-ladder">Where it can go</h3><span class="muted">Every result you add is checked against the published US limits.</span></div>
        <div class="ladder">${RT.RKEYS.map((k) => ladderRow(k, R, x, flash)).join("")}</div>
      </section>

      <section class="bd-sec plan" aria-labelledby="h-plan">
        <div class="plan-l"><h3 id="h-plan">Concrete plan</h3><span class="muted">Used for the new-concrete checks.</span></div>
        <label class="plan-f"><span>Target</span><input class="numbox" id="pl-t" type="number" min="1000" max="12000" step="250" value="${b.plan.t}"><span class="unit">psi</span></label>
        <label class="plan-f"><span>RCA share</span><input class="numbox" id="pl-r" type="number" min="5" max="100" step="5" value="${b.plan.r}"><span class="unit">%</span></label>
        <div class="plan-p">${planPred(b, pred, x)}</div>
      </section>

      <section class="bd-sec" aria-labelledby="h-tests">
        <div class="bd-sec-head"><h3 id="h-tests">Lab results</h3><span class="muted">${nResults(b)} on file. Click a row to add or change a result.</span></div>
        <div class="seg tfilter" role="group" aria-label="Show tests for">${[["all", "All"], ["concrete", "New concrete"], ["base", "Road base"], ["fill", "Engineered fill"]].map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${filter === v}">${t}</button>`).join("")}</div>
        <div class="trows" id="trows">${testRows(b, R)}</div>
      </section>`;
    bindDetail(b);
  }
  function fdate(d) { return d ? new Date(d + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "–"; }

  function ladderRow(k, R, x, flash) {
    const list = R[k], lv = RT.level(list), miss = missing(k, x), up = flash && flash[k];
    const next = lv === "fail" ? list.filter((c) => c[1] === "fail").map((c) => `${c[2]}: ${c[4] || c[3]}`)
      : miss.map((t) => t.n);
    return `<button type="button" class="lrow ${LV[lv] || "open"}${up ? " " + up : ""}${filter === k ? " on" : ""}" data-k="${k}" aria-pressed="${filter === k}">
      <span class="lr-art">${RT.art(k)}</span>
      <span class="lr-main"><span class="lr-name">${RT.NAMES[k]}</span>${lvPill(R, k)}
        <span class="meter" aria-hidden="true">${list.map((c) => `<i class="${RT.SEG[RT.untested(c) ? "none" : c[1]]}"></i>`).join("")}</span></span>
      <span class="lr-next">${next.length ? `<span class="k">${lv === "fail" ? "Blocked by" : "Next tests"}</span>${next.slice(0, 4).map((n) => `<em>${esc(n)}</em>`).join("")}${next.length > 4 ? `<em>+${next.length - 4}</em>` : ""}`
        : `<span class="k">${lv === "meets" ? "Ready" : "Cautions"}</span><em class="ok">${lv === "meets" ? "Every limit met" : esc(list.filter((c) => c[1] === "warn").map((c) => c[2]).join(", "))}</em>`}</span>
    </button>`;
  }

  function planPred(b, pred, x) {
    if (RT.has(x.fc)) return `${icon("check")}<span><b>Trial batch on file:</b> ${fmt(x.fc, 0)} psi${RT.has(x.fcr) ? ` with ${x.fcr}% RCA` : ""}. It outranks the prediction.</span>`;
    if (pred) return `${icon("info")}<span><b>Predicted ${fmt(pred.p, 1)} MPa</b> (≈ ${fmt(pred.p * RT.PSI, 0)} psi) in Assess on ${esc(fdate(pred.at))}. Confirm with a trial batch.</span>`;
    return CL.ASSESS ? `${icon("info")}<span>No strength yet. <a class="link" href="${B.assessURL(b)}">Predict it in Assess</a>, or add a trial batch result below.</span>`
      : `${icon("info")}<span>No strength yet. Add a 28-day trial batch result below.</span>`;
  }

  /* ---------- lab result rows ---------- */
  const ORDER = ["phys", "str", "clean", "chem", "doc"];
  function testRows(b, R) {
    const T = b.tests || {}, checks = Object.fromEntries(RT.RKEYS.flatMap((k) => R[k].map((c) => [c[0], c])));
    const show = RT.TESTS.filter((t) => (filter === "all" || t.routes.includes(filter)) && (!t.demo || b.src !== "known" || RT.has(T[t.k] && T[t.k].v)));
    return ORDER.map((g) => {
      const rows = show.filter((t) => t.group === g);
      if (!rows.length) return "";
      return `<div class="tgroup"><div class="tg-h">${RT.GROUPS[g]}</div>${rows.map((t) => testRow(b, t, T[t.k], checks)).join("")}</div>`;
    }).join("");
  }
  function testRow(b, t, r, checks) {
    const on = r && RT.has(r.v), fl = on ? B.flags(b, t.k) : [];
    const fed = RT.feedsOf(t, b.src).map((id) => checks[id]).filter(Boolean);
    const worst = fed.some((c) => c[1] === "fail") ? "fail" : fed.some((c) => c[1] === "warn") ? "warn" : on ? "pass" : "none";
    const chips = on ? fed.map((c) => `<span class="fx ${c[1]}" title="${esc(c[2] + ": " + c[5])}">${icon(RT.ICONS[c[1]])}${c[0]}</span>`).join("") : "";
    const open = editing === t.k;
    return `<div class="trow ${worst}${open ? " open" : ""}" data-k="${t.k}">
      <button type="button" class="tr-sum" aria-expanded="${open}">
        <span class="ci">${icon(RT.ICONS[on ? worst : "none"])}</span>
        <span class="tr-n"><b>${esc(t.n)}</b><code>${esc(t.code)}</code></span>
        <span class="tr-v">${on ? `<b>${esc(RT.show(t.k, r.v))}${t.k === "fc" && RT.has(r.r) ? ` <small>at ${r.r}% RCA</small>` : ""}</b>` : '<span class="tr-add">Add result</span>'}</span>
        <span class="tr-m">${on ? `${r.date ? esc(fdate(r.date)) : '<i class="miss">No date</i>'} · ${r.lab ? esc(r.lab) : '<i class="miss">No lab</i>'}${r.report ? ` · <span class="rep">${icon("file")}Report</span>` : ""}` : ""}</span>
        <span class="tr-fx">${chips}${fl.length ? `<span class="fx warn" title="${esc(fl.map((f) => f[1]).join(". "))}">${icon("alert")}</span>` : ""}</span>
      </button>
      ${open ? editor(t, r) : ""}
    </div>`;
  }
  function editor(t, r) {
    r = r || {};
    const val = t.kind === "pick"
      ? `<select class="input" name="v"><option value="">Choose</option>${t.opts.map(([v, n]) => `<option value="${v}"${r.v === v ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>`
      : `<span class="te-num"><input class="input" name="v" type="number" min="${t.min}" max="${t.max}" step="${t.step}" value="${RT.has(r.v) ? r.v : ""}" required><span class="unit">${esc(t.unit)}</span></span>`;
    return `<form class="te" novalidate>
      <div class="te-grid">
        <label><span>Result</span>${val}</label>
        ${t.extra ? `<label><span>${esc(t.extra.n)}</span><span class="te-num"><input class="input" name="x" type="number" min="${t.extra.min}" max="${t.extra.max}" step="${t.extra.step}" value="${RT.has(r.r) ? r.r : ""}"><span class="unit">${esc(t.extra.unit)}</span></span></label>` : ""}
        <label><span>Tested on</span><input class="input" name="date" type="date" max="${B.today()}" value="${esc(r.date || "")}"></label>
        <label><span>Lab</span><input class="input" name="lab" type="text" maxlength="80" placeholder="Lab name" value="${esc(r.lab || "")}"></label>
        <label class="te-file"><span>Report</span><input class="input" name="report" type="file" accept=".pdf,.png,.jpg,.jpeg"><small>${r.report ? `On file: ${esc(r.report)}` : "PDF or photo. Only the file name is kept."}</small></label>
      </div>
      <p class="te-err" role="alert"></p>
      <div class="te-btns"><button type="submit" class="btn sm">Save result</button><button type="button" class="btn sm ghost" data-cancel>Cancel</button>
        ${RT.has(r.v) ? '<button type="button" class="te-del" data-del>Remove result</button>' : ""}</div>
    </form>`;
  }

  /* ---------- actions ---------- */
  function commit(b, change, label) {
    const before = levels(evalB(b).R);
    change(b);
    B.save(b);
    const after = levels(evalB(b).R), flash = {}, msgs = [];
    RT.RKEYS.forEach((k) => {
      if (after[k] === before[k]) return;
      const better = RT.RANK[after[k]] < RT.RANK[before[k]];
      flash[k] = better ? "up" : "down";
      const { R } = evalB(b);
      msgs.push(`${RT.NAMES[k]}: ${after[k] === "open" ? RT.pill(R[k])[2] : after[k] === "meets" ? "now meets the limits" : after[k] === "fail" ? "fails " + R[k].find((c) => c[1] === "fail")[2] : "caution on " + R[k].find((c) => c[1] === "warn")[2]}`);
    });
    if (b.listed && unsourced(b).length) { b.listed = false; B.save(b); msgs.push("Unlisted until every result has a date and lab"); }
    renderStats(); renderList(); renderDetail(flash);
    CL.toast(msgs.length ? msgs.join(" · ") : label);
  }
  function bindDetail(b) {
    $("#bd-list").addEventListener("change", (e) => commit(b, (o) => { o.listed = e.target.checked; }, e.target.checked ? `${b.id} is listed. Customers can see its results.` : `${b.id} is no longer listed.`));
    $("#bd-more").addEventListener("click", () => batchForm(b));
    $("#bd-dl").addEventListener("click", () => download(b));
    $$(".lrow").forEach((el) => el.addEventListener("click", () => { filter = filter === el.dataset.k ? "all" : el.dataset.k; editing = null; renderDetail(); $("#h-tests").scrollIntoView({ behavior: smooth(), block: "start" }); }));
    $$(".tfilter button").forEach((el) => el.addEventListener("click", () => { filter = el.dataset.v; editing = null; renderDetail(); }));
    const plan = () => {
      const t = Number($("#pl-t").value), r = Number($("#pl-r").value);
      if (!(t >= 1000 && t <= 12000) || !(r >= 5 && r <= 100)) return;
      if (t === b.plan.t && r === b.plan.r) return;
      commit(b, (o) => { o.plan = { t, r }; }, "Concrete plan updated.");
    };
    ["#pl-t", "#pl-r"].forEach((s) => $(s).addEventListener("change", plan));
    $$(".trow .tr-sum").forEach((el) => el.addEventListener("click", () => {
      const k = el.closest(".trow").dataset.k;
      editing = editing === k ? null : k; renderDetail();
      if (editing) { const f = $(`.trow[data-k="${k}"] .te [name=v]`); if (f) f.focus(); }
    }));
    const f = $(".te");
    if (f) {
      const k = f.closest(".trow").dataset.k, t = RT.TEST[k];
      let report = (b.tests[k] || {}).report || "";
      f.report.addEventListener("change", () => { const file = f.report.files[0]; report = file ? file.name : report; });
      f.querySelector("[data-cancel]").addEventListener("click", () => { editing = null; renderDetail(); });
      const del = f.querySelector("[data-del]");
      if (del) del.addEventListener("click", () => { editing = null; commit(b, (o) => { delete o.tests[k]; }, `${t.n} removed.`); });
      f.addEventListener("submit", (e) => {
        e.preventDefault();
        const raw = f.v.value, err = (m) => { f.querySelector(".te-err").textContent = m; };
        let v;
        if (t.kind === "pick") { if (!raw) return err("Choose a result."); v = raw; }
        else { v = Number(raw); if (raw === "" || !Number.isFinite(v)) return err("Enter the result as a number."); if (v < t.min || v > t.max) return err(`Enter a value from ${fmt(t.min, 0)} to ${fmt(t.max, 0)} ${t.unit}.`); }
        const date = f.date.value;
        if (date && date > B.today()) return err("The test date cannot be in the future.");
        const rec = { v, date, lab: f.lab.value.trim(), report };
        if (t.extra) { const xv = f.x.value === "" ? null : Number(f.x.value); if (xv != null && !(xv >= t.extra.min && xv <= t.extra.max)) return err(`Enter the RCA share from ${t.extra.min} to ${t.extra.max}%.`); rec.r = xv; }
        editing = null;
        commit(b, (o) => { o.tests = o.tests || {}; o.tests[k] = rec; }, `${t.n} saved.`);
      });
    }
  }
  const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

  function batchForm(b) {
    const isNew = !b, d = b || { id: B.nextId(), product: "gab", src: "unsure", qty: 0, produced: B.today(), note: "" };
    CL.drawer.open(isNew ? "New batch" : `Edit ${d.id}`, "Contractor workspace", `
      <form class="bf" id="bf" novalidate>
        <label class="field"><span class="label">Lot ID</span><input class="input" name="lot" value="${esc(d.id)}" maxlength="24" ${isNew ? "" : "readonly"}></label>
        <label class="field"><span class="label">Product</span><select class="input" name="product">${Object.entries(B.PRODUCTS).map(([k, v]) => `<option value="${k}"${k === d.product ? " selected" : ""}>${esc(v.n)}</option>`).join("")}</select></label>
        <div class="field"><span class="label" id="bf-src-l">Where the concrete came from</span>
          <div class="seg" role="group" aria-labelledby="bf-src-l" id="bf-src">${Object.entries(B.SOURCES).map(([k, v]) => `<button type="button" data-v="${k}" aria-pressed="${k === d.src}">${esc(v)}</button>`).join("")}</div>
          <div class="hint">GDOT calls pavement or structural concrete a known source. Demolition material has extra rules for road base.</div></div>
        <div class="grid g2" style="gap:14px">
          <label class="field"><span class="label">Quantity (t)</span><input class="input" name="qty" type="number" min="0" step="10" value="${d.qty}"></label>
          <label class="field"><span class="label">Produced on</span><input class="input" name="produced" type="date" max="${B.today()}" value="${esc(d.produced)}"></label>
        </div>
        <label class="field"><span class="label">Note for buyers</span><textarea class="input" name="note" maxlength="240" placeholder="e.g. Crushed from a city street rebuild, washed">${esc(d.note || "")}</textarea></label>
        <p class="bb-err" id="bf-err" role="alert"></p>
        <div class="bf-btns"><button type="submit" class="btn">${isNew ? "Add batch" : "Save details"}</button>${isNew ? "" : '<button type="button" class="te-del" id="bf-del">Delete batch</button>'}</div>
      </form>`);
    const f = $("#bf");
    let src = d.src;
    $$("#bf-src button").forEach((el) => el.addEventListener("click", () => { src = el.dataset.v; $$("#bf-src button").forEach((o) => o.setAttribute("aria-pressed", o === el)); }));
    const del = $("#bf-del");
    if (del) del.addEventListener("click", () => {
      if (del.dataset.armed) { B.remove(d.id); CL.drawer.close(); cur = (B.all()[0] || {}).id || null; history.replaceState(null, "", cur ? "#" + cur : location.pathname); renderAll(); CL.toast(`${d.id} deleted.`); return; }
      del.dataset.armed = "1"; del.textContent = "Click again to delete for good";
    });
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const id = f.lot.value.trim().toUpperCase(), qty = Number(f.qty.value), produced = f.produced.value;
      const err = !id ? "Enter a lot ID." : !/^[A-Z0-9][A-Z0-9-]*$/.test(id) ? "Use letters, numbers and dashes only." : isNew && B.get(id) ? `${id} is already used.`
        : !(qty >= 0) ? "Enter the quantity in tonnes." : !produced ? "Enter the date the lot was produced." : produced > B.today() ? "The date cannot be in the future." : "";
      if (err) { $("#bf-err").textContent = err; return; }
      const fields = { product: f.product.value, src, qty, produced, note: f.note.value.trim() };
      CL.drawer.close();
      if (isNew) {
        B.save(Object.assign({ id, practice: false, yard: "My yard", plan: { t: 4000, r: 50 }, tests: {}, listed: false }, fields));
        select(id, false); renderStats(); CL.toast(`${id} added. Add the lab results you have.`);
      } else commit(b, (o) => Object.assign(o, fields), "Details saved.");
    });
  }

  function download(b) {
    const { R } = evalB(b), out = {
      lot: b.id, product: B.PRODUCTS[b.product].n, source: B.SOURCES[b.src], quantity_t: b.qty, produced: b.produced, listed: b.listed,
      concrete_plan: { target_psi: b.plan.t, rca_pct: b.plan.r },
      results: Object.fromEntries(Object.entries(b.tests || {}).map(([k, r]) => [RT.TEST[k].n, { value: RT.show(k, r.v), method: RT.TEST[k].code, tested_on: r.date || null, lab: r.lab || null, report_file: r.report || null, ...(k === "fc" ? { rca_pct: r.r } : {}) }])),
      routes: Object.fromEntries(RT.RKEYS.map((k) => [RT.LONG[k], { status: RT.pill(R[k])[2], checks: R[k].map(([id, s, n, v, lim]) => ({ id, check: n, status: s, value: v, limit: lim })) }])),
      note: "Results compared with published US limits by CLAST.",
      practice_data: !!b.practice,
    };
    CL.save(JSON.stringify(out, null, 2), `${b.id}_batch_record.json`, "application/json");
  }

  function select(id, push) {
    cur = id; editing = null; filter = "all";
    if (push) history.replaceState(null, "", "#" + encodeURIComponent(id));
    renderList(); renderDetail();
    if (push && matchMedia("(max-width: 980px)").matches) $("#ws-detail").scrollIntoView({ behavior: smooth(), block: "start" });
  }
  function renderAll() { renderStats(); renderList(); renderDetail(); }

  document.addEventListener("DOMContentLoaded", () => {
    const h = decodeURIComponent(location.hash.slice(1));
    cur = B.get(h) ? h : (B.all()[0] || {}).id || null;
    renderAll();
    if (!B.persistent) $("#store-note").textContent = "This browser is blocking storage, so changes last only until you leave the page.";
    $("#bl-new").addEventListener("click", () => batchForm(null));
    $("#ws-reset").addEventListener("click", (e) => {
      const btn = e.currentTarget;
      if (!btn.dataset.armed) { btn.dataset.armed = "1"; btn.textContent = "Click again to restore"; return; }
      B.reset(); cur = B.all()[0].id; btn.removeAttribute("data-armed"); btn.textContent = "Restore practice batches"; renderAll(); CL.toast("Practice batches restored. Your own batches were removed.");
    });
    window.addEventListener("hashchange", () => { const id = decodeURIComponent(location.hash.slice(1)); if (B.get(id) && id !== cur) select(id, false); });
    window.addEventListener("storage", (e) => { if (e.key && e.key.indexOf("clast-batches") === 0) { B.refresh(); if (!B.get(cur)) cur = (B.all()[0] || {}).id || null; renderAll(); } });
  });
})();
