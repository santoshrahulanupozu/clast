"""Builds the data and model files for the CLAST website from the Streamlit app's data folder.

Run from the clast-web folder with the app's Python:
    ..\\circrete-ai\\.venv\\Scripts\\python tools\\build_data.py

What it writes
  model/forest.bin   the final strength model (random forest, 500 trees, seed 2026, the same 1,409 rows
                     and the same settings as the final Step 3 notebook and the Streamlit page), packed so
                     the browser can run it with no server
  model/check.json   400 test inputs with the Python prediction for each; the site's check page runs the
                     browser model on them and reports the largest difference
  data/site.json     everything the pages need except the 2,140 records
  data/records.json  the 88-study dataset (2,140 rows) and the study list

forest.bin layout (little-endian). Each tree is stored depth-first, so a node's left child is the next node
and its right child is `skip` nodes further on.
  uint32 x4          n_trees, n_nodes, n_thresholds, n_leaves
  uint32 [n_trees]   index of each tree's first node
  float64 [n_thr]    distinct split thresholds
  float64 [n_leaf]   distinct leaf values (MPa)
  uint16 [n_nodes]   threshold index (split node) or leaf-value index (leaf)
  uint16 [n_nodes]   skip to the right child (split nodes; 0 for leaves)
  int8   [n_nodes]   input used by the split, 0-4 in INPUTS order, or -1 for a leaf
scikit-learn compares the input as a 32-bit float with a 64-bit threshold, so the browser does the same
(Math.fround). The site averages the 500 tree values in order, as scikit-learn does.
"""
import json
import struct
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor

ROOT = Path(__file__).resolve().parents[1]
APP_DATA = ROOT.parent / "circrete-ai" / "data"
INPUTS = ["cement_kg_m3", "wc", "rca_pct", "age_days", "abs_load"]
SEED = 2026


def rows(df):
    """DataFrame -> {"columns": [...], "rows": [[...], ...]} with NaN as null."""
    out = df.astype(object).where(df.notna(), None)
    return {"columns": list(df.columns), "rows": out.values.tolist()}


def csv(name):
    return pd.read_csv(APP_DATA / name)


def pack_forest(rf):
    thr_vals, leaf_vals, starts = {}, {}, []
    val, skip, feat = [], [], []

    def idx(table, v):
        return table.setdefault(float(v), len(table))

    for est in rf.estimators_:
        t = est.tree_
        starts.append(len(feat))

        def walk(n):
            me = len(feat)
            feat.append(0); val.append(0); skip.append(0)
            if t.children_left[n] == -1:
                feat[me] = -1
                val[me] = idx(leaf_vals, t.value[n][0][0])
                return
            feat[me] = int(t.feature[n])
            val[me] = idx(thr_vals, t.threshold[n])
            walk(t.children_left[n])
            skip[me] = len(feat) - me
            walk(t.children_right[n])

        import sys
        sys.setrecursionlimit(10000)
        walk(0)

    n = len(feat)
    assert len(thr_vals) < 65536 and len(leaf_vals) < 65536 and max(skip) < 65536, "index does not fit in 16 bits"
    thr = np.array(sorted(thr_vals, key=thr_vals.get), dtype="<f8")
    leaf = np.array(sorted(leaf_vals, key=leaf_vals.get), dtype="<f8")
    blob = (struct.pack("<4I", len(starts), n, len(thr), len(leaf)) + np.array(starts, "<u4").tobytes()
            + thr.tobytes() + leaf.tobytes() + np.array(val, "<u2").tobytes() + np.array(skip, "<u2").tobytes()
            + np.array(feat, "i1").tobytes())
    return blob, {"trees": len(starts), "nodes": n, "thresholds": len(thr), "leaves": len(leaf)}


def predict_packed(blob, X):
    """Decode forest.bin the way the browser does and predict, to prove the file is right."""
    nt, nn, nthr, nleaf = struct.unpack_from("<4I", blob, 0)
    o = 16
    starts = np.frombuffer(blob, "<u4", nt, o); o += 4 * nt
    thr = np.frombuffer(blob, "<f8", nthr, o); o += 8 * nthr
    leaf = np.frombuffer(blob, "<f8", nleaf, o); o += 8 * nleaf
    val = np.frombuffer(blob, "<u2", nn, o); o += 2 * nn
    skip = np.frombuffer(blob, "<u2", nn, o); o += 2 * nn
    feat = np.frombuffer(blob, "i1", nn, o)
    out = []
    for x in np.asarray(X, dtype=np.float32):
        s = 0.0
        for st in starts:
            i = int(st)
            while feat[i] >= 0:
                i = i + 1 if x[feat[i]] <= thr[val[i]] else i + int(skip[i])
            s += leaf[val[i]]
        out.append(s / nt)
    return np.array(out)


def features(cement, wc, rca, age, absorption):
    return [cement, wc, rca, age, 0.0 if rca == 0 else rca * absorption / 100]


THRESHOLDS_PY = Path("C:/Users/santo/Desktop/Research RCA/6 - Current Week (21-27 Nov 2026)/Step5_Route_Thresholds/_build/thresholds_data.py")


def route_thresholds():
    """Step 5 route thresholds (25 Nov 2026): the same table as CIRCRETE-AI_Step5_Route_Thresholds.xlsx."""
    import importlib.util
    import statistics as st
    spec = importlib.util.spec_from_file_location("thresholds_data", THRESHOLDS_PY)
    t = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(t)
    # thresholds are set by US sources only; non-US sources are supplementary suggestions (Santosh, 25 Nov 2026)
    t.check_us_only()
    keys = ["id", "route", "check", "input", "pass", "caution", "fail", "sources", "notes", "supplementary"]
    backing = sorted(t.BACKING, key=lambda r: t.role(r[3]) != "Main (US)")
    return {
        "thresholds": [{**dict.fromkeys(keys, ""), **dict(zip(keys, r))} for r in t.THRESHOLDS],
        "backing": [{**dict(zip(["key", "route", "citation", "country", "kind", "shows", "read"], r)), "role": t.role(r[3])} for r in backing],
        "to_read": [dict(zip(["route", "paper", "country"], r)) for r in t.TO_READ],
        "codes": [dict(zip(["route", "code", "issuer", "covers", "read"], r)) for r in t.CODES],
        "georgia_tests": [dict(zip(["doc", "source", "test", "value", "check"], r)) for r in t.GEORGIA],
        "states": [dict(zip(["state", "allowed", "max"], r)) for r in t.STATES],
        "state_counts": t.state_counts(),
        "fayette": {**t.PRICES, "virgin_median": st.median(t.PRICES["virgin_gab"]), "recycled_median": st.median(t.PRICES["recycled_gab"])},
    }


def main():
    (ROOT / "model").mkdir(exist_ok=True)
    (ROOT / "data").mkdir(exist_ok=True)

    train = csv("strength_model_rows.csv")
    rf = RandomForestRegressor(n_estimators=500, random_state=SEED, n_jobs=-1).fit(train[INPUTS], train["strength_mpa"])
    blob, info = pack_forest(rf)
    (ROOT / "model" / "forest.bin").write_bytes(blob)

    # Test inputs: every 7th training row, a grid around the typical mix, and random mixes inside the data ranges.
    rng = np.random.default_rng(SEED)
    lo, hi = train[INPUTS].min(), train[INPUTS].max()
    X = [list(r) for r in train[INPUTS].iloc[::7].to_numpy()]
    X += [features(350, 0.45, q, 28, 5.0) for q in range(0, 101, 5)]
    for _ in range(400 - len(X)):
        rca = float(rng.choice([0, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100]))
        X.append(features(round(float(rng.uniform(lo["cement_kg_m3"], hi["cement_kg_m3"])), 1),
                          round(float(rng.uniform(0.3, 0.7)), 2), rca, float(rng.choice([3, 7, 14, 28, 56, 90])),
                          round(float(rng.uniform(1.5, 10)), 1)))
    X = np.array(X, dtype=float)
    py = rf.predict(pd.DataFrame(X, columns=INPUTS))
    packed = predict_packed(blob, X)
    diff = float(np.abs(py - packed).max())
    assert diff < 1e-9, f"packed model differs from scikit-learn by {diff}"
    (ROOT / "model" / "check.json").write_text(json.dumps({"inputs": INPUTS, "x": X.tolist(), "python": py.tolist()}))

    typical = [float(v) for v in rf.predict(pd.DataFrame([features(350, 0.45, q, 28, 5.0) for q in range(0, 101, 5)], columns=INPUTS))]

    # ---- site.json ----
    pi = csv("prediction_interval.csv")
    energy = csv("energy_cost_by_distance.csv")
    inv = csv("practice_inventory_weekly.csv")
    absorb = train.loc[train["rca_pct"] > 0, "rca_absorption_pct"]
    raw = ["cement_kg_m3", "wc", "rca_pct", "age_days"]
    near_cols = ["study", "mix", "cement_kg_m3", "wc", "rca_pct", "age_days", "rca_absorption_pct", "abs_load", "strength_mpa"]
    studies = csv("studies_final.csv")

    def short_ref(authors, year):
        """'Lederle, R.; Selin, E.' -> 'Lederle et al. (2023)'; 'tianjiao zhao; ...' -> 'Zhao et al. (2026)'."""
        first = str(authors).split(";")[0].strip()
        name = first.split(",")[0].strip() if "," in first else first.split()[-1]
        return f"{name[:1].upper() + name[1:]} et al. ({year})"

    site = {
        "refs": {r["Study ID"]: short_ref(r["Authors"], r["Year"]) for _, r in studies.iterrows()},
        "model": {
            **info, "inputs": INPUTS, "seed": SEED, "rows": len(train), "mixes": int(train["mix_key"].nunique()),
            "studies": int(train["study"].nunique()),
            "half_width": float(pi["Half-width (MPa, median)"].iloc[0]), "coverage": float(pi["Coverage (%)"].iloc[0]),
            "range": {k: [float(train[k].min()), float(train[k].max())] for k in raw},
            "absorption_range": [float(absorb.min()), float(absorb.max())],
            "mean": {k: float(train[k].mean()) for k in INPUTS}, "std": {k: float(train[k].std()) for k in INPUTS},
            "typical_curve": {"pct": list(range(0, 101, 5)), "mpa": typical,
                              "mix": {"cement_kg_m3": 350, "wc": 0.45, "age_days": 28, "rca_absorption_pct": 5.0}},
        },
        "train": rows(train[near_cols]),
        "scores": rows(csv("strength_scores.csv")),
        "routes": rows(csv("reuse_routes.csv")),
        "energy": rows(energy),
        "georgia": rows(csv("georgia_cross_checks.csv")),
        # since 25 Nov 2026: Fayette County bid prices are the price standard; interview prices kept for comparison
        "energy_interview": rows(csv("energy_cost_interview_prices.csv")),
        **route_thresholds(),
        "inventory": rows(inv),
        "checks": rows(csv("practice_checks.csv")),
        "assumptions": rows(csv("practice_assumptions.csv")),
    }
    import site_text  # site wording (no agency-approval statements); research files unchanged
    site_text.apply(site)
    (ROOT / "data" / "site.json").write_text(json.dumps(site, ensure_ascii=False))

    rec = csv("rca_dataset_88.csv")
    (ROOT / "data" / "records.json").write_text(json.dumps({"records": rows(rec), "studies": rows(studies)}, ensure_ascii=False))

    print(f"forest.bin {len(blob) / 1e6:.2f} MB, {info}")
    print(f"packed vs scikit-learn on {len(X)} inputs: max difference {diff:.2e} MPa")
    print("typical mix, 0/25/50/75/100% RCA:", [round(typical[i], 2) for i in (0, 5, 10, 15, 20)])


if __name__ == "__main__":
    main()
