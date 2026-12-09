# NeuroSpark system architecture

## Existing application

The existing product UI remains the Next.js App Router application under `app/` and `components/`. The research workbench is an additive local Streamlit process launched separately with `streamlit run streamlit_app.py`; it does not replace or rewrite the Next.js interface.

## Data and experiment boundaries

```mermaid
flowchart TD
  UI[Streamlit research workbench]
  subgraph Autism
    C[Children ARFF] --> CE[EDA + cohort-specific preprocessing]
    A[Adolescent ARFF] --> AE[EDA + cohort-specific preprocessing]
    D[Adult ARFF] --> DE[EDA + cohort-specific preprocessing]
    CE --> CM[LR / Random Forest / XGBoost]
    AE --> CM
    DE --> CM
    CM --> CR[Exploratory metrics + confusion matrix + PDF]
  end
  subgraph Dyslexia
    DS[Future literacy dataset + independent reference label] --> DV[Schema, permission, and quality gate]
    DV --> DM[CART / Random Forest / SVM]
    DM --> DR[Metrics + explanations + report, only after validation]
  end
  UI --> Autism
  UI --> Dyslexia
```

Autism cohorts are analyzed and persisted separately. Dyslexia has its own feature/data contract and candidate set but is not trainable until suitable data and labels are provided. No Autism records are reused as Dyslexia examples.

## Data path

1. Read the selected ARFF file without modifying the source.
2. Show schema, missing values, exact duplicates, target counts, age distribution, and data dictionary.
3. For exploratory Autism experiments, remove exact duplicate records and rows without a target.
4. Permanently exclude `result` and `A1_Score` through `A10_Score` from features because the target `Class/ASD` is generated from their threshold rule.
5. Fit imputation, one-hot encoding, and applicable scaling within CV folds.
6. Reserve a stratified holdout before train-only stratified CV; select candidates on CV macro F1, then CV accuracy; evaluate after selection.
7. Save a per-cohort pipeline under `artifacts/<cohort>/autism/` only after a user explicitly acknowledges the proxy-label limitation.

No patient-facing prediction endpoint is connected to these experimental artifacts.
