"""Dataset loading, validation, and leakage-aware preparation helpers."""

from __future__ import annotations

from io import BytesIO, StringIO

import numpy as np
import pandas as pd
from scipy.io import arff


def load_uploaded_dataset(name: str, content: bytes) -> pd.DataFrame:
    """Load a user-provided CSV or Excel file without changing its values."""
    suffix = name.rsplit(".", maxsplit=1)[-1].lower()
    if suffix == "csv":
        return pd.read_csv(BytesIO(content))
    if suffix == "arff":
        try:
            text = content.decode("utf-8-sig")
        except UnicodeDecodeError as error:
            raise ValueError("The ARFF file is not valid UTF-8 text.") from error
        records, _ = arff.loadarff(StringIO(text))
        frame = pd.DataFrame(records)
        for column in frame.select_dtypes(include=["object"]).columns:
            frame[column] = frame[column].map(
                lambda value: value.decode("utf-8", errors="replace") if isinstance(value, bytes) else value
            )
        return frame.replace("?", np.nan)
    if suffix in {"xlsx", "xls"}:
        return pd.read_excel(BytesIO(content))
    raise ValueError("Upload an ARFF, CSV, or Excel file.")


AUTISM_FIELD_DICTIONARY: dict[str, str] = {
    **{f"A{index}_Score": f"AQ-10 {index} response code (0/1); item wording/coding direction is not supplied." for index in range(1, 11)},
    "age": "Age in years.",
    "gender": "Gender field (m/f in these files).",
    "ethnicity": "Ethnicity category as supplied.",
    "jundice": "Whether born with jaundice (field spelling is as supplied).",
    "austim": "Whether an immediate family member has a PDD, per the supplied description; field spelling is as supplied.",
    "contry_of_res": "Country of residence (field spelling is as supplied).",
    "used_app_before": "Whether the screening app was used previously.",
    "result": "Automated screening score; in the inspected files equals the sum of A1_Score through A10_Score.",
    "age_desc": "Dataset age-band descriptor; constant or inconsistent in these files.",
    "relation": "Who completed the assessment (e.g. self, parent, relative, health-care professional).",
    "Class/ASD": "Dataset class label; observed YES for scores 7-10 and NO for scores 0-6. Not an independent clinical diagnosis.",
}


def dataset_profile(frame: pd.DataFrame) -> dict[str, object]:
    """Return descriptive dataset facts; this does not infer clinical meaning."""
    numeric = frame.select_dtypes(include=[np.number])
    categorical = frame.select_dtypes(include=["object", "category", "bool", "string"])
    return {
        "rows": int(frame.shape[0]),
        "columns": int(frame.shape[1]),
        "duplicate_rows": int(frame.duplicated().sum()),
        "missing_by_column": frame.isna().sum().sort_values(ascending=False),
        "dtypes": frame.dtypes.astype(str),
        "numeric_summary": numeric.describe().T if not numeric.empty else pd.DataFrame(),
        "categorical_summary": categorical.describe().T if not categorical.empty else pd.DataFrame(),
    }


def target_counts(frame: pd.DataFrame, target: str) -> pd.Series:
    """Count observed, non-missing labels for the explicitly selected target."""
    return frame[target].dropna().value_counts(dropna=False)


def age_summary(frame: pd.DataFrame, age_column: str | None) -> pd.DataFrame | None:
    """Summarize an explicitly selected age field, without guessing age groups."""
    if not age_column:
        return None
    values = frame[age_column].dropna()
    if pd.api.types.is_numeric_dtype(values):
        return values.describe().to_frame(name="value").T
    return values.astype(str).value_counts(dropna=False).rename_axis(age_column).to_frame("count")


def prepare_features(
    frame: pd.DataFrame,
    target: str,
    excluded_columns: list[str],
) -> tuple[pd.DataFrame, pd.Series, dict[str, int]]:
    """Drop exact duplicate rows and unlabeled records, then select explicit features.

    The caller must exclude identifiers, post-outcome fields, or other columns that
    could leak the label. This function intentionally does not guess which columns
    are safe predictors.
    """
    if target not in frame.columns:
        raise ValueError("Select a target column that exists in the uploaded dataset.")
    clean = frame.drop_duplicates().copy()
    duplicate_count = int(len(frame) - len(clean))
    missing_target_count = int(clean[target].isna().sum())
    clean = clean.loc[clean[target].notna()].copy()
    blocked = {target, *excluded_columns}
    feature_columns = [column for column in clean.columns if column not in blocked]
    if not feature_columns:
        raise ValueError("No predictor columns remain. Choose a target and review exclusions.")

    features = clean[feature_columns].copy()
    numeric = features.select_dtypes(include=[np.number]).columns
    features.loc[:, numeric] = features.loc[:, numeric].replace([np.inf, -np.inf], np.nan)
    datetime_columns = features.select_dtypes(include=["datetime", "datetimetz"]).columns
    for column in datetime_columns:
        features[column] = features[column].astype("string")
    labels = clean[target].astype(str)
    if labels.nunique() < 2:
        raise ValueError("The selected target has fewer than two observed classes.")
    return features, labels, {
        "rows_removed_as_exact_duplicates": duplicate_count,
        "rows_removed_for_missing_target": missing_target_count,
        "rows_retained": int(len(clean)),
    }
