"""Refresh the non-model parts of data/site.json from ..\\circrete-ai\\data and the Step 5 thresholds file,
without retraining the model (no scikit-learn, SciPy or pandas needed).

Use it when only the energy/cost tables, Georgia inputs, route matrix or route thresholds change.
build_data.py still does everything (model included) and gives the same result for these keys.

Run:  ..\\circrete-ai\\.venv\\Scripts\\python tools\\update_site_data.py
"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_DATA = ROOT.parent / "circrete-ai" / "data"


def num(v):
    if v == "":
        return None
    try:
        return float(v) if any(c in v for c in ".eE") else int(v)
    except ValueError:
        return v


def rows(name):
    """CSV -> {"columns": [...], "rows": [[...]]}, the same shape build_data.rows() writes."""
    with open(APP_DATA / name, encoding="utf-8", newline="") as f:
        r = list(csv.reader(f))
    return {"columns": r[0], "rows": [[num(v) for v in row] for row in r[1:]]}


def main():
    # build_data imports scikit-learn at the top, so read route_thresholds() from its source instead of importing it
    src = Path(__file__).with_name("build_data.py").read_text(encoding="utf-8")
    start = src.index("THRESHOLDS_PY = ")
    end = src.index("def main():")
    ns = {"Path": Path}
    exec(src[start:end], ns)

    p = ROOT / "data" / "site.json"
    site = json.loads(p.read_text(encoding="utf-8"))
    site["routes"] = rows("reuse_routes.csv")
    site["energy"] = rows("energy_cost_by_distance.csv")
    site["georgia"] = rows("georgia_cross_checks.csv")
    site["energy_interview"] = rows("energy_cost_interview_prices.csv")
    site.update(ns["route_thresholds"]())
    import site_text
    site_text.apply(site)
    p.write_text(json.dumps(site, ensure_ascii=False), encoding="utf-8")
    print("updated", p.name, "keys:", ", ".join(site))


if __name__ == "__main__":
    main()
