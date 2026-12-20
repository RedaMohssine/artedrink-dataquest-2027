# ArteDrink · Pay discounts for results

DataQuest 2027 (Artefact × EJE, UM6P). Case: ArteDrink, water and soft drinks in Morocco, 60 key accounts, January 2015 to March 2018. Amounts are revenue in MAD; the data has no costs or margins.

**Recommendation: make permanent discounts conditional on volume.** Each rate is kept but paid as a rebate only to accounts that buy at least 95% of last year's gross sales. Campaigns stay on the invoice, for at most 26 weeks. The rule is tested first in a 12-month randomised pilot.

| Folder | Content |
|---|---|
| `presentation/` | Pitch deck (PDF, 11 slides) |
| `kpi/` | KPI dictionary (XLSX and CSV): definition, formula, sources, assumptions, limits, action |
| `platform/` | Source of the local decision platform: how to launch it, regenerate the results and rerun the model and baselines |

## Data
The raw data is confidential and **not included** in this repository, nor is any file that embeds it (built platform page, model predictions). To rerun, put `sales_rows.csv`, `invoice_head.csv` and `promo_details.csv` in a `data/` folder at the repository root (ignored by git), then follow `platform/README.md`.
