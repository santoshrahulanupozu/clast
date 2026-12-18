/* CLAST route engine, shared by Assess, the contractor workspace and the customer page.
   One place for the route thresholds (Step 5, 25 Nov 2026), the lab tests that feed them, the tests still to run,
   and the route pictures. The limits and their sources are the same as data/site.json "thresholds"
   (built from Step5_Route_Thresholds\_build\thresholds_data.py). */
(function () {
  "use strict";
  const CL = window.CL;
  const PSI = 145.038;
  const fmt = (v, d) => CL.fmt(v, d);
  const dec = (v) => (Math.abs(v % 1) > 1e-9 ? (Math.abs((v * 10) % 1) > 1e-9 ? 2 : 1) : 0);
  const pct = (v) => fmt(v, dec(v)) + "%";
  const has = (v) => v !== null && v !== undefined && v !== "";
  const NT = "Not tested";

  /* ---------- lab tests a batch can carry ----------
     kind: num (a measured value) or pick (one of opts). feeds = threshold codes the result changes.
     group: phys (physical), str (strength and density), clean (cleanliness), chem (chemistry), doc (documents). */
  const TESTS = [
    { k: "abs", n: "Water absorption", unit: "%", kind: "num", min: 0, max: 30, step: 0.1, code: "ASTM C127, C128", group: "phys", feeds: ["C2", "B5"], routes: ["concrete", "base"] },
    { k: "fc", n: "Trial batch strength, 28 days", short: "Trial batch", unit: "psi", kind: "num", min: 500, max: 15000, step: 10, code: "ASTM C39", group: "str", feeds: ["C1"], routes: ["concrete"], extra: { k: "r", n: "RCA in the trial", unit: "%", min: 0, max: 100, step: 5 } },
    { k: "la", n: "LA abrasion", unit: "%", kind: "num", min: 0, max: 100, step: 1, code: "ASTM C131, AASHTO T 96", group: "phys", feeds: ["C6", "B4"], routes: ["concrete", "base"] },
    { k: "grad", n: "Grading", unit: "", kind: "pick", opts: [["fits", "Fits ASTM C33"], ["no", "Does not fit"]], code: "ASTM C136", group: "phys", routes: ["concrete"] },
    { k: "dl", n: "Harmful material", unit: "%", kind: "num", min: 0, max: 20, step: 0.01, code: "ASTM C295", group: "clean", feeds: ["C7"], routes: ["concrete"] },
    { k: "cl", n: "Clay lumps and friable particles", short: "Clay lumps", unit: "%", kind: "num", min: 0, max: 20, step: 0.1, code: "ASTM C142", group: "clean", feeds: ["C7"], routes: ["concrete"] },
    { k: "asr", n: "Alkali-silica reaction", unit: "", kind: "pick", opts: [["low", "Non-reactive"], ["high", "Reactive"]], code: "AASHTO T 303", group: "chem", routes: ["concrete"] },
    { k: "sound", n: "Soundness loss", unit: "%", kind: "num", min: 0, max: 100, step: 0.1, code: "ASTM C88", group: "phys", routes: ["concrete"] },
    { k: "p200", n: "Fines passing No. 200, washed", short: "Fines (No. 200)", unit: "%", kind: "num", min: 0, max: 40, step: 0.1, code: "AASHTO T 27, T 11", group: "phys", feeds: ["B3"], routes: ["base"] },
    { k: "cbr", n: "CBR", unit: "%", kind: "num", min: 0, max: 300, step: 1, code: "AASHTO T 193", group: "str", feeds: ["B2", "B1"], routes: ["base"] },
    { k: "mdd", n: "Max dry density (Proctor)", short: "Max dry density", unit: "pcf", kind: "num", min: 60, max: 160, step: 0.1, code: "AASHTO T 180", group: "str", routes: ["base", "fill"] },
    { k: "fmt", n: "Foreign material, total", unit: "%", kind: "num", min: 0, max: 20, step: 0.01, code: "GDOT 815", group: "clean", feeds: ["B7"], routes: ["base"] },
    { k: "fm1", n: "Largest single foreign material", short: "Largest foreign material", unit: "%", kind: "num", min: 0, max: 20, step: 0.01, code: "GDOT 815", group: "clean", feeds: ["B7"], routes: ["base"] },
    { k: "so4", n: "Sulfate", unit: "ppm", kind: "num", min: 0, max: 50000, step: 10, code: "Tex-145-E", group: "chem", feeds: ["B8"], routes: ["base"] },
    { k: "ph", n: "Leachate pH", unit: "pH", kind: "num", min: 0, max: 14, step: 0.1, code: "AASHTO T 289", group: "chem", feeds: ["B6", "F2"], routes: ["base", "fill"] },
    { k: "asb", n: "Asbestos", unit: "%", kind: "num", min: 0, max: 100, step: 0.01, code: "GDOT 815", group: "chem", feeds: ["B1"], routes: ["base"], demo: true },
    { k: "lead", n: "Lead", unit: "ppm", kind: "num", min: 0, max: 10000, step: 0.1, code: "GDOT 815", group: "chem", feeds: ["B1"], routes: ["base"], demo: true },
    { k: "cert", n: "Non-hazardous certificate", short: "Non-hazardous cert.", unit: "", kind: "pick", opts: [["yes", "On file"]], code: "GDOT 815", group: "doc", feeds: ["B1"], routes: ["base"], demo: true },
    { k: "permit", n: "Solid-waste permit", unit: "", kind: "pick", opts: [["yes", "On file"]], code: "GDOT 815", group: "doc", feeds: ["B1"], routes: ["base"], demo: true },
    { k: "clean", n: "Clean concrete check", unit: "", kind: "pick", opts: [["yes", "Passed"], ["no", "Failed"]], code: "Georgia EPD 2023", group: "doc", feeds: ["F1"], routes: ["fill"] },
  ];
  const TEST = Object.fromEntries(TESTS.map((t) => [t.k, t]));
  const GROUPS = { phys: "Physical", str: "Strength and density", clean: "Cleanliness", chem: "Chemistry", doc: "Documents" };

  /** A test value in short words: 38%, 1,200 ppm, 4,650 psi, pH 10.8, Non-reactive. */
  function show(k, v) {
    const t = TEST[k];
    if (!t || !has(v)) return "–";
    if (t.kind === "pick") { const o = t.opts.find((x) => x[0] === v); return o ? o[1] : String(v); }
    if (t.unit === "%") return pct(v);
    if (t.unit === "pH") return "pH " + fmt(v, 1);
    return fmt(v, dec(v)) + " " + t.unit;
  }

  function gdotClass(psi) {
    return psi <= 2200 ? "B" : psi <= 3000 ? "A" : psi <= 3500 ? "AA" : psi <= 4000 ? "D" : psi <= 4500 ? "AA1" : "AAA";
  }

  /* ---------- the checks ----------
     x: material and results. r RCA %, ty coarse|fine|both, t target psi, a absorption %, src known|unknown|unsure,
        plus any test keys above (null when not tested); fcr = RCA % of the trial batch.
     opt.pred: {p, half} predicted strength (MPa) and the 90% half-width, or null.
     opt.site: the buyer's project {pipe, sulf} (both optional).
     Each check is [id, status, name, value, limit, note]; status pass | warn | fail | none (not tested) | info (a condition). */
  function evaluate(x, opt = {}) {
    const pred = opt.pred || null, site = opt.site || {};
    const C = [], B = [], F = [], rca = x.r > 0, T = x.t;

    // ---- new concrete ----
    if (has(x.fc)) {
      const ok = x.fc >= T, lowerR = has(x.fcr) && x.fcr < x.r;
      C.push(["C1", !ok ? "fail" : lowerR ? "warn" : "pass", "Strength", `${fmt(x.fc, 0)} psi`, `target ${fmt(T, 0)} psi`,
        !ok ? `Trial batch: ${fmt(x.fc, 0)} psi at 28 days, below the ${fmt(T, 0)} psi target.`
          : lowerR ? `Trial batch: ${fmt(x.fc, 0)} psi at 28 days, but made with ${x.fcr}% RCA, less than the ${x.r}% planned. Run a trial at ${x.r}%.`
          : `Trial batch: ${fmt(x.fc, 0)} psi at 28 days (ASTM C39)${has(x.fcr) ? ` with ${x.fcr}% RCA` : ""}, at or above the ${fmt(T, 0)} psi target. It was measured with the actual RCA, so it outranks the prediction.`]);
    } else if (pred) {
      const target = T / PSI, p = pred.p, low = p - pred.half;
      const st = low >= target ? "meets" : p >= target ? "borderline" : "unlikely";
      C.push(["C1", st === "meets" ? "pass" : st === "borderline" ? "warn" : "fail", "Strength", `${fmt(p, 1)} MPa`, `target ${fmt(target, 1)}`,
        st === "meets" ? `Even the low end of the 90% range (${fmt(low, 1)} MPa) reaches the ${fmt(target, 1)} MPa target.`
          : st === "borderline" ? `The prediction (${fmt(p, 1)} MPa) reaches the target, but the low end of the range (${fmt(low, 1)} MPa) does not.`
          : `${fmt(p, 1)} MPa is predicted, below the ${fmt(target, 1)} MPa target.`]);
    } else {
      C.push(["C1", "none", "Strength", NT, `target ${fmt(T, 0)} psi`, "No strength result yet. Enter a 28-day trial batch (ASTM C39)" + (CL.ASSESS ? ", or predict the strength in Assess." : ".")]);
    }
    if (rca) {
      // US limit only (FHWA: "less than 10 percent"). Non-US levels are not thresholds.
      if (!has(x.a)) C.push(["C2", "none", "Absorption", NT, "under 10%", "Not tested. FHWA's limit for concrete aggregate is under 10% (ASTM C127, C128)."]);
      else C.push(["C2", x.a < 10 ? "pass" : "fail", "Absorption", pct(x.a), "under 10%",
        x.a < 10 ? "Under FHWA's limit of 10% for concrete aggregate. Pre-wet the stockpile and run a trial batch."
          : "At or above FHWA's limit for concrete aggregate (less than 10%)."]);
      if (x.ty !== "coarse") C.push(["C3", x.r <= 20 ? "pass" : x.r <= 70 ? "warn" : "fail", "Fine RCA share", `${x.r}%`, "20% for paving",
        x.r <= 20 ? "Within TxDOT's paving limit of 20%."
          : x.r <= 30 ? "Above TxDOT's 20%, but within FHWA guidance (up to 30%)."
          : x.r <= 70 ? "Research level. Only TxDOT's field trial went this high (70%)."
          : "Beyond any US field trial (70%)."]);
      if (x.ty !== "fine") C.push(["C4", x.r <= 50 ? "pass" : "warn", "Coarse RCA share", `${x.r}%`, "no cap",
        x.r <= 50 ? "TxDOT Item 421 allows coarse RCA without a cap, and US paving studies used 30–50%."
          : "Allowed by TxDOT, ASTM C33 and FHWA, but Minnesota's RCA pavements needed major repair about 5 years sooner. Use a strong base and good load transfer."]);
    }
    // Use limit from TxDOT Item 421 Table 8 and AASHTO MP 16 (via ACPA 2009).
    C.push(["C5", T <= 3000 ? "pass" : "warn", "Allowed use", T <= 3000 ? "Minor concrete" : "Paving only", `${fmt(T, 0)} psi`,
      T <= 3000 ? "TxDOT allows RCA at this strength: curbs, gutters, sidewalks, driveways, riprap and small foundations."
        : "Above 3,000 psi, TxDOT allows RCA only in pavement, not in structural concrete (bridges, culverts, precast)."]);
    C.push(["C6", !has(x.la) ? "none" : x.la <= 40 ? "pass" : x.la <= 50 ? "warn" : "fail", "LA abrasion", !has(x.la) ? NT : pct(x.la), "max 40%",
      !has(x.la) ? "Not tested. TxDOT allows up to 40% and ASTM C33 up to 50%."
        : x.la <= 40 ? "Within TxDOT's 40%." : x.la <= 50 ? "Within ASTM C33's 50%, but above TxDOT's 40%." : "Above the ASTM C33 limit of 50%."]);
    {
      const dl = x.dl, cl = x.cl, asrTip = has(x.asr) ? "" : " Test for alkali-silica reaction unless the source is known.";
      if (!has(dl) && !has(cl)) C.push(["C7", "none", "Harmful material", NT, "max 0.3%",
        "Not tested. AASHTO MP 16 guidance: other harmful materials up to 0.3% and clay lumps up to 2–3%. Test for alkali-silica reaction unless the source is known."]);
      else {
        const s = (has(dl) && dl > 0.3) || (has(cl) && cl > 3) ? "fail" : !has(dl) ? "none" : has(cl) && cl > 2 ? "warn" : "pass";
        C.push(["C7", s, "Harmful material", has(dl) ? pct(dl) : `Clay ${pct(cl)}`, "max 0.3%",
          s === "fail" ? (has(dl) && dl > 0.3 ? `Harmful material ${pct(dl)}, above the 0.3% limit` : `Clay lumps ${pct(cl)}, above the 3.0% limit`) + " (AASHTO MP 16 guidance)."
            : s === "none" ? `Clay lumps ${pct(cl)} reported. Other harmful material (plaster, wood, metal, brick, glass, asphalt) is not tested yet; the limit is 0.3% (petrographic check, ASTM C295).`
            : s === "warn" ? `Harmful material ${pct(dl)} is within 0.3%, but clay lumps (${pct(cl)}) are above the 2.0% limit for severe weathering; 3.0% applies elsewhere.`
            : `Harmful material ${pct(dl)}, within 0.3%${has(cl) ? `; clay lumps ${pct(cl)}, within 2.0%` : ""}.${asrTip}`]);
      }
    }

    // ---- road base ----
    if (x.src === "unknown") {
      // GDOT 815.2.03 extra rules for demolition (unknown) sources
      const rules = [
        ["CBR 120", has(x.cbr) ? x.cbr >= 120 : null], ["asbestos", has(x.asb) ? x.asb <= 1 : null], ["lead", has(x.lead) ? x.lead <= 5 : null],
        ["non-hazardous certificate", has(x.cert) ? x.cert === "yes" : null], ["solid-waste permit", has(x.permit) ? x.permit === "yes" : null]];
      const met = rules.filter((r) => r[1] === true), miss = rules.filter((r) => r[1] === null);
      const over = (has(x.asb) && x.asb > 1) || (has(x.lead) && x.lead > 5);
      if (over) B.push(["B1", "fail", "Source", "Demolition", "",
        `${has(x.asb) && x.asb > 1 ? `Asbestos ${pct(x.asb)} is above GDOT's 1%` : `Lead ${fmt(x.lead, dec(x.lead))} ppm is above GDOT's 5 ppm`} for demolition sources.`]);
      else if (met.length === rules.length) B.push(["B1", "pass", "Source", "Demolition, rules met", "",
        "Demolition material with every extra GDOT rule on file: CBR of at least 120, asbestos up to 1%, lead up to 5 ppm, a non-hazardous certificate and a solid-waste permit."]);
      else if (!met.length && miss.length === rules.length) B.push(["B1", "warn", "Source", "Demolition", "",
        "Demolition material. GDOT adds CBR of at least 120, asbestos up to 1%, lead up to 5 ppm and a solid-waste permit."]);
      else B.push(["B1", "warn", "Source", "Demolition", `${met.length} of 5 rules`,
        `Demolition material. ${met.length} of GDOT's 5 extra rules met${met.length ? ` (${met.map((r) => r[0]).join(", ")})` : ""}. Still needed: ${rules.filter((r) => r[1] !== true).map((r) => r[0]).join(", ")}.`]);
    } else {
      B.push(["B1", x.src === "known" ? "pass" : "none", "Source", x.src === "known" ? "Pavement or structure" : "Not given", "",
        x.src === "known" ? "Pavement or structural concrete is a GDOT known source." : "Not given. Demolition material has extra GDOT rules."]);
    }
    B.push(["B2", !has(x.cbr) ? "none" : x.cbr >= 120 ? "pass" : x.src === "unknown" ? "fail" : "warn", "CBR", !has(x.cbr) ? NT : `${x.cbr}%`, "min 120",
      !has(x.cbr) ? "Not tested. GDOT needs at least 120 for demolition sources."
        : x.cbr >= 120 ? "Meets GDOT's 120." : `Below GDOT's 120${x.src === "unknown" ? ", which demolition sources must meet." : ". Only demolition sources must meet it."}`]);
    B.push(["B3", !has(x.p200) ? "none" : x.p200 >= 2 && x.p200 <= 11 ? "pass" : "fail", "Fines (No. 200)", !has(x.p200) ? NT : pct(x.p200), "2–11%",
      !has(x.p200) ? "Not tested. GDOT allows 2–11% passing the No. 200 sieve, washed." : `${x.p200 >= 2 && x.p200 <= 11 ? "Inside" : "Outside"} GDOT's 2–11%.`]);
    B.push(["B4", !has(x.la) ? "none" : x.la <= 50 ? "pass" : x.la <= 65 ? "warn" : "fail", "LA abrasion", !has(x.la) ? NT : pct(x.la), "max 65%",
      !has(x.la) ? "Not tested. GDOT allows up to 65% for base."
        : x.la <= 50 ? "Class A level (up to 50%)." : x.la <= 65 ? "Class B level (51–65%), allowed for base." : "Above GDOT's 65% for base."]);
    if (rca) B.push(["B5", "pass", "Absorption", has(x.a) ? pct(x.a) : NT, "no limit", "GDOT sets no absorption limit for base. High absorption only means more water to compact it."]);
    B.push(["B6", !has(x.ph) ? (site.pipe ? "warn" : "info") : x.ph <= 11 ? "pass" : "warn", "Leachate pH", !has(x.ph) ? NT : fmt(x.ph, 1), "watch above 11",
      !has(x.ph) ? (site.pipe ? "Metal pipe or underdrains on site: test the leachate pH first. RCA leachate is often pH 10.6–12.3." : "RCA leachate is often pH 10.6–12.3. Keep it off aluminum or galvanized pipe.")
        : x.ph <= 11 ? "At or below 11." : "Above 11. Keep it off aluminum or galvanized pipe and take care at underdrains."]);
    {
      const t = x.fmt, one = x.fm1;
      if (!has(t)) B.push(["B7", (has(one) && one > 0.1) ? "fail" : "none", "Foreign material", has(one) ? `${pct(one)} one type` : NT, "max 0.5%",
        has(one) && one > 0.1 ? `One foreign material at ${pct(one)}, above GDOT's 0.1% for each material.`
          : "Not tested. GDOT allows each foreign material up to 0.1%, and 0.5% in total. Aluminum pieces in RCA base have swelled and broken a pavement."]);
      else {
        const s = t > 0.5 || (has(one) && one > 0.1) ? "fail" : !has(one) && t > 0.1 ? "warn" : "pass";
        B.push(["B7", s, "Foreign material", pct(t), "max 0.5%",
          s === "fail" ? (t > 0.5 ? `Total foreign material ${pct(t)}, above GDOT's 0.5%.` : `One material at ${pct(one)}, above GDOT's 0.1% for each material.`)
            : s === "warn" ? `Total ${pct(t)} is within GDOT's 0.5%, but each material must also stay under 0.1%. Enter the largest single material.`
            : `Within GDOT's limits (0.5% in total${has(one) ? `, largest single material ${pct(one)}` : ""}, 0.1% each).`]);
      }
    }
    if (site.sulf) B.push(["B8", "fail", "Sulfate", has(x.so4) ? `${fmt(x.so4, 0)} ppm` : "Site soil", "max 3,000 ppm",
      "High-sulfate soil on site. AASHTO M 319 practice: do not use unbound RCA base there."]);
    else if (!has(x.so4)) B.push(["B8", "none", "Sulfate", NT, "max 3,000 ppm",
      "Not tested. TxDOT allows up to 3,000 ppm in recycled base. AASHTO M 319 practice: no unbound RCA base on high-sulfate soils."]);
    else B.push(["B8", x.so4 <= 3000 ? "pass" : "fail", "Sulfate", `${fmt(x.so4, 0)} ppm`, "max 3,000 ppm",
      x.so4 <= 3000 ? "Within TxDOT's 3,000 ppm for recycled base. The site soil should not be high in sulfate either." : "Above TxDOT's 3,000 ppm for recycled base."]);

    // ---- engineered fill ----
    F.push(["F1", x.clean === "no" ? "fail" : "info", "Clean concrete", x.clean === "no" ? "Failed" : x.clean === "yes" ? "Passed" : "Needed", "EPD 2023",
      x.clean === "no" ? "The clean concrete check failed (paint, sealers or rebar left in), so this batch does not suit engineered fill."
        : `Fill needs clean concrete (no paint, sealers or rebar) and an engineered plan with size and compaction limits (Georgia EPD, 2023).${x.clean === "yes" ? " The clean concrete check is on file." : ""}`]);
    F.push(["F2", !has(x.ph) ? "info" : x.ph <= 9.5 ? "pass" : "warn", "Leachate pH", !has(x.ph) ? NT : fmt(x.ph, 1), "max 9.5 at walls",
      !has(x.ph) ? "Not tested. Backfill against walls needs pH 5.0–9.5 (GDOT 812)."
        : x.ph <= 9.5 ? "Within the 9.5 limit for wall backfill."
        : `Above 9.5, so keep it away from wall backfill.${x.ph > 11 ? " Keep it off aluminum or galvanized pipe." : ""}`]);
    F.push(["F3", "info", "Compaction", "Needed", "95% of max", "GDOT embankment: at least 95% of maximum dry density, and 100% in the top foot."]);
    F.push(["F5", "info", "Pipes and water", "Keep clear", "MnDOT", "MnDOT allows no RCA as bedding or backfill for pipes or box culverts, none under revetment and none in water or dewatering zones."]);
    return { concrete: C, base: B, fill: F };
  }

  /* ---------- summaries ---------- */
  const RKEYS = ["concrete", "base", "fill"];
  const NAMES = { concrete: "New concrete", base: "Road base", fill: "Engineered fill" };
  const LONG = { concrete: "Aggregate for new concrete", base: "Road base", fill: "Engineered fill" };
  const ICONS = { pass: "check", warn: "alert", fail: "x", none: "minus", info: "info" };
  const SEG = { pass: "good", warn: "warn", fail: "bad", none: "none", info: "info" };
  const untested = (c) => c[1] === "none" || (c[1] === "info" && c[3] === NT);
  const tally = (list) => list.reduce((o, c) => ((o[c[1]] = (o[c[1]] || 0) + 1), o), {});
  /** fail | caution | open (passes so far, tests missing) | meets (every material check passed) */
  function level(list) {
    if (list.some((c) => c[1] === "fail")) return "fail";
    if (list.some((c) => c[1] === "warn")) return "caution";
    if (list.some(untested)) return "open";
    return "meets";
  }
  const RANK = { meets: 0, open: 1, caution: 2, fail: 3 };
  /** For ranking routes and batches: a route whose every check is tested and only has cautions ranks above one with tests missing. */
  function score(list) {
    const lv = level(list);
    return lv === "meets" ? 0 : lv === "caution" && !list.some(untested) ? 1 : lv === "fail" ? 3 : 2;
  }
  /** Pill for a route in the workspace and the customer page: [class, icon, text]. */
  function pill(list) {
    const lv = level(list), n = list.filter(untested).length;
    if (lv === "fail") return ["bad", "x", "Fails: " + list.find((c) => c[1] === "fail")[2]];
    if (lv === "caution") return ["warn", "alert", "Caution: " + list.find((c) => c[1] === "warn")[2]];
    if (lv === "open") return ["", "flask", "Passes so far"];
    return ["good", "check", "Meets the limits"];
  }
  /** Route order: a failed route goes last; otherwise keep the value order (concrete, base, fill). */
  function order(R) {
    return RKEYS.map((k, i) => ({ k, i, f: R[k].some((c) => c[1] === "fail") ? 1 : 0 })).sort((a, b) => a.f - b.f || a.i - b.i).map((o) => o.k);
  }

  /* ---------- tests still to run, in short words ----------
     k = the result that ticks it off (an input with that id on Assess gets an "Add" button). project = set by the buyer's project. */
  function todo(key, x, o = {}) {
    const two = (a, b) => (has(x[a]) && has(x[b]) ? `${show(a, x[a])}, ${show(b, x[b])}` : null);
    const L = {
      concrete: [
        { k: "fc", n: "Trial batch", why: `Mix at ${x.r}% RCA with a 0% control`, code: "ASTM C39", need: "req" },
        ...(o.abs ? [{ k: "abs", n: "Water absorption", why: "Under 10% for FHWA", code: "ASTM C127, C128", need: "req" }] : []),
        { k: "la", n: "LA abrasion", why: "Max 40% for TxDOT", code: "ASTM C131", need: "req" },
        { k: "grad", n: "Grading", why: "Must fit the ASTM C33 bands", code: "ASTM C136", need: "req" },
        { k: "dl", n: "Harmful material", why: "Max 0.3%; clay lumps max 2–3%", code: "ASTM C295, C142", need: "req" },
        { k: "asr", n: "Alkali-silica reaction", why: "Unless the source is known", code: "AASHTO T 303", need: "opt" },
        { k: "sound", n: "Soundness", why: "Often waived for RCA (TxDOT, FHWA)", code: "ASTM C88", need: "opt" },
      ],
      base: [
        { k: "p200", n: "Gradation and fines", why: "2–11% passing No. 200", code: "AASHTO T 27, T 11", need: "req" },
        { k: "cbr", n: "CBR", why: x.src === "unknown" ? "Min 120 for demolition material" : "Needed for demolition material", code: "AASHTO T 193", need: x.src === "unknown" ? "req" : "opt" },
        { k: "la", n: "LA abrasion", why: "Max 65% for base", code: "AASHTO T 96", need: "req" },
        { k: "mdd", n: "Density and moisture", why: "Sets the compaction target", code: "AASHTO T 180", need: "req" },
        { k: "fmt", n: "Foreign material", why: "Max 0.5% in total, 0.1% each", code: "GDOT 815", need: "req" },
        ...(x.src !== "known" ? [
          { k: "asb", n: "Asbestos and lead", why: "Max 1% and 5 ppm for demolition material", code: "GDOT 815", need: x.src === "unknown" ? "req" : "opt", done: two("asb", "lead") },
          { k: "cert", n: "Certificate and permit", why: "Non-hazardous certificate, solid-waste permit", code: "GDOT 815", need: x.src === "unknown" ? "req" : "opt", done: two("cert", "permit") },
        ] : []),
        { k: "ph", n: "Leachate pH", why: "Matters near metal pipes", code: "AASHTO T 289", need: "opt" },
        { k: "so4", n: "Sulfate", why: "Only on high-sulfate soils", code: "Tex-145-E", need: "opt" },
      ],
      fill: [
        { k: "clean", n: "Clean concrete check", why: "No paint, sealers or rebar", code: "EPD 2023", need: "req" },
        { k: "ph", n: "Leachate pH", why: "Max 9.5 near walls", code: "AASHTO T 289", need: "req" },
        { k: null, n: "Gradation and top size", why: "Set by the engineered plan", code: "AASHTO T 27", need: "req", project: true },
        { k: "mdd", n: "Compaction target", why: "95% of max dry density", code: "AASHTO T 180", need: "req" },
      ],
    };
    return L[key].map((t) => {
      const done = "done" in t ? t.done : t.k && has(x[t.k]) ? show(t.k, x[t.k]) : null;
      return Object.assign({}, t, { done });
    });
  }

  /* ---------- route pictures: small cross-sections drawn in the page's own colours ---------- */
  function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
  function stones(seed, n, [x, y, w, h], cols, rmin = 2.2, rmax = 5.2) {
    const r = rng(seed); let out = "";
    for (let i = 0; i < n; i++) {
      const cx = x + r() * w, cy = y + r() * h, rad = rmin + r() * (rmax - rmin), k = 5 + Math.floor(r() * 3), a0 = r() * 6.28;
      const pts = Array.from({ length: k }, (_, j) => { const a = a0 + (j / k) * 6.283 + (r() - 0.5) * 0.5, rr = rad * (0.68 + r() * 0.45); return (cx + Math.cos(a) * rr).toFixed(1) + "," + (cy + Math.sin(a) * rr * 0.85).toFixed(1); }).join(" ");
      out += `<polygon points="${pts}" style="fill:var(${cols[Math.floor(r() * cols.length)]});opacity:${(0.55 + r() * 0.45).toFixed(2)}"/>`;
    }
    return out;
  }
  let artN = 0;
  function art(kind) {
    const id = "a-" + kind + "-" + (artN++);
    if (kind === "concrete") return `<svg class="art" viewBox="0 0 240 124" aria-hidden="true"><defs><clipPath id="${id}"><path d="M90 30v66a30 8.5 0 0 0 60 0V30z"/></clipPath></defs>
      <ellipse cx="120" cy="112" rx="70" ry="6" class="sh"/>
      <g class="ly l1"><rect x="72" y="100" width="96" height="8" rx="1.5" class="steel"/></g>
      <g class="ly l2"><path d="M90 30v66a30 8.5 0 0 0 60 0V30z" class="paste"/><g clip-path="url(#${id})">${stones(11, 58, [86, 24, 68, 84], ["--stone", "--stone", "--sand", "--ember"], 2.6, 5.8)}</g>
        <path d="M90 30v66a30 8.5 0 0 0 60 0V30" class="edge"/><ellipse cx="120" cy="30" rx="30" ry="8.5" class="paste-top"/></g>
      <g class="ly l3"><rect x="72" y="12" width="96" height="8" rx="1.5" class="steel"/><path d="M120 2v7M115 5l5 5 5-5" class="arrow"/></g></svg>`;
    if (kind === "base") return `<svg class="art" viewBox="0 0 240 124" aria-hidden="true"><defs><clipPath id="${id}"><rect x="22" y="50" width="164" height="26"/></clipPath></defs>
      <ellipse cx="124" cy="112" rx="104" ry="6" class="sh"/>
      <g class="ly l1"><path d="M22 76h164v28H22z" class="soil"/><path d="M186 76l30-14v28l-30 14z" class="soil side"/>${stones(5, 26, [24, 80, 160, 22], ["--sand"], 0.9, 1.8)}</g>
      <g class="ly l2"><path d="M22 50h164v26H22z" class="paste"/><g clip-path="url(#${id})">${stones(23, 66, [18, 46, 172, 34], ["--stone", "--stone", "--sand", "--ember"], 2.2, 4.8)}</g><path d="M186 50l30-14v26l-30 14z" class="paste side"/></g>
      <g class="ly l3"><path d="M22 40h164v10H22z" class="asph"/><path d="M186 40l30-14v10l-30 14z" class="asph side"/><path d="M22 40l30-14h164l-30 14z" class="asph top"/><path d="M40 33l150 0" class="lane"/></g></svg>`;
    return `<svg class="art" viewBox="0 0 240 124" aria-hidden="true"><defs><clipPath id="${id}"><path d="M30 104l44-56h92l44 56z"/></clipPath><clipPath id="${id}s"><path d="M166 48l16-8 44 56-16 8z"/></clipPath></defs>
      <ellipse cx="124" cy="108" rx="108" ry="5" class="sh"/><path d="M6 104h228" class="ground"/>
      <g class="ly l1"><path d="M30 104l44-56h92l44 56z" class="paste"/><g clip-path="url(#${id})">${stones(41, 64, [26, 44, 188, 62], ["--stone", "--stone", "--sand", "--ember"], 2, 4.4)}
        <path d="M20 62h210M20 76h210M20 90h210" class="lift"/></g>
        <path d="M166 48l16-8 44 56-16 8z" class="paste side"/><g clip-path="url(#${id}s)" class="side">${stones(43, 16, [164, 38, 64, 66], ["--stone", "--sand"], 1.6, 3.4)}</g></g>
      <g class="ly l2"><path d="M74 48l16-8h92l-16 8z" class="soil top"/><path d="M74 48h92" class="edge"/></g></svg>`;
  }

  /** Check rows (one line each, click for the full note). */
  function checkRows(list, openSet, evidence) {
    return `<div class="chks">${list.map(([id, s, n, v, lim, note]) => `<details class="chk ${s}" data-id="${id}"${openSet && openSet.has(id) ? " open" : ""}>
      <summary><span class="ci">${CL.icon(ICONS[s])}</span><span class="cn">${CL.esc(n)}</span><span class="cv${untested([id, s, n, v]) ? " nt" : ""}">${CL.esc(v)}</span><span class="cl">${CL.esc(lim)}</span><span class="cx">${CL.icon("chev")}</span></summary>
      <div class="cb"><div><p>${CL.esc(note)}</p>${evidence ? evidence(id) : ""}</div><span class="cid">${id}</span></div></details>`).join("")}</div>`;
  }

  /** Checks a result really feeds for this material: CBR counts toward the source rule (B1) only for demolition. */
  const feedsOf = (t, src) => (t.feeds || []).filter((id) => id !== "B1" || src === "unknown");
  CL.routes = { PSI, TESTS, TEST, GROUPS, RKEYS, NAMES, LONG, ICONS, SEG, NT, has, show, pct, evaluate, level, RANK, score, pill, order, tally, untested, todo, art, checkRows, gdotClass, feedsOf };
})();
