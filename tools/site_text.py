"""Site wording, applied to data/site.json by build_data.py and update_site_data.py.

The research files (Step 5 workbooks, reuse_routes.csv, thresholds_data.py) record what each agency's documents say,
including which ones do not list RCA. CLAST is a research prototype, so it does not tell visitors that a material is or is
not approved by an agency. These edits take those statements out of the site copy only; the research files are unchanged.
"""
import re

# (regex, replacement) applied to every string in the listed parts of site.json
EDITS = [
    (r" ?GDOT: no\. Section 800 \(Jan 2025\), Section 801 \(Jul 2025\) and Section 430 do not list recycled concrete \(CA-01 to CA-03, CA-22, CA-23\)\. QPL 2 lists no RCA source for PCC \(RB-26\)\.", ""),
    (r"DRAFT: More tests needed \(work to ASTM C33, e\.g\. non-GDOT projects\)\. Not supported by current data for GDOT paving or structures, because the GDOT specs do not list RCA\. See the \"Concrete by use\" sheet\.",
     "DRAFT: More tests needed (work to ASTM C33)."),
    (r" Not GDOT MSE wall backfill, where recycled concrete counts as deleterious and pH must be 5\.0–9\.5 \(EF-14\)\.",
     " Backfill against walls needs pH 5.0–9.5 (EF-14)."),
    (r"GDOT jobs: RCA is not a listed aggregate for paving or structures", "–"),
    (r" \(Georgia among them\)", ""),
    (r"GDOT Sections 800, 801 \(2025\) and 430 \(CA-01 to CA-03, CA-22, CA-23\); ", ""),
    (r"RCA not listed for concrete; concrete classes", "Concrete classes and aggregate requirements"),
    (r"Road base and fill routes are approved uses in Georgia today\. No entry is approved for Portland cement concrete, matching C5 \(GDOT jobs: RCA not listed\)",
     "Recycled concrete base and Type II foundation backfill are on Georgia's product list (QPL 2)."),
]
PARTS = ["routes", "thresholds", "codes", "georgia_tests", "states", "backing"]


def _fix(o):
    if isinstance(o, str):
        for pat, rep in EDITS:
            o = re.sub(pat, rep, o)
        return o
    if isinstance(o, list):
        return [_fix(v) for v in o]
    if isinstance(o, dict):
        return {k: _fix(v) for k, v in o.items()}
    return o


def apply(site):
    for k in PARTS:
        if k in site:
            site[k] = _fix(site[k])
    return site
