# NeuroSpark ML methodology and status

## Autism: exploratory proxy-label experiments

### Outcome definition and limitation

Each supplied cohort has `Class/ASD` values `NO`/`YES`. EDA verifies that `result = sum(A1_Score, ..., A10_Score)` and the observed label is `YES` for score ≥7, otherwise `NO`. This is a deterministic questionnaire-score threshold, not an independent clinical diagnosis/reference assessment. The experiments predict the proxy label only; no result is clinical accuracy or evidence of screening validity.

### Leakage controls

The outcome `Class/ASD`, score `result`, and all ten questionnaire answer columns are excluded from predictors. The answer columns are excluded because they create the score and threshold outcome. Only ancillary/context features can enter the pipeline. Exact duplicate complete rows and missing-target rows are dropped. Feature columns are reviewed in the workbench and fixed for the experiment.

### Preprocessing and candidates

Run each cohort separately. The candidate set is Logistic Regression, Random Forest and XGBoost. Numeric missing values use median imputation; categorical missing values use most-frequent imputation followed by one-hot encoding with unknown values ignored. Numeric values are standardized for Logistic Regression. All transformations are inside scikit-learn pipelines, fit separately within CV folds. Balanced sample weights are applied at each estimator fit.

### Split and metrics

A stratified random holdout is reserved before stratified 2–5 fold CV on training rows. Select the candidate using CV macro F1, then CV accuracy; holdout results are reported afterward. Binary metrics use a selected positive class and include accuracy, precision, recall/sensitivity, specificity, F1, ROC-AUC when computable, and a confusion matrix. Bootstrap/confidence intervals, calibration/Brier score, false-positive review, subgroup evaluations and external validation are not implemented. There is no participant ID, so no participant-grouped split is possible. Row-level estimates are exploratory and may not generalize.

The prototype does not present an individual risk result. Per-cohort serialized pipelines are written only after a user acknowledges the proxy-label limitation. Artifacts are git-ignored.

## Dyslexia: architecture prepared; fitting blocked

Candidate architecture is CART, Random Forest and SVM. Required data contract includes age, tested language, letter-sound accuracy, word recognition accuracy, spelling accuracy, reading fluency using a documented timed protocol, phonological-awareness accuracy, independent professionally reviewed reference label, and pseudonymous participant ID. Optional language exposure, consistently coded errors, and response time require collection protocol metadata. `participant_id` and any post-assessment decision/source fields are grouping/audit fields, never predictors.

Preprocessing plan: validate/licensing and label provenance; inspect missingness, duplicates, distributions and language/age coverage; split by participant; fit numeric/categorical imputers, one-hot encoding and SVM scaling inside training folds; retain an untouched participant-level test cohort; compare models on training-only CV; evaluate per-language/age subgroups only when sample sizes permit. Report sensitivity, specificity, precision, recall, F1, ROC-AUC where suitable, confusion matrices, calibration/Brier score where meaningful, and uncertainty intervals. No Dyslexia data, outcomes, metrics, or trained artifact currently exist. The app only presents a readiness/data-intake interface.

## Explainability and reporting

Optional SHAP permutation summaries apply only to an actually fitted Autism model and a small sample. They explain fitted-model output contributions, not medical causes or valid clinical evidence. No SHAP claim is made for Dyslexia until that module has suitable data and model evaluation. PDF export is aggregate-only and includes the experimental label caveat; do not include individual rows or infer a diagnosis.

## Deviations from proposed paper

- The paper proposes participant-level splits, but files lack participant IDs; current Autism evaluation uses row-level stratified splits and discloses this limitation.
- The paper proposes calibration, confidence intervals, false-positive/negative review, subgroup assessment and usability/expert comprehension checks; these are not yet implemented.
- The paper’s Autism proposal mentions reviewed caregiver observations and potential future voice input; supplied files instead contain AQ-10 responses and demographics. Voice is not used.
- The paper’s Dyslexia proposal requires age-appropriate visual/auditory literacy tasks and validated language adaptation; there is no corresponding data in this workspace.
- Current default split/hyperparameters are prototype choices, not claimed as reproduction of a specific paper experiment.
