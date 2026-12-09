from __future__ import annotations

import unittest
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pandas as pd

from neuro_ml.data import load_uploaded_dataset, prepare_features
from neuro_ml.dyslexia import dyslexia_readiness_message, validate_dyslexia_schema
from neuro_ml.models import _specificity
from neuro_ml.reporting import create_model_report


ROOT = Path(__file__).resolve().parents[1]
COHORTS = {
    "children": "Autism-Child-Data.arff",
    "adolescent": "Autism-Adolescent-Data.arff",
    "adult": "Autism-Adult-Data.arff",
}


class ResearchWorkbenchTests(unittest.TestCase):
    def test_all_autism_arff_files_are_readable_and_separate(self) -> None:
        frames = {
            cohort: load_uploaded_dataset(
                filename,
                (ROOT / "datasets" / cohort / filename).read_bytes(),
            )
            for cohort, filename in COHORTS.items()
        }
        self.assertEqual({name: frame.shape for name, frame in frames.items()}, {
            "children": (292, 21),
            "adolescent": (104, 21),
            "adult": (704, 21),
        })
        self.assertEqual(len({id(frame) for frame in frames.values()}), 3)

    def test_class_label_is_observed_threshold_proxy(self) -> None:
        for cohort, filename in COHORTS.items():
            with self.subTest(cohort=cohort):
                frame = load_uploaded_dataset(
                    filename,
                    (ROOT / "datasets" / cohort / filename).read_bytes(),
                )
                score = frame[[f"A{i}_Score" for i in range(1, 11)]].apply(pd.to_numeric).sum(axis=1)
                result = pd.to_numeric(frame["result"])
                expected_label = np.where(result >= 7, "YES", "NO")
                self.assertTrue(np.array_equal(score.to_numpy(), result.to_numpy()))
                self.assertTrue(np.array_equal(expected_label, frame["Class/ASD"].to_numpy()))

    def test_preparation_drops_target_and_locked_leakage_fields(self) -> None:
        frame = load_uploaded_dataset(
            COHORTS["children"],
            (ROOT / "datasets" / "children" / COHORTS["children"]).read_bytes(),
        )
        blocked = ["result", *[f"A{i}_Score" for i in range(1, 11)]]
        features, labels, cleaning = prepare_features(frame, "Class/ASD", blocked)
        self.assertTrue(set(blocked).isdisjoint(features.columns))
        self.assertNotIn("Class/ASD", features.columns)
        self.assertEqual(len(features), len(labels))
        self.assertEqual(cleaning["rows_removed_as_exact_duplicates"], 2)

    def test_binary_specificity_uses_negative_class_false_positives(self) -> None:
        # Positive index 1: TN=2, FP=1 => specificity 2/3.
        confusion_matrix = np.array([[2, 1], [1, 2]])
        y_true = np.repeat([0, 1], [3, 3])
        y_pred = np.array([0, 0, 1, 0, 1, 1])
        self.assertAlmostEqual(_specificity(y_true, y_pred, 2, positive_index=1), 2 / 3)
        self.assertEqual(confusion_matrix.shape, (2, 2))

    def test_dyslexia_has_no_training_ready_data_contract(self) -> None:
        self.assertIn("pending", dyslexia_readiness_message().lower())
        missing = validate_dyslexia_schema(pd.DataFrame({"age_years": [8]}))
        self.assertIn("reference_label", missing)
        self.assertIn("participant_id", missing)

    def test_aggregate_pdf_report_is_well_formed_without_training(self) -> None:
        columns = [
            "model",
            "CV accuracy (train only)",
            "CV macro F1 (train only)",
            "Holdout accuracy",
            "Holdout precision",
            "Holdout recall",
            "Holdout specificity",
            "Holdout F1",
            "Holdout ROC-AUC",
        ]
        result = SimpleNamespace(
            module="autism",
            target="Class/ASD",
            best_model_name="No training executed in this report smoke test",
            split_summary={"test_rows": 0, "cv_folds": 0},
            comparison=pd.DataFrame(columns=columns),
        )
        pdf = create_model_report(result, "report-smoke-test")
        self.assertTrue(pdf.startswith(b"%PDF-"))
        self.assertGreater(len(pdf), 500)


if __name__ == "__main__":
    unittest.main()