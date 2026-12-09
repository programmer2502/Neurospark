"""Separate Autism and Dyslexia classification, evaluation, and persistence."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import LabelEncoder, OneHotEncoder, StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.utils.class_weight import compute_sample_weight


@dataclass
class TrainingResult:
    module: str
    target: str
    feature_columns: list[str]
    class_names: list[str]
    positive_class: str | None
    comparison: pd.DataFrame
    evaluations: dict[str, dict[str, Any]]
    fitted_models: dict[str, Pipeline]
    best_model_name: str
    best_model: Pipeline
    X_test: pd.DataFrame
    X_train: pd.DataFrame
    y_test: np.ndarray
    split_summary: dict[str, Any]
    excluded_columns: list[str]
    artifact_path: str


def model_names(module: str) -> list[str]:
    """Return the requested independent candidate set for a module."""
    if module == "autism":
        return ["Logistic Regression", "Random Forest", "XGBoost"]
    if module == "dyslexia":
        return ["Decision Tree (CART)", "Random Forest", "SVM"]
    raise ValueError("Module must be 'autism' or 'dyslexia'.")


def _classifier(module: str, name: str, random_state: int, class_count: int) -> Any:
    if name == "Logistic Regression" and module == "autism":
        return LogisticRegression(max_iter=2000, random_state=random_state)
    if name == "Decision Tree (CART)" and module == "dyslexia":
        return DecisionTreeClassifier(random_state=random_state)
    if name == "Random Forest":
        return RandomForestClassifier(
            n_estimators=300,
            min_samples_leaf=2,
            random_state=random_state,
            n_jobs=-1,
        )
    if name == "SVM" and module == "dyslexia":
        return SVC(probability=True, random_state=random_state)
    if name == "XGBoost" and module == "autism":
        try:
            from xgboost import XGBClassifier
        except ImportError as error:
            raise RuntimeError("XGBoost is unavailable. Install the project requirements and retry.") from error
        parameters = {
            "n_estimators": 250,
            "max_depth": 4,
            "learning_rate": 0.05,
            "subsample": 0.9,
            "colsample_bytree": 0.9,
            "objective": "binary:logistic" if class_count == 2 else "multi:softprob",
            "eval_metric": "logloss" if class_count == 2 else "mlogloss",
            "random_state": random_state,
            "n_jobs": -1,
        }
        if class_count > 2:
            parameters["num_class"] = class_count
        return XGBClassifier(
            **parameters,
        )
    raise ValueError(f"Candidate {name!r} is not defined for {module!r}.")


def _pipeline(features: pd.DataFrame, module: str, name: str, random_state: int, class_count: int) -> Pipeline:
    numeric_columns = features.select_dtypes(include=[np.number]).columns.tolist()
    categorical_columns = [column for column in features.columns if column not in numeric_columns]
    scale_numeric = name in {"Logistic Regression", "SVM"}
    numeric_steps: list[tuple[str, Any]] = [("imputer", SimpleImputer(strategy="median"))]
    if scale_numeric:
        numeric_steps.append(("scaler", StandardScaler()))
    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore")),
        ]
    )
    transformers: list[tuple[str, Any, list[str]]] = []
    if numeric_columns:
        transformers.append(("numeric", Pipeline(numeric_steps), numeric_columns))
    if categorical_columns:
        transformers.append(("categorical", categorical_pipeline, categorical_columns))
    preprocessing = ColumnTransformer(transformers=transformers, remainder="drop")
    return Pipeline(
        steps=[
            ("preprocessor", preprocessing),
            ("classifier", _classifier(module, name, random_state, class_count)),
        ]
    )


def _specificity(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    class_count: int,
    positive_index: int | None = None,
) -> float:
    matrix = confusion_matrix(y_true, y_pred, labels=np.arange(class_count))
    if class_count == 2 and positive_index is not None:
        negative_index = 1 - positive_index
        true_negative = int(matrix[negative_index, negative_index])
        false_positive = int(matrix[negative_index, positive_index])
        denominator = true_negative + false_positive
        return true_negative / denominator if denominator else float("nan")
    scores: list[float] = []
    total = int(matrix.sum())
    for index in range(class_count):
        true_positive = int(matrix[index, index])
        false_negative = int(matrix[index, :].sum()) - true_positive
        false_positive = int(matrix[:, index].sum()) - true_positive
        true_negative = total - true_positive - false_negative - false_positive
        denominator = true_negative + false_positive
        scores.append(true_negative / denominator if denominator else float("nan"))
    return float(np.nanmean(scores))


def _measure(
    estimator: Pipeline,
    X_test: pd.DataFrame,
    y_test: np.ndarray,
    class_count: int,
    positive_index: int | None,
) -> dict[str, Any]:
    predictions = estimator.predict(X_test)
    average = "binary" if class_count == 2 and positive_index is not None else "macro"
    positive = positive_index if average == "binary" else None
    metrics: dict[str, Any] = {
        "accuracy": float(accuracy_score(y_test, predictions)),
        "precision": float(precision_score(y_test, predictions, average=average, pos_label=positive, zero_division=0)),
        "recall": float(recall_score(y_test, predictions, average=average, pos_label=positive, zero_division=0)),
        "specificity": _specificity(y_test, predictions, class_count, positive_index),
        "f1": float(f1_score(y_test, predictions, average=average, pos_label=positive, zero_division=0)),
        "macro_f1": float(f1_score(y_test, predictions, average="macro", zero_division=0)),
        "confusion_matrix": confusion_matrix(y_test, predictions, labels=np.arange(class_count)),
        "predictions": predictions,
    }
    if class_count == 2:
        try:
            target_index = int(positive_index) if positive_index is not None else 1
            probabilities = estimator.predict_proba(X_test)[:, target_index]
            metrics["roc_auc"] = float(roc_auc_score(y_test == target_index, probabilities))
        except (AttributeError, ValueError, IndexError):
            metrics["roc_auc"] = None
    else:
        try:
            probabilities = estimator.predict_proba(X_test)
            metrics["roc_auc"] = float(roc_auc_score(y_test, probabilities, multi_class="ovr", average="macro"))
        except (AttributeError, ValueError):
            metrics["roc_auc"] = None
    return metrics


def train_and_compare(
    module: str,
    features: pd.DataFrame,
    labels: pd.Series,
    target: str,
    excluded_columns: list[str],
    positive_class: str | None = None,
    test_fraction: float = 0.2,
    random_state: int = 42,
    artifact_directory: str | Path = "artifacts",
) -> TrainingResult:
    """Compare only the requested module's candidates using train-only CV.

    A stratified holdout is reserved before CV. Preprocessing is inside each
    pipeline, so imputers, encoders, and scalers are fitted within each CV fold.
    The holdout is scored only after model selection and final training.
    """
    candidates = model_names(module)
    if module == "autism" and features.shape[1] > 0:
        try:
            import xgboost  # noqa: F401
        except ImportError:
            raise RuntimeError("The Autism comparison includes XGBoost, but it is not installed. Install requirements.txt.")

    encoder = LabelEncoder()
    encoded = encoder.fit_transform(labels.astype(str))
    class_count = len(encoder.classes_)
    class_sizes = np.bincount(encoded, minlength=class_count)
    if class_sizes.min() < 3:
        raise ValueError("Each target class needs at least 3 labeled rows for a stratified holdout and cross-validation.")

    test_rows = max(int(np.ceil(len(encoded) * test_fraction)), class_count)
    if test_rows > len(encoded) - (2 * class_count):
        raise ValueError("There are too few labeled rows for a holdout plus at least two training examples per class.")
    X_train, X_test, y_train, y_test = train_test_split(
        features,
        encoded,
        test_size=test_rows,
        random_state=random_state,
        stratify=encoded,
    )
    train_class_sizes = np.bincount(y_train, minlength=class_count)
    folds = min(5, int(train_class_sizes.min()))
    if folds < 2:
        raise ValueError("At least two examples per class must remain in the training split for cross-validation.")
    cv = StratifiedKFold(n_splits=folds, shuffle=True, random_state=random_state)
    positive_index = None
    if class_count == 2 and positive_class is not None:
        positive_index = int(encoder.transform([str(positive_class)])[0])

    fitted_models: dict[str, Pipeline] = {}
    evaluations: dict[str, dict[str, Any]] = {}
    comparison_rows: list[dict[str, Any]] = []
    for name in candidates:
        template = _pipeline(features, module, name, random_state, class_count)
        cv_scores: list[dict[str, float]] = []
        for train_indices, validation_indices in cv.split(X_train, y_train):
            fold_model = clone(template)
            fold_X = X_train.iloc[train_indices]
            fold_y = y_train[train_indices]
            weights = compute_sample_weight(class_weight="balanced", y=fold_y)
            fold_model.fit(fold_X, fold_y, classifier__sample_weight=weights)
            validation_prediction = fold_model.predict(X_train.iloc[validation_indices])
            validation_truth = y_train[validation_indices]
            cv_scores.append(
                {
                    "cv_accuracy": float(accuracy_score(validation_truth, validation_prediction)),
                    "cv_macro_f1": float(f1_score(validation_truth, validation_prediction, average="macro", zero_division=0)),
                }
            )

        fitted = clone(template)
        fitted.fit(
            X_train,
            y_train,
            classifier__sample_weight=compute_sample_weight(class_weight="balanced", y=y_train),
        )
        evaluation = _measure(fitted, X_test, y_test, class_count, positive_index)
        evaluation["cv_accuracy"] = float(np.mean([score["cv_accuracy"] for score in cv_scores]))
        evaluation["cv_macro_f1"] = float(np.mean([score["cv_macro_f1"] for score in cv_scores]))
        fitted_models[name] = fitted
        evaluations[name] = evaluation
        comparison_rows.append(
            {
                "model": name,
                "CV accuracy (train only)": evaluation["cv_accuracy"],
                "CV macro F1 (train only)": evaluation["cv_macro_f1"],
                "Holdout accuracy": evaluation["accuracy"],
                "Holdout precision": evaluation["precision"],
                "Holdout recall": evaluation["recall"],
                "Holdout specificity": evaluation["specificity"],
                "Holdout F1": evaluation["f1"],
                "Holdout ROC-AUC": evaluation["roc_auc"],
            }
        )

    comparison = pd.DataFrame(comparison_rows).sort_values(
        ["CV macro F1 (train only)", "CV accuracy (train only)"], ascending=False
    ).reset_index(drop=True)
    best_model_name = str(comparison.iloc[0]["model"])
    best_model = fitted_models[best_model_name]
    artifact_dir = Path(artifact_directory) / module
    artifact_dir.mkdir(parents=True, exist_ok=True)
    artifact_path = artifact_dir / "best_pipeline.joblib"
    joblib.dump(
        {
            "module": module,
            "target": target,
            "feature_columns": features.columns.tolist(),
            "class_names": encoder.classes_.tolist(),
            "positive_class": positive_class,
            "selected_model": best_model_name,
            "pipeline": best_model,
            "excluded_columns": excluded_columns,
            "selection_basis": "train-only stratified cross-validation macro F1, then accuracy",
        },
        artifact_path,
    )
    return TrainingResult(
        module=module,
        target=target,
        feature_columns=features.columns.tolist(),
        class_names=encoder.classes_.tolist(),
        positive_class=positive_class,
        comparison=comparison,
        evaluations=evaluations,
        fitted_models=fitted_models,
        best_model_name=best_model_name,
        best_model=best_model,
        X_test=X_test,
        X_train=X_train,
        y_test=y_test,
        split_summary={
            "train_rows": len(X_train),
            "test_rows": len(X_test),
            "cv_folds": folds,
            "train_class_counts": np.bincount(y_train, minlength=class_count).tolist(),
            "test_class_counts": np.bincount(y_test, minlength=class_count).tolist(),
        },
        excluded_columns=excluded_columns,
        artifact_path=str(artifact_path),
    )
