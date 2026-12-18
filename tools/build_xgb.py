"""Builds the XGBoost strength model for the CLAST website (13 Dec 2026).

Run from the clast-web folder with the app's Python:
    ..\\circrete-ai\\.venv\\Scripts\\python tools\\build_xgb.py

The model is the XGBoost of the final Step 3 notebook (CIRCRETE-AI_Step3_Final_ML.ipynb, cell 5):
300 trees, learning rate 0.05, depth 3, subsample 0.8, seed 2026, the same five inputs and the same 1,409 rows as
the random forest in model/forest.bin. It is the second model shown next to the random forest; the random forest
stays the main model for the route checks.

What it writes
  model/xgb.json   the trees (input, threshold, children, leaf value, cover) plus the base score and the
                   model's 90% range, all the browser needs
  model/check.json adds "xgb": the XGBoost prediction for the same 400 test mixes the forest check uses,
                   and "xgb_shap": XGBoost's own SHAP values for them (5 inputs, then the average)

The 90% range is computed exactly as the notebook computes it for the random forest (cell 21): for each study, the
90th percentile of the leave-one-study-out errors of all other studies; the half-width is the median of those values.
The random forest is recomputed the same way and must give the notebook's 13.78 MPa, so the method is proven.

XGBoost works in 32-bit floats: the input and the threshold are compared as float32 (go left when x < threshold),
and, starting from the base score, each tree value is added in float32 (this order gives identical results). The browser copy (assets/js/xgb.js) does the same with Math.fround.
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
from xgboost import XGBRegressor

ROOT = Path(__file__).resolve().parents[1]
APP_DATA = ROOT.parent / "circrete-ai" / "data"
STEP3 = Path(r"C:\Users\santo\Desktop\Research RCA\5 - Current Week (14-20 Nov 2026)\Step3_Model\Final_ML_Analysis")
INPUTS = ["cement_kg_m3", "wc", "rca_pct", "age_days", "abs_load"]
SEED = 2026
SETTINGS = dict(n_estimators=300, learning_rate=0.05, max_depth=3, subsample=0.8, random_state=SEED, n_jobs=4)


def range_90(pred, model):
    col = f"B | Leave one study out | {model}"
    err = (pred[col] - pred["strength_mpa"]).abs()
    half = np.empty(len(pred))
    for sid in pred["study"].unique():
        msk = (pred["study"] == sid).values
        half[msk] = np.quantile(err[~msk], 0.90)
    inside = err <= half
    mae = float(err.mean())
    return {"half_width": round(float(np.median(half)), 2), "coverage": round(float(100 * inside.mean()), 2),
            "studies_80": int((inside.groupby(pred["study"]).mean() >= 0.8).sum()), "studies": int(pred["study"].nunique()),
            "loso_mae": round(mae, 2)}


def export(model):
    raw = json.loads(model.get_booster().save_raw("json").decode())
    learner = raw["learner"]
    base = learner["learner_model_param"]["base_score"]
    base = float(str(base).strip("[]"))
    trees = []
    for t in learner["gradient_booster"]["model"]["trees"]:
        left, right = t["left_children"], t["right_children"]
        feat, cond, cover = t["split_indices"], t["split_conditions"], t["sum_hessian"]
        trees.append({"f": [(-1 if left[i] == -1 else int(feat[i])) for i in range(len(left))],
                      "v": [float(c) for c in cond], "l": left, "r": right, "c": [float(c) for c in cover]})
    return base, trees


def predict_like_browser(base, trees, X):
    """Same steps as assets/js/xgb.js, in float32."""
    out = []
    for x in np.asarray(X, dtype=np.float32):
        s = np.float32(base)  # XGBoost starts from the base score and adds each tree in float32
        for t in trees:
            i = 0
            while t["f"][i] >= 0:
                i = t["l"][i] if x[t["f"][i]] < np.float32(t["v"][i]) else t["r"][i]
            s = np.float32(s + np.float32(t["v"][i]))
        out.append(float(s))
    return np.array(out)


def shap_like_browser(base, trees, x):
    """Exact SHAP values, as XGBoost's pred_contribs: for each set S of known inputs, a tree's expected value follows
    x at splits on inputs in S and averages both children by cover (training weight) elsewhere; each input's value
    is its Shapley value over all 32 sets of the 5 inputs. Same steps as assets/js/xgb.js."""
    from itertools import combinations
    from math import factorial
    M = 5
    x = np.asarray(x, dtype=np.float32)

    def ev(t, i, S):
        if t["f"][i] < 0:
            return t["v"][i]
        f = t["f"][i]
        if f in S:
            return ev(t, t["l"][i] if x[f] < np.float32(t["v"][i]) else t["r"][i], S)
        a, b = t["l"][i], t["r"][i]
        return (t["c"][a] * ev(t, a, S) + t["c"][b] * ev(t, b, S)) / t["c"][i]

    sets = [frozenset(s) for k in range(M + 1) for s in combinations(range(M), k)]
    val = {S: sum(ev(t, 0, S) for t in trees) for S in sets}
    phi = [0.0] * M
    for j in range(M):
        for S in sets:
            if j in S:
                continue
            w = factorial(len(S)) * factorial(M - len(S) - 1) / factorial(M)
            phi[j] += w * (val[S | {j}] - val[S])
    return phi + [val[frozenset()] + base]


def main():
    train = pd.read_csv(APP_DATA / "strength_model_rows.csv")
    xgb = XGBRegressor(**SETTINGS).fit(train[INPUTS], train["strength_mpa"])
    base, trees = export(xgb)

    check = json.loads((ROOT / "model" / "check.json").read_text())
    assert check["inputs"] == INPUTS
    X = np.array(check["x"], dtype=float)
    py = xgb.predict(pd.DataFrame(X, columns=INPUTS)).astype(float)
    mine = predict_like_browser(base, trees, X)
    diff = float(np.abs(py - mine).max())
    assert diff < 1e-9, f"exported trees differ from XGBoost by {diff} MPa"

    # input drivers: our exact SHAP against XGBoost's own pred_contribs
    from xgboost import DMatrix
    ref = xgb.get_booster().predict(DMatrix(pd.DataFrame(X, columns=INPUTS)), pred_contribs=True).astype(float)
    mine_shap = np.array([shap_like_browser(base, trees, x) for x in X])
    shap_diff = float(np.abs(ref - mine_shap).max())
    assert shap_diff < 1e-3, f"drivers differ from XGBoost's SHAP by {shap_diff} MPa"
    assert float(np.abs(ref.sum(1) - py).max()) < 1e-3, "SHAP values do not add up to the prediction"

    pred = pd.read_csv(STEP3 / "outputs" / "final_model_predictions.csv")
    rf = range_90(pred, "Random forest")
    site = json.loads((ROOT / "data" / "site.json").read_text(encoding="utf-8"))
    assert abs(rf["half_width"] - round(site["model"]["half_width"], 2)) < 0.005, "range method does not reproduce the forest's 13.78 MPa"
    xr = range_90(pred, "XGBoost")

    meta = {"model": "XGBoost", "settings": {k: v for k, v in SETTINGS.items() if k != "n_jobs"}, "inputs": INPUTS,
            "rows": len(train), "studies": int(train["study"].nunique()), "trees": len(trees),
            "nodes": sum(len(t["f"]) for t in trees), "base_score": base, "average": float(ref[0, -1]), **xr,
            "source": "Final Step 3 notebook settings (cell 5); 90% range as notebook cell 21, from outputs/final_model_predictions.csv"}
    (ROOT / "model" / "xgb.json").write_text(json.dumps({"meta": meta, "trees": trees}, separators=(",", ":")))
    check["xgb"] = py.tolist()
    check["xgb_shap"] = ref.tolist()
    (ROOT / "model" / "check.json").write_text(json.dumps(check))

    typical = xgb.predict(pd.DataFrame([[350, 0.45, q, 28, 0 if q == 0 else q * 5.0 / 100] for q in (0, 25, 50, 75, 100)], columns=INPUTS))
    print(f"xgb.json {(ROOT / 'model' / 'xgb.json').stat().st_size / 1e3:.0f} kB, {len(trees)} trees, {meta['nodes']} nodes, base {base:.4f}")
    print(f"exported trees vs XGBoost on {len(X)} inputs: max difference {diff:.2e} MPa")
    print(f"drivers (SHAP) vs XGBoost pred_contribs on {len(X)} inputs: max difference {shap_diff:.2e} MPa; average (start) {ref[0, -1]:.3f} MPa")
    print("90% range, random forest (must be 13.78):", rf)
    print("90% range, XGBoost:", xr)
    print("typical mix, 0/25/50/75/100% RCA:", [round(float(v), 2) for v in typical])


if __name__ == "__main__":
    main()
