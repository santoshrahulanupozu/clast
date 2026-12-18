/* CLAST second strength model in the browser: XGBoost (final Step 3 settings, 300 trees, depth 3).
   Reads model/xgb.json (written by tools/build_xgb.py) and predicts exactly like XGBoost: the input and the threshold
   are compared as 32-bit floats (left when x < threshold), and, starting from the base score, each tree value is
   added in 32-bit float. */
(function () {
  "use strict";
  const f32 = Math.fround;

  function makeModel(m) {
    const trees = m.trees.map((t) => ({ f: Int8Array.from(t.f), v: Float32Array.from(t.v), l: Int16Array.from(t.l), r: Int16Array.from(t.r), c: Float64Array.from(t.c) }));
    const base = f32(m.meta.base_score);
    const x32 = new Float32Array(5);
    /** x = [cement kg/m3, w/c, RCA %, age days, absorption load]; returns MPa. */
    function predictRaw(x) {
      for (let k = 0; k < 5; k++) x32[k] = x[k];
      let s = base;
      for (let t = 0; t < trees.length; t++) {
        const T = trees[t];
        let i = 0;
        while (T.f[i] >= 0) i = x32[T.f[i]] < T.v[i] ? T.l[i] : T.r[i];
        s = f32(s + T.v[i]);
      }
      return s;
    }
    const raw = (m2) => [m2.cement, m2.wc, m2.rca, m2.age, m2.rca === 0 ? 0 : (m2.rca * m2.absorption) / 100];
    /** Mix in plain terms. Absorption load = RCA % x absorption / 100, and 0 for a mix with no RCA. */
    function predict(m2) { return predictRaw(raw(m2)); }

    /* Input drivers: exact SHAP values, as XGBoost's pred_contribs. For a set S of known inputs (a 5-bit mask), a
       tree's expected value follows the mix at splits on inputs in S and averages both children by their training
       weight (cover) elsewhere. Each input's driver is its Shapley value over the 32 sets. The drivers plus the
       average add up to the prediction. */
    const FACT = [1, 1, 2, 6, 24, 120];
    const bits = (s) => { let n = 0; for (; s; s &= s - 1) n++; return n; };
    function shapRaw(x) {
      for (let k = 0; k < 5; k++) x32[k] = x[k];
      const ev = (T, i, S) => {
        if (T.f[i] < 0) return T.v[i];
        const f = T.f[i], a = T.l[i], b = T.r[i];
        if (S & (1 << f)) return ev(T, x32[f] < T.v[i] ? a : b, S);
        return (T.c[a] * ev(T, a, S) + T.c[b] * ev(T, b, S)) / T.c[i];
      };
      const val = new Float64Array(32);
      for (let S = 0; S < 32; S++) { let s = 0; for (const T of trees) s += ev(T, 0, S); val[S] = s; }
      const phi = [0, 0, 0, 0, 0];
      for (let j = 0; j < 5; j++)
        for (let S = 0; S < 32; S++) {
          if (S & (1 << j)) continue;
          const n = bits(S);
          phi[j] += (FACT[n] * FACT[4 - n] / FACT[5]) * (val[S | (1 << j)] - val[S]);
        }
      return { drivers: phi, average: val[0] + base };
    }
    function shap(m2) { return shapRaw(raw(m2)); }
    return { trees: trees.length, meta: m.meta, predictRaw, predict, shapRaw, shap };
  }

  async function loadXGB(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("XGBoost model file not found (" + res.status + ")");
    return makeModel(await res.json());
  }

  window.CLASTXGB = { loadXGB };
})();
