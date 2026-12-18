/* Research page: model accuracy, test results explorer, studies, practice yard data. */
(function () {
  "use strict";
  const { $, $$, fmt, esc, icon } = CL;
  let site, recs = null, studies = null, studyById = {};

  /* ---------------- model ---------------- */
  function model() {
    const m = site.model;
    $("#model-facts").innerHTML = [
      ["Model", "Random forest", `${m.trees} trees, seed ${m.seed}`],
      ["Inputs", "5", "cement, w/c, RCA %, age, absorption"],
      ["Learned from", fmt(m.rows, 0), `strength results, ${m.mixes} mixes, ${m.studies} studies`],
      ["90% range", "±" + fmt(m.half_width, 1) + " MPa", `on studies it never saw (${fmt(m.coverage, 0)}% inside)`],
    ].map(([k, v, s]) => `<div class="card metric"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`).join("");

    const sc = CL.objs(site.scores);
    const tests = [["Leave one study out", "New study (main test)"], ["Mix-grouped 5-fold", "Mix-grouped"], ["Random 5-fold (rows)", "Random split"]];
    const models = [["Random forest", "var(--ember)"], ["XGBoost", "var(--sand)"], ["Linear regression", "var(--stone)"]];
    $("#acc-legend").innerHTML = models.map(([n, c]) => `<span><i class="dot" style="background:${c}"></i>${n}${n === "Random forest" ? " (used)" : ""}</span>`).join("");
    const get = (t, mo) => sc.find((r) => r.Validation === t && r.Model === mo);
    const rowH = 3 * 14 + 2 * 3 + 26;
    CL.chart($("#acc-chart"), {
      height: tests.length * rowH + 40, margin: { t: 8, r: 46, b: 32, l: 150 }, label: "Mean absolute error by validation test and model",
      x: { domain: [0, 8], ticks: [0, 2, 4, 6, 8], title: "MPa" }, y: { domain: [0, 1], ticks: [] },
      draw({ g, sx }) {
        tests.forEach(([t, lab], i) => {
          const y0 = 4 + i * rowH;
          CL.svg("text", { x: -14, y: y0 + 24, "text-anchor": "end", style: `fill:var(--ink-2);font:${i === 0 ? 600 : 400} 12.5px var(--f-text)` }, g).textContent = lab;
          models.forEach(([mo, c], j) => {
            const r = get(t, mo), y = y0 + j * 17, w = sx(r.MAE);
            CL.svg("path", { d: `M0,${y}H${w - 3}a3,3 0 0 1 3,3v8a3,3 0 0 1-3,3H0Z`, style: `fill:${c}` }, g);
            CL.svg("text", { x: w + 6, y: y + 11, style: `fill:var(--ink-2);font:${mo === "Random forest" ? 600 : 400} 11.5px var(--f-mono)` }, g).textContent = fmt(r.MAE, 1);
          });
        });
      },
      tip(mx, my) {
        const i = Math.floor((my - 4) / rowH), j = Math.floor(((my - 4) % rowH) / 17);
        if (i < 0 || i >= tests.length || j < 0 || j > 2) return null;
        const r = get(tests[i][0], models[j][0]);
        return { x: mx, y: my, html: `<b>${esc(models[j][0])}</b><div class="muted">${esc(tests[i][1])}</div><div class="row"><span>Error</span><span>${fmt(r.MAE, 2)} MPa</span></div><div class="row"><span>R²</span><span>${fmt(r.R2, 2)}</span></div>` };
      },
    });
    const L = Object.fromEntries(tests);
    $("#scores tbody").innerHTML = sc.map((r) => `<tr${r.Model === "Random forest" ? ' style="font-weight:500"' : ""}><td>${esc(r.Model)}</td><td>${esc(L[r.Validation])}</td>
      <td class="n">${fmt(r.MAE, 1)}</td><td class="n">${fmt(r["MAE % of mean"], 0)}%</td><td class="n">${fmt(r.R2, 2)}</td><td class="n">${fmt(r["Within ±20% (%)"], 0)}%</td></tr>`).join("");
  }

  /* ---------------- records ---------------- */
  const F = { q: "", country: new Set(), frac: new Set(), age: new Set(), lo: 0, hi: 100, model: false };
  const AGES = [3, 7, 14, 28, 56, 90];
  const COLS = [
    ["study", "Study"], ["mix", "Mix"], ["country", "Country"], ["cement_kg_m3", "Cement", 0], ["wc", "w/c", 2], ["rca_pct", "RCA %", 0],
    ["rca_fraction", "Fraction"], ["rca_absorption_pct", "Absorption %", 2], ["age_days", "Age (d)", 0], ["slump_mm", "Slump (mm)", 0],
    ["strength_mpa", "Strength (MPa)", 1], ["value_source", "Value source"], ["source_location", "Where in the study"],
  ];
  const LABEL = {
    study: "Study", mix: "Mix (as in paper)", country: "Country", cement_kg_m3: "Cement (kg/m³)", wc: "w/c", scm_type: "SCM type", scm_kg_m3: "SCM (kg/m³)",
    rca_pct: "RCA (%)", rca_fraction: "RCA fraction", fine_rca_pct: "Fine RCA (% of sand)", rca_absorption_pct: "RCA absorption (%)", rca_treatment: "RCA treatment",
    age_days: "Age (days)", slump_mm: "Slump (mm)", strength_mpa: "Strength (MPa)", specimen: "Specimen", concrete_type: "Concrete type", value_source: "Value source",
    source_location: "Where in the study", verified_by_hand: "Checked by hand", in_strength_model: "Used by the strength model",
  };
  let view = [], sortK = null, sortDir = 1, page = 0, scatter, hot = null;
  const PER = 25;
  const studyNum = (s) => [s[0] !== "S", parseInt(s.slice(1), 10)];

  function chips(sel, vals, set, lab) {
    $(sel).innerHTML = vals.map((v) => `<button type="button" class="chip" aria-pressed="false" data-v="${esc(v)}">${esc(lab ? lab(v) : v)}</button>`).join("");
    $$(sel + " .chip").forEach((b) => b.addEventListener("click", () => {
      const v = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v;
      set.has(v) ? set.delete(v) : set.add(v);
      b.setAttribute("aria-pressed", set.has(v));
      page = 0; filter();
    }));
  }
  function filter() {
    const q = F.q.trim().toLowerCase(), exact = /^[se]\d+$/i.test(q);
    view = recs.filter((r) => {
      if (r.rca_pct != null && (r.rca_pct < F.lo || r.rca_pct > F.hi)) return false;
      if (F.country.size && !F.country.has(r.country)) return false;
      if (F.frac.size && !F.frac.has(r.rca_fraction)) return false;
      if (F.age.size && !(F.age.has(r.age_days) || (F.age.has("Other") && !AGES.includes(r.age_days)))) return false;
      if (F.model && r.in_strength_model !== "Yes") return false;
      if (q) {
        if (exact) return r.study.toLowerCase() === q;
        return (r.study + " " + r.mix + " " + (r.source_location || "") + " " + (site.refs[r.study] || "")).toLowerCase().includes(q);
      }
      return true;
    });
    if (sortK) view.sort((a, b) => { const x = a[sortK], y = b[sortK]; if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * sortDir; });
    const lo = $("#f-lo"), hi = $("#f-hi");
    lo.parentNode.style.setProperty("--a", F.lo + "%"); lo.parentNode.style.setProperty("--b", F.hi + "%");
    $("#f-rca-v").textContent = `${F.lo}–${F.hi}%`;
    const mixes = new Set(view.map((r) => r.study + "|" + r.mix)).size, studiesN = new Set(view.map((r) => r.study)).size;
    const slump = view.length ? view.filter((r) => r.slump_mm != null).length / view.length : 0;
    $("#rec-metrics").innerHTML = [["Results", fmt(view.length, 0)], ["Studies", fmt(studiesN, 0)], ["Mixes", fmt(mixes, 0)], ["With slump", view.length ? fmt(slump * 100, 0) + "%" : "–"]]
      .map(([k, v]) => `<div class="card metric"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
    drawScatter();
    drawTable();
  }
  function drawScatter() {
    const pts = view.filter((r) => r.rca_pct != null && r.strength_mpa != null);
    const ymax = Math.max(80, ...pts.map((r) => r.strength_mpa));
    const [y0, y1] = CL.nice(0, ymax, 5);
    const jit = (r) => ((r.strength_mpa * 7919) % 1) * 2.4 - 1.2;   // fixed small spread so stacked dots show
    const opts = {
      height: 320, margin: { l: 40, r: 10 }, label: "Compressive strength against RCA replacement",
      x: { domain: [-3, 103], ticks: [0, 20, 40, 60, 80, 100], fmt: (v) => v + "%", title: "RCA replacement" },
      y: { domain: [y0, y1], title: "Strength (MPa)" },
      draw({ g, sx, sy }) {
        const d = pts.map((r) => `M${(sx(r.rca_pct + jit(r)) - 2.6).toFixed(1)},${sy(r.strength_mpa).toFixed(1)}a2.6,2.6 0 1 0 5.2,0a2.6,2.6 0 1 0-5.2,0`).join("");
        CL.svg("path", { d, style: "fill:var(--ember);opacity:.42" }, g);
      },
      tip(mx, my, { sx, sy, hl }) {
        let best = null, bd = 144;
        for (const r of pts) { const dx = sx(r.rca_pct + jit(r)) - mx, dy = sy(r.strength_mpa) - my, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = r; } }
        hot = best;
        if (!best) return null;
        const cx = sx(best.rca_pct + jit(best)), cy = sy(best.strength_mpa);
        CL.svg("circle", { cx, cy, r: 6, style: "fill:var(--ember);stroke:var(--surface);stroke-width:2" }, hl);
        return { x: cx, y: cy, html: `<b>${esc(site.refs[best.study] || best.study)}</b><div class="muted">${esc(best.study)} · ${esc(best.mix)}</div>
          <div class="row"><span>Strength</span><span>${fmt(best.strength_mpa, 1)} MPa</span></div><div class="row"><span>RCA</span><span>${fmt(best.rca_pct, 0)}%</span></div>
          <div class="row"><span>Age</span><span>${fmt(best.age_days, 0)} d</span></div><div class="row"><span>w/c</span><span>${fmt(best.wc, 2)}</span></div><div class="muted" style="margin-top:4px">Click for the full record</div>` };
      },
      click() { if (hot) openRecord(hot); },
    };
    if (scatter) scatter.update(opts); else scatter = CL.chart($("#scatter"), opts);
  }
  function drawTable() {
    $("#rec-table thead").innerHTML = "<tr>" + COLS.map(([k, l, d]) =>
      `<th class="${d != null ? "n" : ""}" aria-sort="${sortK === k ? (sortDir > 0 ? "ascending" : "descending") : "none"}"><button type="button" data-k="${k}">${l}${sortK === k ? (sortDir > 0 ? " ↑" : " ↓") : ""}</button></th>`).join("") + "</tr>";
    $$("#rec-table th button").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.k; sortDir = sortK === k ? -sortDir : 1; sortK = k; page = 0; filter(); }));
    const pages = Math.max(1, Math.ceil(view.length / PER));
    page = Math.min(page, pages - 1);
    const rows = view.slice(page * PER, page * PER + PER);
    $("#rec-table tbody").innerHTML = rows.map((r, i) => `<tr class="click" tabindex="0" data-i="${page * PER + i}">` + COLS.map(([k, , d]) => {
      const v = r[k];
      if (v == null) return `<td class="${d != null ? "n " : ""}blank">–</td>`;
      return `<td class="${d != null ? "n" : k === "source_location" ? "wrap-cell" : ""}">${d != null ? fmt(v, d) : esc(v)}</td>`;
    }).join("") + "</tr>").join("") || `<tr><td colspan="${COLS.length}" class="muted" style="padding:24px">No results match these filters.</td></tr>`;
    $$("#rec-table tbody tr.click").forEach((tr) => {
      const open = () => openRecord(view[+tr.dataset.i]);
      tr.addEventListener("click", open);
      tr.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); });
    });
    $("#pg-info").textContent = view.length ? `${fmt(page * PER + 1)}–${fmt(Math.min(view.length, (page + 1) * PER))} of ${fmt(view.length)}` : "";
    $("#rec-count").textContent = `${fmt(view.length)} results in the selection`;
    $("#pg-prev").disabled = page === 0;
    $("#pg-next").disabled = page >= pages - 1;
  }
  function openRecord(r) {
    const s = studyById[r.study];
    const kv = Object.keys(LABEL).map((k) => `<dt>${LABEL[k]}</dt><dd>${r[k] == null ? '<span class="muted">Not reported</span>' : esc(typeof r[k] === "number" ? fmt(r[k], k === "wc" ? 2 : Number.isInteger(r[k]) ? 0 : 2) : r[k])}</dd>`).join("");
    const ref = s ? `<div class="card pad" style="margin-bottom:18px"><div class="card-label">${icon("book")} Source</div><p style="margin:0 0 6px;font-weight:500">${esc(s.Title)}</p>
      <p class="muted" style="margin:0 0 8px;font-size:.88rem">${esc(s.Authors)} (${s.Year}). ${esc(s["Journal / Report"])}.</p>
      ${s["DOI / URL"] ? `<a class="link" href="${esc(s["DOI / URL"])}" target="_blank" rel="noopener noreferrer">Open the study ${icon("ext")}</a>` : ""}</div>` : "";
    CL.drawer.open(`${fmt(r.strength_mpa, 1)} MPa · ${r.mix}`, `${r.study} · ${site.refs[r.study] || ""}`, ref + `<dl class="kv">${kv}</dl>`);
  }
  function csv() {
    const keys = Object.keys(LABEL);
    const q = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
    CL.save([keys.join(",")].concat(view.map((r) => keys.map((k) => q(r[k])).join(","))).join("\n"), "clast_rca_results.csv", "text/csv");
  }
  async function records() {
    if (recs) return;
    const d = await CL.data("records");
    recs = CL.objs(d.records);
    chips("#f-country", ["USA", "Canada"], F.country);
    chips("#f-frac", ["Coarse", "Fine", "Coarse + Fine"], F.frac);
    chips("#f-age", AGES.concat(["Other"]), F.age);
    const lo = $("#f-lo"), hi = $("#f-hi");
    const onR = () => { let a = +lo.value, b = +hi.value; if (a > b) { if (document.activeElement === lo) a = b; else b = a; lo.value = a; hi.value = b; } F.lo = a; F.hi = b; page = 0; filter(); };
    lo.addEventListener("input", onR); hi.addEventListener("input", onR);
    let t;
    $("#f-q").addEventListener("input", (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; page = 0; filter(); }, 150); });
    $("#f-model").addEventListener("change", (e) => { F.model = e.target.checked; page = 0; filter(); });
    $("#f-clear").addEventListener("click", () => {
      F.q = ""; F.country.clear(); F.frac.clear(); F.age.clear(); F.lo = 0; F.hi = 100; F.model = false;
      $("#f-q").value = ""; lo.value = 0; hi.value = 100; $("#f-model").checked = false;
      $$(".filters .chip").forEach((c) => c.setAttribute("aria-pressed", "false")); page = 0; filter();
    });
    $("#pg-prev").addEventListener("click", () => { page--; drawTable(); });
    $("#pg-next").addEventListener("click", () => { page++; drawTable(); });
    $("#rec-csv").addEventListener("click", csv);
    filter();
  }

  /* ---------------- studies ---------------- */
  async function loadStudies() {
    const d = await CL.data("records");
    studies = CL.objs(d.studies);
    studies.forEach((s) => (studyById[s["Study ID"]] = s));
    const counts = {};
    CL.objs(d.records).forEach((r) => (counts[r.study] = (counts[r.study] || 0) + 1));
    studies.sort((a, b) => { const x = studyNum(a["Study ID"]), y = studyNum(b["Study ID"]); return x[0] - y[0] || x[1] - y[1]; });
    const draw = (q) => {
      q = (q || "").toLowerCase();
      const list = studies.filter((s) => !q || [s["Study ID"], s.Authors, s.Title, s["Journal / Report"], s.Year].join(" ").toLowerCase().includes(q));
      $("#studies").innerHTML = list.map((s) => `<article class="card study"><div class="sid">${esc(s["Study ID"])}</div>
        <h4>${esc(s.Title)}</h4><div class="meta">${esc(site.refs[s["Study ID"]] || "")} · ${esc(s["Journal / Report"])} · ${esc(s["Country of study"])}</div>
        <div class="links">${s["DOI / URL"] ? `<a class="link" href="${esc(s["DOI / URL"])}" target="_blank" rel="noopener noreferrer">Open ${icon("ext")}</a>` : ""}
        <button type="button" class="link" data-s="${esc(s["Study ID"])}" style="background:none;border:0;padding:0;cursor:pointer;font:inherit">${counts[s["Study ID"]] || 0} results ${icon("arrow")}</button></div></article>`).join("")
        || '<p class="muted">No studies match.</p>';
      $$("#studies [data-s]").forEach((b) => b.addEventListener("click", async () => {
        tabs.pick("p-records"); await records();
        F.q = b.dataset.s; $("#f-q").value = b.dataset.s; page = 0; filter();
        window.scrollTo({ top: $(".tabs").getBoundingClientRect().top + scrollY - 80 });
      }));
    };
    $("#s-q").addEventListener("input", (e) => draw(e.target.value));
    draw("");
  }

  /* ---------------- yard ---------------- */
  function yard() {
    const inv = CL.objs(site.inventory), first = inv[0], last = inv[inv.length - 1];
    const sum = (k) => inv.reduce((a, r) => a + r[k], 0);
    $("#yard-metrics").innerHTML = [["Concrete received", fmt(sum("raw_received_t"), 0) + "<small>t</small>"], ["Recycled aggregate sold", fmt(sum("processed_sold_t"), 0) + "<small>t</small>"],
      ["Raw stockpile at end", fmt(last.raw_stock_t, 0) + "<small>t</small>"], ["Processed stockpile at end", fmt(last.processed_stock_t, 0) + "<small>t</small>"]]
      .map(([k, v]) => `<div class="card metric"><div class="k">${k}</div><div class="v">${v}</div></div>`).join("");
    $("#yard-cap").textContent = `${first.week_start} to ${last.week_end}, Monday to Friday, 3,122 simulated weigh tickets. Two planted bad tickets (missing tare, impossible load) were flagged and left out.`;
    const S = [["raw_stock_t", "Raw concrete", "var(--stone)"], ["processed_stock_t", "Recycled aggregate", "var(--ember)"]];
    const all = inv.flatMap((r) => [r.raw_stock_t, r.processed_stock_t]);
    const [y0, y1] = CL.nice(Math.min(...all) - 300, Math.max(...all) + 300, 5);
    const lab = (i) => new Date(inv[i].week_end + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
    CL.chart($("#yard-chart"), {
      height: 300, margin: { l: 52, r: 120 }, label: "Weekly stockpiles at the practice yard",
      x: { domain: [0, inv.length - 1], ticks: [0, 3, 6, 9, 12], fmt: lab }, y: { domain: [y0, y1], fmt: (v) => fmt(v, 0), title: "Tonnes at week end" },
      draw({ g, sx, sy, w }) {
        S.forEach(([k, name, c]) => {
          CL.svg("path", { d: CL.path(inv.map((r, i) => [sx(i), sy(r[k])])), style: `fill:none;stroke:${c};stroke-width:2` }, g);
          inv.forEach((r, i) => CL.svg("circle", { cx: sx(i), cy: sy(r[k]), r: 3, style: `fill:${c}` }, g));
          CL.svg("text", { x: w + 10, y: sy(last[k]), dy: "0.32em", style: "fill:var(--ink-2);font:500 12px var(--f-text)" }, g).textContent = name;
        });
      },
      tip(mx, my, { sx, sy, inv: iv, hl, h }) {
        const i = Math.max(0, Math.min(inv.length - 1, Math.round(iv.x(mx))));
        CL.svg("line", { x1: sx(i), x2: sx(i), y1: 0, y2: h, style: "stroke:var(--line-2)" }, hl);
        S.forEach(([k, , c]) => CL.svg("circle", { cx: sx(i), cy: sy(inv[i][k]), r: 5, style: `fill:${c};stroke:var(--surface);stroke-width:2` }, hl));
        return { x: sx(i), y: sy(inv[i].processed_stock_t), html: `<b>Week ending ${esc(inv[i].week_end)}</b>` + S.map(([k, n, c]) => `<div class="row"><span><i class="sw" style="background:${c}"></i>${n}</span><span>${fmt(inv[i][k], 0)} t</span></div>`).join("") };
      },
    });
    $("#yard-table tbody").innerHTML = inv.map((r) => `<tr><td>${esc(r.week_end)}</td>${["raw_received_t", "raw_fed_t", "processed_produced_t", "processed_sold_t", "raw_stock_t", "processed_stock_t"].map((k) => `<td class="n">${fmt(r[k], 0)}</td>`).join("")}</tr>`).join("");
    const ch = CL.objs(site.checks), ok = ch.filter((c) => String(c.passes).toLowerCase() === "true").length;
    $("#checks").innerHTML = `<div class="notice ${ok === ch.length ? "good" : "bad"}">${icon(ok === ch.length ? "check" : "alert")}<div><b>${ok} of ${ch.length} checks pass.</b></div></div>` +
      ch.map((c) => { const g = String(c.passes).toLowerCase() === "true"; return `<div class="check-row" style="color:var(--ink-2)"><span style="color:var(--${g ? "good" : "bad"})">${icon(g ? "check" : "x")}</span>${esc(c.check)}</div>`; }).join("");
    $("#assume tbody").innerHTML = CL.objs(site.assumptions).map((a) => `<tr><td class="mono" style="font-size:.8rem">${esc(a.parameter)}</td><td class="n">${esc(a.value)} <span class="muted">${esc(a.unit)}</span></td><td style="min-width:260px">${esc(a.source)}</td></tr>`).join("");
  }

  /* ---------- reuse thresholds ---------- */
  // Compact rows; the full rule, its sources and any supplementary (non-US) note open in the side drawer.
  const RT = [["Aggregate for new concrete", "New concrete"], ["Road base", "Road base"], ["Engineered fill", "Engineered fill"]];
  // Short form of a limit: drop brackets, keep the part before the first colon. "20–30 %: …; 30–70 %: …" keeps both ranges.
  const shortLim = (x) => {
    const segs = String(x || "").replace(/\s*\([^)]*\)/g, "").split(";").map((s) => s.trim()).filter(Boolean);
    const head = (s) => s.split(/:| - /)[0].trim().replace(/[,.]$/, "");
    const y = segs.length > 1 && segs.every((s) => s.includes(":")) ? segs.map(head).join(", ") : head(segs[0] || "");
    return !y || y === "–" || y === "None" ? "" : y;
  };
  function seg(el, on, pick) {
    el.innerHTML = RT.map(([r, l]) => `<button type="button" data-r="${esc(r)}" aria-pressed="${r === on}">${l}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); pick(b.dataset.r); }));
  }
  function rowsClick(el, open) {
    el.addEventListener("click", (e) => { const r = e.target.closest(".row-b"); if (r) open(Number(r.dataset.i)); });
  }
  const kv = (pairs) => `<dl class="kv">${pairs.filter(([, v]) => v && v !== "–").map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join("")}</dl>`;
  const linkify = (s) => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a class="link" href="$1" target="_blank" rel="noopener">link</a>');

  function thresholds() {
    const T = site.thresholds, sc = site.state_counts, F = site.fayette;
    $("#thr-facts").innerHTML = [[T.length, "limits across the three routes"], [sc.Yes, "state DOTs allow RCA in concrete paving (not Georgia)"],
      [site.backing.length, "sources read for the routes"], [CL.usd(CL.roundHalfUp((Math.round(F.virgin_median * 1000) - Math.round(F.recycled_median * 1000)) / 1000)), "per ton cheaper: recycled in Fayette's bids"]]
      .map(([v, k]) => `<div class="card metric"><div class="v num" style="margin-top:0">${v}</div><div class="s">${esc(k)}</div></div>`).join("");
    CL.tabs($(".subnav"), (id) => { const b = $("#" + id.replace("sp-", "st-")), n = b.parentNode; n.scrollTo({ left: b.offsetLeft - (n.clientWidth - b.offsetWidth) / 2, behavior: "smooth" }); });

    // limits
    let limR = RT[0][0];
    const drawLim = () => {
      const list = T.map((t, i) => [t, i]).filter(([t]) => t.route === limR);
      $("#lim-rows").innerHTML = list.map(([t, i]) => `<button type="button" class="row-b lim" data-i="${i}">
        <span class="rid">${esc(t.id)}</span>
        <span class="rname">${esc(t.check.replace(/\s*\(optional test\)/, ""))}${t.supplementary ? '<span class="tag">+ non-US note</span>' : ""}</span>
        <span class="lims">${[["good", "Pass", t.pass], ["warn", "Caution", t.caution], ["bad", "Fail", t.fail]].map(([c, k, v]) => shortLim(v) ? `<span class="lm ${c}"><i></i><em>${k}</em>${esc(shortLim(v))}</span>` : "").join("")}</span>
        <span class="rx">${icon("arrow")}</span></button>`).join("");
    };
    seg($("#lim-route"), limR, (r) => { limR = r; drawLim(); });
    drawLim();
    rowsClick($("#lim-rows"), (i) => {
      const t = T[i];
      CL.drawer.open(`${t.id} · ${t.check}`, t.route, kv([["Pass", esc(t.pass)], ["Caution", esc(t.caution)], ["Fail", esc(t.fail)], ["Input", esc(t.input)]]) +
        (t.notes ? `<h4 class="dh">Notes</h4><p>${esc(t.notes)}</p>` : "") +
        `<h4 class="dh">US sources</h4><p class="muted">${esc(t.sources)}</p>` +
        (t.supplementary ? `<div class="supp"><span>Supplementary, non-US · never sets the limit</span>${esc(t.supplementary)}</div>` : ""));
    });

    // codes
    let codeR = RT[0][0];
    const status = (r) => /^Not (obtained|confirmed)/.test(r) ? ["warn", r.startsWith("Not obtained") ? "Not obtained" : "Not confirmed"] : /full/.test(r) ? ["good", "Read in full"] : ["", "Read"];
    const drawCodes = () => {
      $("#code-rows").innerHTML = site.codes.map((c, i) => [c, i]).filter(([c]) => c.route === codeR).map(([c, i]) => { const s = status(c.read); return `<button type="button" class="row-b code" data-i="${i}">
        <span class="rname"><b>${esc(c.code)}</b><small>${esc(c.issuer)}</small></span>
        <span class="pill ${s[0]}">${s[1]}</span><span class="rx">${icon("arrow")}</span></button>`; }).join("");
    };
    seg($("#code-route"), codeR, (r) => { codeR = r; drawCodes(); });
    drawCodes();
    rowsClick($("#code-rows"), (i) => { const c = site.codes[i]; CL.drawer.open(c.code, c.issuer, kv([["Route", esc(c.route)], ["What it covers", esc(c.covers)], ["How it was read", esc(c.read)]])); });

    // Georgia
    $("#ga-rows").innerHTML = site.georgia_tests.map((g, i) => `<button type="button" class="row-b ga" data-i="${i}">
      <span class="rname"><b>${esc(g.test)}</b><small>${esc(g.source)}</small></span><span class="gv">${esc(g.value)}</span><span class="rx">${icon("arrow")}</span></button>`).join("");
    rowsClick($("#ga-rows"), (i) => { const g = site.georgia_tests[i]; CL.drawer.open(g.test, "Georgia RCA · public data", kv([["Source", esc(g.source)], ["Value", esc(g.value)], ["Against the limits", esc(g.check)], ["Document", linkify(g.doc)]])); });

    // states and prices
    const parts = [["Yes", "Allow in concrete paving", "var(--ember)"], ["Bases only", "Bases only", "var(--sand)"], ["No", "Do not allow", "var(--stone)"], ["Blank", "No answer", "var(--line-2)"]];
    $("#states-bar").innerHTML = `<div class="split" style="height:16px">${parts.map(([k, , c]) => `<i style="flex:${sc[k]};background:${c}" title="${sc[k]} states"></i>`).join("")}</div>`;
    $("#states-legend").innerHTML = parts.map(([k, l, c]) => `<span><i style="background:${c}"></i>${l} · ${sc[k]}</span>`).join("");
    const caps = site.states.filter((s) => s.max && s.max !== "None specified");
    $("#states-caps").innerHTML = caps.map((s) => `<li><b style="font-weight:500;color:var(--ink)">${esc(s.state)}</b>: ${esc(s.max)}</li>`).join("");
    $("#fay tbody").innerHTML = F.bidders.map((b, i) => `<tr><td>${esc(b)}</td><td class="n">${CL.usd(F.virgin_gab[i])}</td><td class="n">${CL.usd(F.recycled_gab[i])}</td></tr>`).join("") +
      `<tr><td><b style="font-weight:500">Median</b></td><td class="n"><b style="font-weight:500">${CL.usd(CL.roundHalfUp(F.virgin_median))}</b></td><td class="n"><b style="font-weight:500">${CL.usd(CL.roundHalfUp(F.recycled_median))}</b></td></tr>`;

    // sources: filter chips + search
    const B = site.backing, main = B.filter((b) => b.role === "Main (US)").length;
    $("#backing-cap").textContent = `${main} US sources back the limits. ${B.length - main} from other countries are supplementary suggestions only.`;
    const FL = [["all", "All"], ["Aggregate for new concrete", "Concrete"], ["Road base", "Road base"], ["Engineered fill", "Fill"], ["supp", "Supplementary"]];
    let fk = "all";
    $("#src-f").innerHTML = FL.map(([k, l]) => `<button type="button" class="chip" data-k="${esc(k)}" aria-pressed="${k === fk}">${l}</button>`).join("");
    const drawSrc = () => {
      const q = $("#src-q").value.trim().toLowerCase();
      const list = B.filter((b) => (fk === "all" || (fk === "supp" ? b.role !== "Main (US)" : b.route.includes(fk))) && (!q || (b.citation + b.shows).toLowerCase().includes(q)));
      $("#backing").innerHTML = list.map((b) => { const url = (b.citation.match(/https?:\/\/\S+$/) || [])[0]; return `<article class="card study${b.role === "Main (US)" ? "" : " supp-card"}">
        <span class="sid">${esc(b.route.split(";")[0].replace("Aggregate for new concrete", "Concrete").replace("Engineered fill", "Fill"))}</span>
        <h4>${b.role === "Main (US)" ? "" : '<span class="tag">Supplementary</span> '}${esc(b.shows)}</h4>
        <div class="meta">${esc(b.citation.replace(/\s*https?:\/\/\S+$/, ""))}</div>
        <div class="links"><span class="muted">${esc(b.country)} · read: ${esc(b.read)}</span>${url ? `<a class="link" href="${esc(url)}" target="_blank" rel="noopener">Source</a>` : ""}</div>
      </article>`; }).join("") || '<p class="muted">No sources match.</p>';
    };
    $$("#src-f .chip").forEach((c) => c.addEventListener("click", () => { fk = c.dataset.k; $$("#src-f .chip").forEach((x) => x.setAttribute("aria-pressed", x === c)); drawSrc(); }));
    $("#src-q").addEventListener("input", drawSrc);
    drawSrc();
    $("#to-read-sum").textContent = `Found, not yet read (${site.to_read.length})`;
    $("#to-read").innerHTML = site.to_read.map((t) => `<li>${esc(t.paper)} <span class="muted">· ${esc(t.country)} · ${esc(t.route)}</span></li>`).join("");
  }

  let tabs;
  document.addEventListener("DOMContentLoaded", async () => {
    if (!CL.ASSESS) { $("#t-model").remove(); $("#p-model").remove(); } // model results come back with Assess (CL.ASSESS in core.js)
    tabs = CL.tabs($(".tabs"), (id) => {
      history.replaceState(null, "", "#" + id.slice(2));
      if (id === "p-records") records();
    });
    site = await CL.data("site");
    if (CL.ASSESS) model(); else tabs.pick("p-records");
    yard();
    thresholds();
    loadStudies();
    const h = location.hash.slice(1);
    if ([CL.ASSESS && "model", "records", "studies", "thresholds", "yard"].includes(h)) tabs.pick("p-" + h);
  });
})();
