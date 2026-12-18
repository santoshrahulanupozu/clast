/* CLAST — shared code: header, footer, theme, icons, the brand mark, data loading, small UI helpers and the chart kit. */
(function () {
  "use strict";
  const CL = (window.CL = {});
  const NS = "http://www.w3.org/2000/svg";

  /* ---------------- icons (24px, stroke) ---------------- */
  const ICON = {
    arrow: "M5 12h14M13 6l6 6-6 6",
    sun: "M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
    moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
    menu: "M4 7h16M4 12h16M4 17h16",
    close: "M6 6l12 12M18 6 6 18",
    download: "M12 4v11M7 10l5 5 5-5M5 20h14",
    search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
    check: "M5 12.5l4.5 4.5L19 7.5",
    x: "M7 7l10 10M17 7 7 17",
    alert: "M12 3 2 20h20L12 3zM12 10v4M12 17h.01",
    info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5h.01",
    ext: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
    print: "M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z",
    truck: "M2 6h11v10H2zM13 9h4l4 4v3h-8M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    flask: "M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7 15h10",
    road: "M8 3 4 21M16 3l4 18M12 4v3M12 10v3M12 16v4",
    layers: "M12 3 2 8l10 5 10-5-10-5zM2 13l10 5 10-5M2 17.5l10 5 10-5",
    building: "M4 21V5l8-2v18M12 8h8v13M8 8h.01M8 12h.01M8 16h.01M16 12h.01M16 16h.01M2 21h20",
    bolt: "M13 2 4 14h7l-1 8 9-12h-7l1-8z",
    coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6.5V8M12 16v1.5",
    plus: "M12 5v14M5 12h14",
    minus: "M7 12h10",
    chev: "M6 9l6 6 6-6",
    sort: "M8 10l4-4 4 4M8 14l4 4 4-4",
    book: "M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2V5zM4 21a2 2 0 0 1 2-2h14",
    sliders: "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4",
    edit: "M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4",
    file: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
    user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
    shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM8.5 12l2.5 2.5 4.5-5",
    target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z",
  };
  CL.icon = (name, cls) =>
    `<svg class="${cls || ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[name]}"/></svg>`;

  /* ---------------- the CLAST mark ---------------- */
  /** Faces of the broken cube (same geometry as the Streamlit logo): top = strength, right = reuse, left = cost. */
  CL.faces = function (cx = 50, cy = 50, r = 44, gap = 3.6) {
    const h = (r * Math.sqrt(3)) / 2;
    const T = [cx, cy - r], UR = [cx + h, cy - r / 2], LR = [cx + h, cy + r / 2], B = [cx, cy + r], LL = [cx - h, cy + r / 2], UL = [cx - h, cy - r / 2], C = [cx, cy];
    const def = { top: [[C, UL, T, UR], [0, -1]], right: [[C, UR, LR, B], [Math.cos(Math.PI / 6), 0.5]], left: [[C, B, LL, UL], [-Math.cos(Math.PI / 6), 0.5]] };
    const out = {};
    for (const k in def) out[k] = def[k][0].map(([x, y]) => [x + def[k][1][0] * gap, y + def[k][1][1] * gap]);
    return out;
  };
  CL.faceDir = { top: [0, -1], right: [0.866, 0.5], left: [-0.866, 0.5] };
  const pts = (p) => p.map(([x, y]) => x.toFixed(2) + "," + y.toFixed(2)).join(" ");
  CL.markSVG = function ({ size = 30, highlight = null, cls = "", label = "CLAST" } = {}) {
    const f = CL.faces();
    const fill = { top: "var(--ember)", right: "var(--sand)", left: "var(--stone)" };
    const polys = ["top", "right", "left"].map((k) =>
      `<polygon data-face="${k}" points="${pts(f[k])}" fill="${fill[k]}" stroke="${fill[k]}" stroke-width="1.6" stroke-linejoin="round" opacity="${highlight && highlight !== k ? 0.18 : 1}"/>`).join("");
    return `<svg class="${cls}" viewBox="4 -1 92 102" width="${size}" height="${size}" role="img" aria-label="${label}">${polys}</svg>`;
  };
  CL.glyph = '<span class="glyph" aria-hidden="true"><i></i><i></i><i></i></span>';

  /* ---------------- theme ---------------- */
  function currentTheme() { return document.documentElement.getAttribute("data-theme") || "light"; }
  function setTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem("clast-theme", t); } catch (e) { /* storage blocked */ }
    const b = document.querySelector("[data-theme-btn]");
    if (b) { b.innerHTML = CL.icon(t === "dark" ? "sun" : "moon"); b.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme"); }
    document.dispatchEvent(new CustomEvent("clast:theme", { detail: t }));
  }
  CL.theme = currentTheme;
  /** Reads a CSS colour token (for charts). */
  CL.tok = (name) => getComputedStyle(document.documentElement).getPropertyValue("--" + name).trim();

  /* ---------------- Assess page switch ----------------
     false = Assess and the model results are not offered yet: no links to them anywhere, elements marked data-assess
     stay hidden (the Research page's Model accuracy tab too), and assess.html and check.html send visitors to the home
     page (add ?preview to the address to work on them). Set to true to bring them back. */
  CL.ASSESS = false;
  if (CL.ASSESS) document.documentElement.classList.add("assess-on");
  else if (/(assess|check)\.html$/.test(location.pathname) && !/preview/.test(location.search)) location.replace("index.html");

  /* ---------------- header and footer ---------------- */
  const PAGES = [["assess.html", "Assess"], ["contractor.html", "Contractors"], ["market.html", "Customers"], ["research.html", "Research"]]
    .filter(([h]) => CL.ASSESS || h !== "assess.html");
  function header() {
    const here = location.pathname.split("/").pop() || "index.html";
    const links = PAGES.map(([h, t]) => `<li><a href="${h}"${h === here ? ' aria-current="page"' : ""}>${t}</a></li>`).join("");
    const el = document.getElementById("site-header");
    if (!el) return;
    el.outerHTML = `<a class="skip" href="#main">Skip to content</a>
<nav class="nav" aria-label="Main"><div class="wrap">
  <a class="brand" href="index.html" aria-label="CLAST home">${CL.markSVG({ size: 30 })}<b>CLAST</b></a>
  <ul class="nav-links" id="nav-links">${links}<li><a href="index.html#how">How it works</a></li></ul>
  <div class="nav-end">
    <button class="icon-btn" type="button" data-theme-btn></button>
    ${CL.ASSESS ? `<a class="btn sm nav-cta" href="assess.html">Assess material ${CL.icon("arrow", "arrow")}</a>` : ""}
    <button class="icon-btn menu-btn" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="nav-links">${CL.icon("menu")}</button>
  </div>
</div></nav>`;
    const nav = document.querySelector(".nav");
    setTheme(currentTheme());
    document.querySelector("[data-theme-btn]").addEventListener("click", () => setTheme(currentTheme() === "dark" ? "light" : "dark"));
    const mb = nav.querySelector(".menu-btn");
    mb.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      mb.setAttribute("aria-expanded", open);
      mb.innerHTML = CL.icon(open ? "close" : "menu");
    });
    nav.querySelectorAll(".nav-links a").forEach((a) => a.addEventListener("click", () => { nav.classList.remove("open"); mb.innerHTML = CL.icon("menu"); }));
    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
  function footer() {
    const el = document.getElementById("site-footer");
    if (!el) return;
    el.outerHTML = `<footer class="foot"><div class="wrap">
  <div class="foot-grid">
    <div>
      <a class="brand" href="index.html" aria-label="CLAST home">${CL.markSVG({ size: 28 })}<b>CLAST</b></a>
      <p class="note" style="margin-top:16px">CLAST estimates what recycled concrete aggregate can become before anything is batched or hauled.</p>
    </div>
    <div><h4>Product</h4><ul>
      ${CL.ASSESS ? '<li><a href="assess.html">Assess material</a></li>' : ""}<li><a href="contractor.html">For contractors</a></li><li><a href="market.html">For customers</a></li><li><a href="index.html#how">How it works</a></li></ul></div>
    <div><h4>Research</h4><ul>
      <li><a href="research.html">${CL.ASSESS ? "Data and model" : "Data and sources"}</a></li><li><a href="research.html#studies">Published studies</a></li>${CL.ASSESS ? '<li><a href="check.html">Model check</a></li>' : ""}</ul></div>
  </div>
  <div class="foot-word" aria-hidden="true">CLAST</div>
  <div class="foot-base"><span>Santosh Rahul Anupozu · SIMs Lab, Georgia Tech</span><span>CIRCRETE-AI research project, 2026</span></div>
</div></footer>`;
  }

  /* ---------------- data ---------------- */
  const cache = {};
  CL.data = (name) => (cache[name] = cache[name] || fetch("data/" + name + ".json").then((r) => {
    if (!r.ok) throw new Error("data/" + name + ".json not found");
    return r.json();
  }));
  /** {columns, rows} -> array of objects */
  CL.objs = (t) => t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, r[i]])));

  /* ---------------- formatting ---------------- */
  CL.fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? "–" : Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
  CL.usd = (v) => "$" + CL.fmt(v, 2);
  CL.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /** Round half up to d decimals on the decimal string (32.175 -> 32.18), as the Streamlit app does. */
  CL.roundHalfUp = (v, d = 2) => { const m = Math.pow(10, d); return Math.round(Number(String(v) + "e" + d) + Number.EPSILON) / m; };
  CL.interp = (x, xs, ys) => {
    if (x <= xs[0]) return ys[0] + ((ys[1] - ys[0]) * (x - xs[0])) / (xs[1] - xs[0]);
    for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
    const n = xs.length - 1;
    return ys[n] + ((ys[n] - ys[n - 1]) * (x - xs[n])) / (xs[n] - xs[n - 1]);
  };

  /* ---------------- UI helpers ---------------- */
  CL.$ = (s, r = document) => r.querySelector(s);
  CL.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  /** Keeps a range input's filled track in step with its value. */
  CL.fill = (inp) => { const p = ((inp.value - inp.min) / (inp.max - inp.min)) * 100; inp.style.setProperty("--p", p + "%"); };
  CL.toast = (msg) => {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove("on"), 3200);
  };
  /** Accessible tabs: buttons [role=tab][aria-controls] inside .tabs. */
  CL.tabs = (root, onChange) => {
    const tabs = CL.$$("[role=tab]", root);
    const pick = (t, focus) => {
      tabs.forEach((b) => { const on = b === t; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; document.getElementById(b.getAttribute("aria-controls")).hidden = !on; });
      if (focus) t.focus();
      if (onChange) onChange(t.getAttribute("aria-controls"));
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => pick(t));
      t.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); pick(tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length], true); }
      });
    });
    return { pick: (id) => pick(tabs.find((t) => t.getAttribute("aria-controls") === id) || tabs[0]) };
  };
  /** Side drawer with focus return and Escape to close. */
  CL.drawer = (() => {
    let scrim, dr, last;
    function ensure() {
      if (dr) return;
      scrim = document.createElement("div"); scrim.className = "scrim";
      dr = document.createElement("aside"); dr.className = "drawer"; dr.setAttribute("role", "dialog"); dr.setAttribute("aria-modal", "true"); dr.tabIndex = -1;
      document.body.append(scrim, dr);
      scrim.addEventListener("click", close);
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && dr.classList.contains("on")) close(); });
    }
    function open(title, sub, body) {
      ensure(); last = document.activeElement;
      dr.setAttribute("aria-label", title);
      dr.innerHTML = `<div class="drawer-head"><div><div class="card-label">${sub}</div><h3 style="margin:0">${CL.esc(title)}</h3></div>
        <button class="icon-btn" type="button" aria-label="Close">${CL.icon("close")}</button></div><div class="drawer-body">${body}</div>`;
      dr.querySelector(".drawer-head button").addEventListener("click", close);
      scrim.classList.add("on"); dr.classList.add("on"); dr.focus();
    }
    function close() { scrim.classList.remove("on"); dr.classList.remove("on"); if (last) last.focus(); }
    return { open, close };
  })();
  /** Fades sections in as they scroll into view. */
  CL.reveal = () => {
    const els = CL.$$(".reveal:not(.in)");
    if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach((e) => io.observe(e));
  };
  /** Counts a number up when it scrolls into view. */
  CL.countUp = (el, to, d = 0, ms = 1100) => {
    const run = () => {
      const t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = CL.fmt(to * e, d); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) { el.textContent = CL.fmt(to, d); return; }
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { io.disconnect(); run(); } });
    io.observe(el);
  };
  /** Starts a browser download of text the page built (nothing is sent anywhere). */
  CL.save = (text, name, type) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type || "text/plain" }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /* ---------------- chart kit (SVG) ---------------- */
  CL.ticks = function (lo, hi, n = 5) {
    const span = hi - lo || 1, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) || 10 * mag;
    const out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  };
  CL.nice = (lo, hi, n = 5) => { const t = CL.ticks(lo, hi, n), s = t[1] - t[0]; return [Math.floor(lo / s) * s, Math.ceil(hi / s) * s]; };
  CL.svg = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  /**
   * chart(container, opts) draws axes and gridlines, then opts.draw(api).
   * opts: {height, margin, x:{domain, ticks, fmt, title}, y:{...}, draw(api), tip(mx, my, api) -> {html, x, y} | null, label}
   * api: {g, hl, sx, sy, w, h, inv}. Redraws on resize and on theme change; returns {update(newOpts)}.
   */
  CL.chart = function (el, opts) {
    el.classList.add("chart");
    const tip = document.createElement("div"); tip.className = "chart-tip"; tip.setAttribute("aria-hidden", "true");
    let o = opts, svg;
    function render() {
      const W = el.clientWidth || 600, H = o.height || 300;
      const m = Object.assign({ t: 28, r: 16, b: 40, l: 48 }, o.margin || {});
      const w = Math.max(10, W - m.l - m.r), h = H - m.t - m.b;
      const [x0, x1] = o.x.domain, [y0, y1] = o.y.domain;
      const sx = (v) => ((v - x0) / (x1 - x0)) * w, sy = (v) => h - ((v - y0) / (y1 - y0)) * h;
      if (svg) svg.remove();
      svg = CL.svg("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": o.label || "" });
      el.prepend(svg);
      if (!tip.parentNode) el.appendChild(tip);
      const g = CL.svg("g", { transform: `translate(${m.l},${m.t})` }, svg);
      const ax = CL.svg("g", { class: "axis" }, g);
      const yt = o.y.ticks || CL.ticks(y0, y1, o.y.n || 5);
      yt.forEach((v) => {
        CL.svg("line", { x1: 0, x2: w, y1: sy(v), y2: sy(v), class: v === y0 ? "baseline" : "gridline" }, ax);
        CL.svg("text", { x: -10, y: sy(v), dy: "0.32em", "text-anchor": "end" }, ax).textContent = (o.y.fmt || String)(v);
      });
      const xt = o.x.ticks || CL.ticks(x0, x1, o.x.n || Math.max(3, Math.min(10, Math.floor(w / 70))));
      xt.forEach((v) => {
        CL.svg("line", { x1: sx(v), x2: sx(v), y1: h, y2: h + 5, class: "baseline" }, ax);
        CL.svg("text", { x: sx(v), y: h + 19, "text-anchor": "middle" }, ax).textContent = (o.x.fmt || String)(v);
      });
      if (o.x.title) CL.svg("text", { x: w, y: h + 36, "text-anchor": "end", class: "axis-title" }, ax).textContent = o.x.title;
      if (o.y.title) CL.svg("text", { x: -m.l + 2, y: -14, class: "axis-title" }, ax).textContent = o.y.title;
      const plot = CL.svg("g", {}, g);
      const hl = CL.svg("g", { "pointer-events": "none" }, g);
      const api = { g: plot, hl, sx, sy, w, h, m, inv: { x: (px) => x0 + (px / w) * (x1 - x0), y: (py) => y0 + ((h - py) / h) * (y1 - y0) } };
      o.draw(api);
      if (o.tip) {
        const hit = CL.svg("rect", { x: -6, y: -6, width: w + 12, height: h + 12, fill: "transparent" }, g);
        hit.style.cursor = o.click ? "pointer" : "crosshair";
        const move = (e) => {
          const r = svg.getBoundingClientRect(), mx = e.clientX - r.left - m.l, my = e.clientY - r.top - m.t;
          hl.innerHTML = "";
          const t = o.tip(mx, my, api);
          if (!t) { tip.classList.remove("on"); return; }
          tip.innerHTML = t.html;
          const tw = tip.offsetWidth, th = tip.offsetHeight;
          let left = m.l + t.x + 14, top = m.t + t.y - th - 10;
          if (left + tw > W) left = m.l + t.x - tw - 14;
          if (top < 0) top = m.t + t.y + 14;
          tip.style.left = Math.max(0, left) + "px"; tip.style.top = top + "px";
          tip.classList.add("on");
        };
        hit.addEventListener("pointermove", move);
        hit.addEventListener("pointerdown", move);
        hit.addEventListener("pointerleave", () => { hl.innerHTML = ""; tip.classList.remove("on"); });
        if (o.click) hit.addEventListener("click", (e) => { const r = svg.getBoundingClientRect(); o.click(e.clientX - r.left - m.l, e.clientY - r.top - m.t, api); });
      }
    }
    let raf;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); });
    ro.observe(el);
    document.addEventListener("clast:theme", () => requestAnimationFrame(render));
    render();
    return { update(n) { o = Object.assign({}, o, n); render(); } };
  };
  /** Path "d" for a polyline through points [[x,y],...] already in pixels. */
  CL.path = (p) => p.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + "," + q[1].toFixed(1)).join("");

  /* ---------------- start ---------------- */
  document.addEventListener("DOMContentLoaded", () => {
    header();
    footer();
    CL.$$("[data-icon]").forEach((e) => (e.outerHTML = CL.icon(e.dataset.icon)));
    CL.reveal();
  });
})();
