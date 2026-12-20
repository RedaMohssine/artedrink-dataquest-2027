# ArteDrink Atlas v8: local platform

An offline decision tool for the DataQuest 2027 case (Artefact × EJE). It supports one recommendation: **make permanent discounts conditional on volume**. Each rate is kept but paid as a rebate only to accounts that buy at least 95% of last year's gross sales. Campaigns stay unchanged.

## Open the platform
**In this public repository the built page is not included**: it embeds aggregates of the client's confidential data. Build it from the raw data (below), then open `ArteDrink_Platform_v8.html` in Chrome or Edge (double-click it). It needs no server, no internet connection and no installation. Every number on the page is recalculated in the browser when a filter changes.

| Tab | Content |
|---|---|
| Decision | Value in MAD and % of the discount budget, accounts below target, value by customer reaction |
| Evidence | Discounts by type, discount rises vs growth, rotation inside a branch, shrinking accounts after a discount cut |
| Tests | Test 1 (same KPI under 4 references); Test 2 (LightGBM and Ridge vs two rules, walk-forward, bootstrap) |
| Guide | Data rules and KPI dictionary |

Live demo: change the branch, the target (95% → 90%) or the reaction slider (0.5% → 1%, which is the break-even).

## Rebuild from the raw data
The raw data is **not included** and must never be sent to an external service. Put `sales_rows.csv`, `invoice_head.csv` and `promo_details.csv` in a folder, for example `../../data`, then run:

```
python -m pip install -r requirements.txt
python run_model.py ../../data        # Test 2: walk-forward models and baselines -> model_predictions.json (~1 min)
python build_platform.py ../../data   # aggregates + page -> ArteDrink_Platform_v8.html
```

To print the key figures to the console (Node.js required):

```
python build_platform.py ../../data --check
node check_engine.js
```

Expected figures (2017-18, default filters):
- 43,297 MAD withheld from 20 accounts, 10.7% of the 405,641 MAD budget; +21,649 MAD at 0.5% per point.
- Test 1: 10.7 / 10.8 / 14.1 / 19.8%.
- Test 2, branch × channel, recent third: LightGBM 22.6% vs MA13 30.6% WAPE.

## Files
- `common.py`: loads the data and classifies the promotion episodes (team rule: gaps over 8 weeks, permanent over 26 weeks, flash 4 weeks or less, account deal for 1–2 users).
- `run_model.py`: Test 2. MA13 and same-quarter-last-year rules, Ridge and LightGBM, 17 walk-forward origins.
- `build_platform.py`: weekly and monthly aggregates by account × brand × branch, plus the model results, embedded in the page.
- `engine.js`: all calculations (decision, test 1, test 2 bootstrap, evidence).
- `app.js`, `template.html`, `style.css`: the interface.
- `model_predictions.json` (generated, not in this repo): Test 2 forecasts per account and origin.
- `ArteDrink_KPI_dictionary.csv`: the KPI dictionary shown in the Guide tab.

## Limits
- Revenue in MAD, never profit: the data has no costs or margins.
- Results are associations, not causes. The proposed pilot provides the control group.
- Only applied promotions are recorded. March 2018 is incomplete and excluded.

Confidential: the HTML contains aggregates of the client's data. Keep it local.
