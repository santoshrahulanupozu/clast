# CLAST website

CLAST is the customer-facing prototype of the CIRCRETE-AI research project (Step 7). A customer enters their recycled
concrete aggregate (RCA) and what they need; CLAST shows the predicted strength, the possible reuse routes ranked for that
result, and the energy and cost against quarried stone.

The name: in geology a *clast* is a fragment of older rock inside a new rock, which is what RCA is. The mark is one concrete
block broken into three pieces: ember = strength, sand = reuse route, stone = energy and cost.

This is a plain HTML, CSS and JavaScript site. There is no build step and no server code: the strength model runs in the
visitor's browser, so nothing a customer types leaves the page. The earlier Streamlit version stays in `..\circrete-ai`.

## Pages

| Page | What it does |
|---|---|
| `index.html` | Home: what CLAST does, a live example, how it works, who it is for, and two doors ("I have material", "I need material") |
| `assess.html` | The main tool: inputs, strength (with 90% range and target check), ranked reuse routes, energy and cost for the quantity. Lab results can be entered, and the result saved as a batch |
| `contractor.html` | Contractor workspace: stockpile batches, their lab results (date, lab, report), where each batch can go and which tests would move it up, and a switch to list it for customers |
| `market.html` | Customer page: say what the aggregate is for, see listed batches ranked against the limits for that use, open a batch's test passport, send a demo inquiry |
| `research.html` | The research behind CLAST: model accuracy, the 2,140 test results (filter, chart, table, CSV), the 88 studies, reuse thresholds (with state DOT practice, the price standard and the backing sources), practice yard data |
| `check.html` | Runs both browser models (random forest and XGBoost) on 400 saved mixes and compares them with the Python models |

## Folder layout

```
assets/clast.css        shared look (colours, type, cards, forms, tables, charts)
assets/<page>.css       page layouts
assets/js/core.js       header, footer, theme, icons, brand mark, data loading, chart kit
assets/js/forest.js     the random forest in the browser
assets/js/xgb.js        the second model (XGBoost) in the browser
assets/js/routes.js     the route engine: test list, threshold checks, levels, tests to run, route pictures (used by
                        Assess, the contractor workspace and the customer page, so all three agree)
assets/js/batches.js    the batch store (browser storage) and the practice batches
assets/routes.css       route tiles, check rows and tests-to-run (shared)
assets/roles.css        contractor workspace and customer page
assets/js/<page>.js     page code
assets/brand/           logo and texture SVGs (from the Streamlit app)
data/site.json          everything except the records (built)
data/records.json       the 88-study dataset and study list (built)
model/forest.bin        the final strength model, 3.9 MB (built)
model/xgb.json          the second strength model (XGBoost, 300 trees), 108 kB (built)
model/check.json        400 test mixes with the Python prediction of both models (built)
tools/build_data.py     builds data/ and model/ from ..\circrete-ai\data
tools/build_xgb.py      builds model/xgb.json and adds the XGBoost predictions to model/check.json
tools/update_site_data.py  refreshes site.json without the model (prices, routes, thresholds)
tools/serve.py          local preview server
```

## Rebuild the data and model

After the Streamlit app's `data` folder changes (for example a new final model table):

```
..\circrete-ai\.venv\Scripts\python tools\build_data.py
```

It trains the final model again (random forest, 500 trees, seed 2026, the five inputs, all model rows), packs it into
`model/forest.bin`, decodes the file again and stops with an error if any prediction differs from scikit-learn.
On 24 Nov 2026 the largest difference was 3e-14 MPa, and the browser check page gave the same.

Then run `tools\build_xgb.py` (build_data.py rewrites check.json without the XGBoost predictions):

```
..\circrete-ai\.venv\Scripts\python tools\build_xgb.py
```

## Second model: XGBoost (13 Dec 2026)

- Assess shows XGBoost next to the random forest: its prediction, its own 90% range and how far the two predictions
  differ for the mix. A hollow diamond on the strength gauge marks the XGBoost value. The random forest stays the main
  model: the verdict, the route checks, the RCA curve and saved batches use it.
- Settings are those of the final Step 3 notebook (cell 5): 300 trees, learning rate 0.05, depth 3, subsample 0.8,
  seed 2026, the same five inputs and 1,409 rows. The 90% range (±13.50 MPa, 89.71% of leave-one-study-out results
  inside) is computed as the notebook computes the forest's range (cell 21); the script recomputes the forest's
  13.78 MPa the same way and stops if it does not match.
- "What drives this prediction" (14 Dec 2026): for the mix entered, how much each of the five inputs moves the XGBoost
  prediction up or down from the model's average (33.8 MPa). These are exact SHAP values, the same method as the
  research (notebook cell 19, XGBoost pred_contribs): for each of the 32 sets of known inputs, every tree's expected
  value follows the mix at splits on known inputs and averages both children by cover elsewhere, and each input gets
  its Shapley value. tools/build_xgb.py checks this against XGBoost's own values (largest difference 1.3e-5 MPa on the
  400 check mixes, from XGBoost's 32-bit rounding) and the check page repeats it in the browser. Rows keep a fixed
  order so they do not jump; the random forest is not broken down.
- The browser copy works in 32-bit floats, starting from the base score and adding each tree in order, as XGBoost
  does. On 13 Dec 2026 the largest difference from XGBoost on the 400 check mixes was 0 MPa, and the check page
  gave the same.

When only the energy and cost tables, the Georgia inputs, the route matrix or the route thresholds change, refresh
`data/site.json` without retraining (no scikit-learn needed):

```
..\circrete-ai\.venv\Scripts\python tools\update_site_data.py
```

## Route thresholds and prices (25 Nov 2026)

- Assess checks each reuse route against 20 thresholds (C1 to C7 new concrete, B1 to B8 road base, F1 to F5 engineered
  fill; F4, the recycler stockpile rule, is not shown on the page). Panel E takes optional test results (source, LA abrasion, fines, CBR, pH). A route with a failed
  threshold moves down; otherwise the order is new concrete, road base, fill. The table and its sources come from
  `Research RCA\6 - Current Week (21-27 Nov 2026)\Step5_Route_Thresholds\_build\thresholds_data.py`, the same file that
  builds the Step 5 thresholds workbook, and the Research page shows it under "Reuse thresholds".
- Prices: Fayette County's August 2024 public bids (delivered) are the standard, from Step 6 v2 (price basis 3). The
  hauler interview prices stay as a switch for comparison.

## Layout of the reuse results (29 Nov 2026)

- Assess, section 02 "Where it can go": three route tiles (best fit first), each with a drawn cross-section, a status
  pill and a bar with one segment per check. The chosen tile opens one panel with:
  - Checks: one line each (name, value, limit). Click a line for the full rule and its threshold code.
  - Tests to run: short list with the test method. Required tests are numbered; optional ones say "If needed".
    Entering a result in panel E (Lab results) ticks the test off; "Add" jumps to that box.
  - Sources and notes: a side drawer with the long route text, specifications, draft mark, reasons and every check in full.
- A sticky results bar (Strength, Reuse, Energy and cost) follows the section in view and shows the live strength.
- Research, "Reuse thresholds": five sub-tabs (Limits, Codes, Georgia data, States and prices, Sources). Limits and
  codes are short rows filtered by route; each row opens the drawer with the full text, US sources and any
  supplementary non-US note. Sources can be filtered by route or supplementary, and searched.

## Contractor and customer views (2 Dec 2026)

The question behind it: a contractor may already have lab tests showing a batch meets a limit. Those results should
count, and the customer should see them.

- Contractor (`contractor.html`): each stockpile lot is a batch (lot ID, product, source, tonnes, produced date). Lab
  results are entered per test with the date, lab and report file name (only the name is kept). Every change re-runs the
  route checks; the page shows where the batch can go (meets the limits, passes so far, caution, fails), the tests that
  would move it up, and a short note when a result changes a route. A result dated before the lot was produced is
  flagged; future dates are refused.
- Listing: a batch can be listed only when every result has a date and a lab. If a later edit removes either, the
  batch is taken off the list.
- Assess: panel E has more optional results (trial batch strength, harmful material, foreign material, sulfate). A
  measured trial batch (ASTM C39, 28 days) outranks the model prediction for strength. "Save as batch" stores the inputs,
  results and prediction; a batch opened from the workspace can be updated from Assess. The saved prediction counts only
  while the target, RCA share and absorption still match.
- Customer (`market.html`): choose road base, new concrete or engineered fill, plus project details for road base (metal
  pipe nearby, high-sulfate soil). Listed batches are ranked: meets the limits first, then fully tested
  batches with a caution, then batches still being tested; ties go to more required tests on file, then more reports.
  Each batch opens a test passport: every check with the result behind it (method, date, lab, report on file), what is
  still to ask for, and a download.
- Trust: results are reported by the supplier. CLAST compares them with the published limits; it does not verify lab
  reports. The page says this in the passport.
- New tests in the engine: trial strength (C1), harmful material and clay lumps (C7), the five GDOT demolition-source
  rules (B1: CBR, asbestos, lead, non-hazardous certificate, solid-waste permit), foreign material total and largest
  single (B7), sulfate (B8) and the clean concrete check (F1).
- Storage: batches are saved in this browser only (`localStorage`, key `clast-batches-v1`), so one person can switch
  between the two views. Four practice batches for "Practice Yard A" are simulated, not real lab reports; "Restore
  practice batches" puts them back. A real service would need accounts and a server.
- Not done: ACI 318 required average strength (f'cr) for trial batches. A trial batch now only has to reach the
  target; adding the margin needs a source row in the threshold table first.

## Site wording (2 Dec 2026)

The pages carry no agency-approval lines (for example "GDOT does not list RCA") and no prototype or disclaimer
lines; the paper covers that. Checks show the value, the limit and its source. `tools/site_text.py` takes such
statements out of `data/site.json` when it is built; the research files keep the full record.

## Preview

```
..\circrete-ai\.venv\Scripts\python tools\serve.py
```

Then open http://localhost:8600. Opening the HTML files straight from the folder does not work, because browsers block
loading the data files from `file://`.

## Hosting

Any static host works (GitHub Pages, Netlify, Cloudflare Pages): upload the whole folder. Not published yet; publishing
needs Dr. Fanijo's and the project's OK.

## Notes

- Demonstration only, not a commercial service. Reuse-route marks are drafts under review. Structural uses are not
  approved from AI predictions alone.
- Fonts load from Google Fonts (Space Grotesk, IBM Plex Sans, IBM Plex Mono); everything else is in this folder.
- Light and dark themes follow the visitor's system setting, with a switch in the header.
