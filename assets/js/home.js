/* Home page: aggregate field, live example, scroll-driven block. */
(function () {
  "use strict";
  const { $, $$, fmt, icon } = CL;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- aggregate field: angular fragments (clasts) in three depth layers ---------- */
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
  function field() {
    const el = $("#agg"), r = rng(2026), W = 1600, H = 820;
    const colors = ["var(--stone)", "var(--sand)", "var(--stone)", "var(--stone)"];
    const layers = [[], [], []];
    for (let i = 0; i < 95; i++) {
      const cx = r() * W, cy = r() * H, size = 8 + Math.pow(r(), 2) * 46, n = 4 + Math.floor(r() * 4), rot = r() * Math.PI;
      const pts = [];
      for (let k = 0; k < n; k++) {
        const a = rot + (k / n) * Math.PI * 2 + (r() - 0.5) * 0.9, rad = size * (0.55 + r() * 0.5);
        pts.push((cx + Math.cos(a) * rad).toFixed(1) + "," + (cy + Math.sin(a) * rad * 0.85).toFixed(1));
      }
      const ember = r() < 0.09 && size < 34;
      const op = ember ? 0.42 : 0.07 + r() * 0.11;
      layers[Math.floor(r() * 3)].push(`<polygon points="${pts.join(" ")}" style="fill:${ember ? "var(--ember)" : colors[i % 4]};opacity:${op.toFixed(2)}"/>`);
    }
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${layers.map((l, i) => `<g data-d="${(i + 1) * 6}">${l.join("")}</g>`).join("")}</svg>`;
    if (reduce) return;
    const gs = $$("g", el);
    let tx = 0, ty = 0, cx = 0, cy = 0, raf;
    const loop = () => {
      cx += (tx - cx) * 0.06; cy += (ty - cy) * 0.06;
      gs.forEach((g) => { const d = +g.dataset.d; g.setAttribute("transform", `translate(${(cx * d).toFixed(2)},${(cy * d - window.scrollY * d * 0.03).toFixed(2)})`); });
      if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) raf = requestAnimationFrame(loop); else raf = null;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    window.addEventListener("pointermove", (e) => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; kick(); }, { passive: true });
    window.addEventListener("scroll", kick, { passive: true });
  }

  /* ---------- live example (precomputed curve of the real model for the example mix) ---------- */
  async function demo() {
    const site = await CL.data("site");
    const c = site.model.typical_curve, half = site.model.half_width, target = 4000 / 145.038;
    const m = c.mix;
    $("#demo-mix").textContent = `${m.cement_kg_m3} kg/m³ · w/c ${m.wc} · ${m.age_days} days`;
    const inp = $("#demo-r");
    let ch;
    const draw = () => {
      const r = Number(inp.value), v = c.mpa[r / 5];
      CL.fill(inp);
      $("#demo-v").textContent = fmt(v, 1);
      $("#demo-psi").textContent = `≈ ${fmt(v * 145.038, 0)} psi`;
      $("#demo-r-v").textContent = r + "%";
      const st = v - half >= target ? ["good", "check", "Likely meets"] : v >= target ? ["warn", "alert", "Borderline"] : ["bad", "x", "Unlikely"];
      $("#demo-pill").innerHTML = `<span class="pill ${st[0]}">${icon(st[1])}${st[2]}</span>`;
      const opts = {
        height: 150, margin: { t: 14, r: 8, b: 26, l: 30 }, label: "Predicted strength by RCA replacement for the example mix",
        x: { domain: [0, 100], ticks: [0, 25, 50, 75, 100], fmt: (x) => x + "%" }, y: { domain: [10, 70], ticks: [10, 30, 50, 70] },
        draw({ g, sx, sy, w }) {
          const top = c.mpa.map((y, i) => [sx(c.pct[i]), sy(y + half)]), bot = c.mpa.map((y, i) => [sx(c.pct[i]), sy(y - half)]).reverse();
          CL.svg("path", { d: CL.path(top.concat(bot)) + "Z", style: "fill:var(--ember);opacity:.12" }, g);
          CL.svg("line", { x1: 0, x2: w, y1: sy(target), y2: sy(target), style: "stroke:var(--ink-2);stroke-width:1.2;stroke-dasharray:5 4" }, g);
          CL.svg("path", { d: CL.path(c.mpa.map((y, i) => [sx(c.pct[i]), sy(y)])), style: "fill:none;stroke:var(--ember);stroke-width:2.2" }, g);
          CL.svg("rect", { x: sx(r) - 6, y: sy(v) - 6, width: 12, height: 12, rx: 2, transform: `rotate(45 ${sx(r)} ${sy(v)})`, style: "fill:var(--ember);stroke:var(--surface);stroke-width:2.5" }, g);
        },
      };
      if (ch) ch.update(opts); else ch = CL.chart($("#demo-chart"), opts);
    };
    inp.addEventListener("input", draw);
    draw();
  }

  /* ---------- the block: pieces separate and light up as you scroll ---------- */
  function cube() {
    const svg = $("#cube"), sec = $("#block"), items = $$(".answers li");
    const fill = { top: "var(--ember)", right: "var(--sand)", left: "var(--stone)" };
    const label = { top: ["Strength", 50, -22], right: ["Reuse route", 118, 104], left: ["Energy + cost", -18, 104] };
    svg.innerHTML = ["top", "right", "left"].map((k) =>
      `<polygon data-face="${k}" style="fill:${fill[k]};stroke:${fill[k]}" stroke-width="1.6" stroke-linejoin="round"/>`).join("") +
      ["top", "right", "left"].map((k) => `<g data-lbl="${k}" style="opacity:0;transition:opacity .4s"><text class="lbl" x="${label[k][1]}" y="${label[k][2]}" text-anchor="middle">${label[k][0]}</text></g>`).join("");
    const polys = Object.fromEntries($$("polygon", svg).map((p) => [p.dataset.face, p]));
    const set = (explode, on) => {
      const f = CL.faces(50, 50, 44, 3.6 + explode);
      for (const k in polys) {
        polys[k].setAttribute("points", f[k].map((q) => q.join(",")).join(" "));
        polys[k].style.opacity = on && on !== k ? 0.22 : 1;
      }
      $$("[data-lbl]", svg).forEach((g) => (g.style.opacity = explode > 6 ? (on && on !== g.dataset.lbl ? 0.35 : 1) : 0));
      items.forEach((li) => li.classList.toggle("on", !on || li.dataset.face === on));
    };
    const mobile = () => matchMedia("(max-width: 960px)").matches;
    if (reduce) { set(12, null); return; }
    const onScroll = () => {
      if (mobile()) { set(12, null); return; }
      const r = sec.getBoundingClientRect(), total = r.height - (innerHeight - 64);
      const k = Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
      const explode = Math.min(1, k / 0.22) * 14;
      const on = k < 0.25 ? null : k < 0.5 ? "top" : k < 0.75 ? "right" : "left";
      set(explode, on);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
  }

  document.addEventListener("DOMContentLoaded", () => {
    field();
    cube();
    demo().catch(() => { $("#demo-v").textContent = "–"; });
    const tex = $(".final-tex");
    if (tex) tex.style.backgroundImage = "url(assets/brand/concrete_texture_dark.svg)";
  });
})();
