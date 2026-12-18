/* CLAST strength model in the browser.
   Reads model/forest.bin (written by tools/build_data.py) and predicts exactly like scikit-learn:
   the input is compared as a 32-bit float with a 64-bit threshold, and the 500 tree values are averaged in order. */
(function () {
  "use strict";

  function parse(buf) {
    const dv = new DataView(buf);
    const nt = dv.getUint32(0, true), nn = dv.getUint32(4, true), nthr = dv.getUint32(8, true), nleaf = dv.getUint32(12, true);
    let o = 16;
    const starts = new Uint32Array(buf, o, nt); o += 4 * nt;
    const thr = new Float64Array(buf, o, nthr); o += 8 * nthr;
    const leaf = new Float64Array(buf, o, nleaf); o += 8 * nleaf;
    const val = new Uint16Array(buf, o, nn); o += 2 * nn;
    const skip = new Uint16Array(buf, o, nn); o += 2 * nn;
    const feat = new Int8Array(buf, o, nn);
    return { nt, nn, starts, thr, leaf, val, skip, feat };
  }

  function makeModel(f) {
    const x32 = new Float32Array(5);
    /** x = [cement kg/m3, w/c, RCA %, age days, absorption load]; returns MPa. */
    function predictRaw(x) {
      for (let k = 0; k < 5; k++) x32[k] = x[k];
      let s = 0;
      for (let t = 0; t < f.nt; t++) {
        let i = f.starts[t];
        while (f.feat[i] >= 0) i = x32[f.feat[i]] <= f.thr[f.val[i]] ? i + 1 : i + f.skip[i];
        s += f.leaf[f.val[i]];
      }
      return s / f.nt;
    }
    /** Mix in plain terms. Absorption load = RCA % x absorption / 100, and 0 for a mix with no RCA. */
    function predict(m) {
      return predictRaw([m.cement, m.wc, m.rca, m.age, m.rca === 0 ? 0 : (m.rca * m.absorption) / 100]);
    }
    return { trees: f.nt, nodes: f.nn, predictRaw, predict };
  }

  /** Loads the model; onProgress(fraction 0-1) while downloading. */
  async function loadForest(url, onProgress) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Model file not found (" + res.status + ")");
    const total = Number(res.headers.get("Content-Length")) || 0;
    if (!res.body || !total || !onProgress) return makeModel(parse(await res.arrayBuffer()));
    // Content-Length may be the compressed size, so collect the chunks and cap the progress at 1.
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      onProgress(Math.min(1, got / total));
    }
    return makeModel(parse(await new Blob(chunks).arrayBuffer()));
  }

  window.CLASTForest = { loadForest };
})();
