"""Optional NeuroSpark Streamlit research workbench; the existing Next.js app remains unchanged."""

from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

import matplotlib.pyplot as plt
import pandas as pd
import seaborn as sns
import streamlit as st

from neuro_ml.data import (
    AUTISM_FIELD_DICTIONARY,
    age_summary,
    dataset_profile,
    load_uploaded_dataset,
    prepare_features,
    target_counts,
)
from neuro_ml.dyslexia import DYSLEXIA_FEATURES, dyslexia_readiness_message
from neuro_ml.models import TrainingResult, model_names, train_and_compare
from neuro_ml.reporting import create_model_report


st.set_page_config(page_title="NeuroSpark · Research Workbench", page_icon="🧠", layout="wide")
st.markdown(
    """
    <style>
    .stApp { background: linear-gradient(180deg, #f7fbff 0%, #ffffff 360px); color: #102640; }
    [data-testid="stHeader"] { background: transparent; color: #102640; }
    .ns-banner { background:#fff8e9; border:1px solid #f1dfb8; color:#76591e; padding:14px 18px; border-radius:14px; }
    .ns-banner strong { color:#5d4311; }
    .ns-caption { color:#4f6278; }
    </style>
    """,
    unsafe_allow_html=True,
)

st.title("NeuroSpark · Experimental research workbench")
st.markdown(
    '<div class="ns-banner"><strong>Educational research prototype only.</strong> Not a diagnostic device, validated screening tool, or substitute for professional assessment. Do not upload identifiable or sensitive personal data. Feature contributions are model explanations, not medical causes.</div>',
    unsafe_allow_html=True,
)
st.caption("This is an optional companion to the existing Next.js demonstration. Autism and Dyslexia data, preprocessing, candidate models, artifacts, and results are kept in separate module workflows.")


def _read_upload(uploaded_file: Any, state_key: str) -> pd.DataFrame | None:
    if uploaded_file is None:
        return None
    raw = uploaded_file.getvalue()
    fingerprint = hashlib.sha256(raw).hexdigest()
    previous_fingerprint = st.session_state.get(f"{state_key}_fingerprint")
    if previous_fingerprint != fingerprint:
        st.session_state[f"{state_key}_fingerprint"] = fingerprint
        st.session_state.pop(f"{state_key}_result", None)
    try:
        return load_uploaded_dataset(uploaded_file.name, raw)
    except Exception as error:
        st.error(f"Could not read the uploaded file: {error}")
        return None


def _render_eda(frame: pd.DataFrame, key: str) -> None:
    profile = dataset_profile(frame)
    first, second, third = st.columns(3)
    first.metric("Rows", profile["rows"])
    second.metric("Columns", profile["columns"])
    third.metric("Exact duplicate rows", profile["duplicate_rows"])
    st.subheader("Schema and missingness")
    schema = pd.DataFrame({"column": frame.columns, "dtype": frame.dtypes.astype(str).values, "missing": frame.isna().sum().values, "missing %": (frame.isna().mean().values * 100).round(2)})
    st.dataframe(schema, width="stretch", hide_index=True)
    st.subheader("Select an observed label to inspect class balance")
    target = st.selectbox("Target / label column (required for class balance)", options=[""] + list(frame.columns), key=f"{key}_eda_target")
    if target:
        counts = target_counts(frame, target)
        left, right = st.columns([1, 1])
        with left:
            st.dataframe(counts.rename("rows").to_frame(), width="stretch")
        with right:
            figure, axis = plt.subplots(figsize=(6, 3.2))
            counts.plot(kind="bar", ax=axis, color="#4a91e2")
            axis.set_title("Observed label counts")
            axis.set_xlabel(target)
            axis.set_ylabel("Rows")
            figure.tight_layout()
            st.pyplot(figure, clear_figure=True)
            plt.close(figure)
    age_options = ["No age field selected"] + list(frame.columns)
    age_column = st.selectbox("Optional age or age-group field", age_options, key=f"{key}_age")
    if age_column != age_options[0]:
        summary = age_summary(frame, age_column)
        if summary is not None:
            st.caption("Age summary reflects the uploaded values as provided; the app does not infer age bands or suitability.")
            st.dataframe(summary, width="stretch")
    with st.expander("Numeric summary"):
        numeric = profile["numeric_summary"]
        st.dataframe(numeric, width="stretch") if not numeric.empty else st.info("No numeric columns were detected.")
    with st.expander("Categorical summary"):
        categorical = profile["categorical_summary"]
        st.dataframe(categorical, width="stretch") if not categorical.empty else st.info("No categorical columns were detected.")
    st.caption("EDA describes only this upload. No dataset is bundled, merged, inferred, or synthesized by this app.")


def _plot_evaluation(result: TrainingResult, selected_model: str) -> None:
    metrics = result.evaluations[selected_model]
    shown_metrics = ["accuracy", "precision", "recall", "specificity", "f1", "roc_auc"]
    metric_columns = st.columns(len(shown_metrics))
    for column, metric in zip(metric_columns, shown_metrics):
        value = metrics[metric]
        column.metric(metric.replace("_", " ").title(), "N/A" if value is None else f"{value:.3f}")
    st.caption("Binary precision/recall/F1 use the positive class selected at training. Multiclass values are macro averages; specificity is macro one-vs-rest. ROC-AUC is omitted when it cannot be computed.")

    matrix = metrics["confusion_matrix"]
    figure, axis = plt.subplots(figsize=(5.8, 4.2))
    sns.heatmap(matrix, annot=True, fmt="d", cmap="Blues", cbar=False, xticklabels=result.class_names, yticklabels=result.class_names, ax=axis)
    axis.set_title(f"{selected_model} · holdout confusion matrix")
    axis.set_xlabel("Predicted label")
    axis.set_ylabel("Observed label")
    figure.tight_layout()
    st.pyplot(figure, clear_figure=True)
    plt.close(figure)


def _render_shap(result: TrainingResult) -> None:
    st.subheader("SHAP model explanation (experimental)")
    st.caption("SHAP values describe how this fitted model's output changes with input features. They are not medical causes, diagnoses, screening results, or evidence of clinical relevance.")
    if not st.button("Calculate SHAP summary", key=f"{result.module}_shap_button"):
        return
    try:
        import shap

        pipeline = result.best_model
        preprocessor = pipeline.named_steps["preprocessor"]
        classifier = pipeline.named_steps["classifier"]
        transformed = preprocessor.transform(result.X_test)
        if hasattr(transformed, "toarray"):
            transformed = transformed.toarray()
        feature_names = preprocessor.get_feature_names_out().tolist()
        if len(feature_names) > 80:
            st.warning("SHAP was not run: this upload expands to more than 80 encoded features. Review categories/features or use a smaller, justified feature set.")
            return
        training_background = preprocessor.transform(result.X_train.iloc[: min(20, len(result.X_train))])
        if hasattr(training_background, "toarray"):
            training_background = training_background.toarray()
        sample = transformed[: min(6, len(transformed))]
        background = training_background
        class_index = (
            result.class_names.index(result.positive_class)
            if result.positive_class in result.class_names
            else 0
        )
        predictor = lambda values: classifier.predict_proba(values)[:, class_index]
        masker = shap.maskers.Independent(background, max_samples=len(background))
        explainer = shap.Explainer(predictor, masker, algorithm="permutation", feature_names=feature_names)
        explanations = explainer(sample, max_evals=max(2 * len(feature_names) + 1, 100))
        shap.plots.bar(explanations, max_display=15, show=False)
        figure = plt.gcf()
        st.pyplot(figure, clear_figure=True)
        plt.close(figure)
    except Exception as error:
        st.error(f"SHAP could not explain this model/data combination: {error}")


def _render_training_result(result: TrainingResult, dataset_name: str, module: str) -> None:
    st.success(f"Exploratory experiment completed for the {module.title()} module. This is not a clinical screening result.")
    st.write(f"Best candidate chosen on train-only cross-validation: **{result.best_model_name}**")
    st.write(f"Saved fitted preprocessing + model pipeline: `{result.artifact_path}`")
    st.caption(f"Split: {result.split_summary['train_rows']} training rows, {result.split_summary['test_rows']} held-out rows, {result.split_summary['cv_folds']}-fold stratified CV. The holdout was not used for model selection.")
    st.subheader("Candidate comparison")
    st.dataframe(result.comparison, width="stretch", hide_index=True)
    chart = result.comparison.set_index("model")[["CV macro F1 (train only)", "Holdout F1"]]
    st.bar_chart(chart)
    selected_model = st.selectbox("Inspect holdout evaluation", list(result.evaluations), key=f"{module}_evaluation_model")
    _plot_evaluation(result, selected_model)
    _render_shap(result)
    report_bytes = create_model_report(result, dataset_name)
    st.download_button(
        "Download aggregate PDF report",
        data=report_bytes,
        file_name=f"neurospark-{module}-experimental-report.pdf",
        mime="application/pdf",
        key=f"{module}_report",
    )
    st.info("These metrics describe prediction of this dataset's questionnaire-threshold label from ancillary fields only. They are not clinical accuracy, diagnostic performance, or a prediction for any individual.")


AUTISM_DATASETS = {
    "Children (4–11)": ("children", "Autism-Child-Data.arff"),
    "Adolescent (12–16)": ("adolescent", "Autism-Adolescent-Data.arff"),
    "Adult": ("adult", "Autism-Adult-Data.arff"),
}


def _load_autism_cohort(key: str) -> pd.DataFrame:
    folder, filename = AUTISM_DATASETS[key]
    path = Path(__file__).parent / "datasets" / folder / filename
    return load_uploaded_dataset(path.name, path.read_bytes())


def _render_autism_eda(cohort: str) -> pd.DataFrame:
    frame = _load_autism_cohort(cohort)
    profile = dataset_profile(frame)
    st.subheader(cohort)
    metrics = st.columns(4)
    metrics[0].metric("Rows", profile["rows"])
    metrics[1].metric("Features", profile["columns"])
    metrics[2].metric("Exact duplicate rows", profile["duplicate_rows"])
    metrics[3].metric("Missing cells", int(frame.isna().sum().sum()))
    st.caption("Loaded directly from the matching age-group ARFF file. Cohorts are not merged.")

    schema = pd.DataFrame(
        {
            "field": frame.columns,
            "ARFF/Pandas type": frame.dtypes.astype(str).values,
            "missing": frame.isna().sum().values,
            "missing %": (frame.isna().mean().values * 100).round(2),
            "description": [AUTISM_FIELD_DICTIONARY.get(name, "No verified description.") for name in frame.columns],
        }
    )
    with st.expander("Dataset dictionary and missingness", expanded=True):
        st.dataframe(schema, width="stretch", hide_index=True)

    left, right = st.columns(2)
    with left:
        counts = target_counts(frame, "Class/ASD")
        figure, axis = plt.subplots(figsize=(5.4, 3.2))
        counts.reindex(["NO", "YES"]).plot(kind="bar", color=["#8cb8e8", "#397ed0"], ax=axis)
        axis.set_title("Questionnaire-threshold label counts")
        axis.set_xlabel("Class/ASD (not a diagnosis)")
        axis.set_ylabel("Rows")
        figure.tight_layout()
        st.pyplot(figure, clear_figure=True)
        plt.close(figure)
        st.dataframe(counts.rename("rows").to_frame(), width="stretch")
    with right:
        figure, axis = plt.subplots(figsize=(5.4, 3.2))
        axis.hist(pd.to_numeric(frame["age"], errors="coerce").dropna().to_numpy(), bins="auto", color="#4a91e2")
        axis.set_title("Observed age distribution (years)")
        axis.set_xlabel("Age as recorded")
        axis.set_ylabel("Rows")
        figure.tight_layout()
        st.pyplot(figure, clear_figure=True)
        plt.close(figure)
        age = pd.to_numeric(frame["age"], errors="coerce")
        st.write({"age_min": age.min(), "age_max": age.max(), "age_missing": int(age.isna().sum()), "age_desc": frame["age_desc"].value_counts(dropna=False).to_dict()})
        if (age > 100).any() or (age < 4).any():
            st.error("Age values outside the expected cohort require source review; they are not silently corrected.")

    missing = frame.isna().sum().loc[lambda values: values > 0].sort_values(ascending=False)
    if not missing.empty:
        figure, axis = plt.subplots(figsize=(8, 2.8))
        missing.plot(kind="bar", color="#e4a95c", ax=axis)
        axis.set_title("Missing cells by field")
        axis.set_ylabel("Missing rows")
        figure.tight_layout()
        st.pyplot(figure, clear_figure=True)
        plt.close(figure)
    with st.expander("Raw preview"):
        st.dataframe(frame.head(12), width="stretch")
    return frame


def _render_autism_training() -> None:
    st.header("Autism · separate exploratory cohort experiments")
    st.warning(
        "TARGET LIMITATION: Class/ASD is deterministically derived from the ten AQ questionnaire answers "
        "(observed NO for scores 0–6, YES for scores 7–10). It is not an independent clinical diagnosis. "
        "These experiments only predict that dataset-specific threshold label from ancillary fields; metrics are not clinical accuracy."
    )
    st.write("Candidate models: " + " · ".join(model_names("autism")))
    cohort = st.selectbox("Choose one cohort (never merged)", list(AUTISM_DATASETS), key="autism_train_cohort")
    frame = _load_autism_cohort(cohort)
    counts = target_counts(frame, "Class/ASD")
    positive = st.selectbox("Positive label for binary sensitivity, precision, F1, specificity and ROC-AUC", ["YES", "NO"], key="autism_positive_class")
    locked_exclusions = ["result", *[f"A{index}_Score" for index in range(1, 11)]]
    st.write("Locked out of predictors: " + ", ".join(locked_exclusions) + ". The questionnaire answers are excluded too because they generate the target label.")
    optional_exclusions = st.multiselect(
        "Additional fields to exclude (e.g. cohort constants or sensitive/context variables)",
        options=[column for column in frame.columns if column not in locked_exclusions and column != "Class/ASD"],
        default=[
            column
            for column in ["age_desc", "ethnicity", "contry_of_res", "age"]
            if column in frame.columns and (column != "age" or cohort == "Adult")
        ],
        key="autism_additional_exclusions",
    )
    st.caption(f"Raw labels: {counts.to_dict()}; raw exact duplicates: {int(frame.duplicated().sum())}. Exact duplicates and unlabeled records will be removed; missing predictor values are imputed inside each fold. Country/ethnicity are excluded by default; adult age is excluded pending review of the age-383 outlier.")
    st.error("No participant ID is present. The requested participant-grouped split cannot be guaranteed; these row-level results are exploratory only.")
    confirm = st.checkbox("I understand this predicts a score-derived proxy label, not autism diagnosis or clinical risk.", key="autism_proxy_ack")
    if st.button("Run exploratory per-cohort comparison", type="primary", disabled=not confirm, key="autism_run"):
        try:
            exclusions = [*locked_exclusions, *optional_exclusions]
            features, labels, cleaning = prepare_features(frame, "Class/ASD", exclusions)
            if not set(exclusions).isdisjoint(features.columns):
                raise ValueError("Leakage exclusion check failed; no training was started.")
            result = train_and_compare(
                module="autism",
                features=features,
                labels=labels,
                target="Class/ASD",
                excluded_columns=exclusions,
                positive_class=positive,
                artifact_directory=Path("artifacts") / AUTISM_DATASETS[cohort][0],
            )
            st.session_state[f"autism_{AUTISM_DATASETS[cohort][0]}_result"] = result
            st.session_state[f"autism_{AUTISM_DATASETS[cohort][0]}_cleaning"] = cleaning
        except Exception as error:
            st.error(f"Exploratory comparison did not complete: {error}")
    dataset_key = AUTISM_DATASETS[cohort][0]
    result = st.session_state.get(f"autism_{dataset_key}_result")
    if result is not None:
        cleaning = st.session_state.get(f"autism_{dataset_key}_cleaning", {})
        st.caption(f"Cleaning for this run: {cleaning}")
        _render_training_result(result, AUTISM_DATASETS[cohort][1], "autism")


def _render_dyslexia() -> None:
    st.header("Dyslexia · preparation only")
    st.warning(dyslexia_readiness_message())
    st.write("Candidate architecture, not run: " + " · ".join(model_names("dyslexia")))
    st.write("Proposed independent flow: one row per participant and age-appropriate standardized literacy task results; participant-grouped split; imputation/encoding/scaling fit only within training folds; reserve an untouched test set; evaluate per-language and age subgroup only with adequate sample sizes.")
    st.subheader("Required data contract")
    st.dataframe(
        pd.DataFrame(
            [{"field": item.name, "required": item.required, "meaning / collection notes": item.description} for item in DYSLEXIA_FEATURES]
        ),
        width="stretch",
        hide_index=True,
    )
    st.subheader("Optional dataset intake / schema review")
    upload = st.file_uploader("Upload a permitted Dyslexia research dataset for inspection only", type=["arff", "csv", "xlsx", "xls"], key="dyslexia_intake")
    if upload is None:
        st.error("No Dyslexia dataset is available. Do not train on the Autism AQ-10 datasets, caregiver conversation prompts, fabricated rows, or labels inferred only from questionnaire thresholds.")
        return
    try:
        data = load_uploaded_dataset(upload.name, upload.getvalue())
    except Exception as error:
        st.error(f"Dataset could not be read: {error}")
        return
    if data.empty:
        st.error("The uploaded table has no data rows.")
        return
    profile = dataset_profile(data)
    stats = st.columns(3)
    stats[0].metric("Rows", profile["rows"])
    stats[1].metric("Columns", profile["columns"])
    stats[2].metric("Exact duplicate rows", profile["duplicate_rows"])
    readiness = dyslexia_readiness_message(data)
    missing_requirements = validate_dyslexia_schema(data)
    st.write(readiness)
    st.dataframe(
        pd.DataFrame(
            {
                "field": data.columns,
                "type": data.dtypes.astype(str).values,
                "missing": data.isna().sum().values,
                "missing %": (data.isna().mean().values * 100).round(2),
            }
        ),
        width="stretch",
        hide_index=True,
    )
    if missing_requirements:
        st.warning("Missing required columns: " + ", ".join(missing_requirements))
    if "reference_label" in data.columns:
        st.subheader("Observed reference-label counts (not an evaluation result)")
        st.dataframe(data["reference_label"].value_counts(dropna=False).rename("rows").to_frame(), width="stretch")
    if "age_years" in data.columns:
        st.write({"age_min": pd.to_numeric(data["age_years"], errors="coerce").min(), "age_max": pd.to_numeric(data["age_years"], errors="coerce").max(), "age_missing": int(data["age_years"].isna().sum())})
    if "language" in data.columns:
        st.write({"language_counts": data["language"].value_counts(dropna=False).to_dict()})
    with st.expander("Preview uploaded rows (verify no identifiers or sensitive data)"):
        st.dataframe(data.head(10), width="stretch")
    st.error("Inspection only: this interface does not train Dyslexia models. Independent labels, permissions, task validation, cohort suitability, and participant-level split feasibility must be reviewed first.")


overview_tab, eda_tab, autism_tab, dyslexia_tab, methods_tab = st.tabs(
    ["Overview", "Dataset & EDA", "Autism ML", "Dyslexia ML", "Methods & limits"]
)

with overview_tab:
    st.subheader("Submission demonstration · data-backed where available")
    st.markdown("- **Autism:** children, adolescent, and adult ARFF cohorts remain separate; candidate comparison is an exploratory test of ancillary-feature prediction of the questionnaire threshold label.\n- **Dyslexia:** independent feature contract and model architecture are prepared; acquisition and validation are pending, so no Dyslexia training is available.")
    st.info("All Autism labels are questionnaire-score threshold labels, not independent diagnoses. Any model metrics are experimental statistics for this specific proxy outcome and must not be described as clinical accuracy.")
    st.caption("The current Next.js project remains intact. This is its optional Streamlit research companion.")
    st.markdown("**Dataset citation:** the Adult file matches the [UCI Autism Screening Adult dataset](https://archive.ics.uci.edu/dataset/426/autism%2Bscreening%2Badult), DOI 10.24432/C5F019, CC BY 4.0. The local adolescent and child descriptions cite the Machine Learning Repository but do not include separate licence text; verify those terms before redistribution.")

with eda_tab:
    st.subheader("Autism dataset EDA · cohorts kept separate")
    eda_tabs = st.tabs(list(AUTISM_DATASETS))
    for eda_tab_item, cohort_name in zip(eda_tabs, AUTISM_DATASETS):
        with eda_tab_item:
            _render_autism_eda(cohort_name)

with autism_tab:
    _render_autism_training()

with dyslexia_tab:
    _render_dyslexia()

with methods_tab:
    st.subheader("Current reproducible workflow")
    st.markdown(
        """
        1. Autism experiments run one cohort at a time; the datasets are not merged.
        2. Exact duplicate rows are removed; missing labels are dropped. Median numeric and most-frequent categorical imputation, one-hot encoding, and model-specific numeric scaling are fit inside each training-fold pipeline.
        3. `result` and all ten `A1_Score`–`A10_Score` predictors are locked out because `result` is their sum and `Class/ASD` is threshold-derived from that score.
        4. A stratified random holdout is reserved before train-only stratified 2–5-fold CV. Model selection uses CV macro F1, then CV accuracy; holdout metrics are reported afterward. Balanced sample weights are applied in each fit.
        5. Binary metrics use a user-selected positive label. Specificity is the true-negative rate for its complementary class; ROC-AUC is computed against the selected positive class.
        6. Pipelines are saved per Autism cohort after experiments under `artifacts/<cohort>/autism/best_pipeline.joblib`; each run result shown in the session corresponds to the selected cohort.
        7. Dyslexia is blocked pending literacy data and an independent professionally grounded reference label; the Autism data are never repurposed for it.
        """
    )
    st.subheader("Paper alignment and deviations")
    st.write("The proposal calls for independent pathways, age-appropriate tasks, participant-level splitting, a final untouched test set, confidence intervals, calibration, subgroup checks, and independent reference labels. Current Autism files only contain AQ-10 responses, demographics, a screening sum and a threshold-derived class. Since there is no participant ID, this prototype uses row-level stratified splits and reports that limitation; it cannot claim the paper's participant-level validation or clinical validation.")
    st.write("Autism candidate models match the requested Logistic Regression, Random Forest and XGBoost set. The experiments deliberately exclude both `result` and the AQ-10 items to avoid direct rule leakage; thus they answer only whether remaining ancillary fields associate with the threshold label. The paper's proposed Kannada/English literacy tasks, age/language adaptation, confidence intervals, calibration/Brier score, subgroup evaluation, and explainability comprehension studies remain unimplemented or blocked by data.")
    st.write("Current split and hyperparameters are practical prototype choices, not a faithful replication of an exact protocol in the paper. Do not compare the proxy-target metrics to published clinical results.")
    st.subheader("Safety and limitations")
    st.write("This is an educational research prototype, not a validated instrument or diagnostic device. No individual risk scores or diagnoses are produced. SHAP describes fitted-model feature contributions, not medical causes. Verify cohort licences and permissions, correct age anomalies, labels, and repeated participants. Secure local storage, access control, privacy review, participant-level splits, and clinical validation are outside this prototype.")
