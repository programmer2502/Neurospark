"""Dyslexia research-data contract; no Dyslexia dataset is currently available."""

from __future__ import annotations

from dataclasses import dataclass

import pandas as pd


@dataclass(frozen=True)
class FeatureRequirement:
    name: str
    description: str
    required: bool = True


DYSLEXIA_FEATURES: tuple[FeatureRequirement, ...] = (
    FeatureRequirement("age_years", "Age at assessment; retain exact source and age-band metadata."),
    FeatureRequirement("language", "Language version actually administered (e.g. Kannada or English)."),
    FeatureRequirement("letter_sound_accuracy", "Correct letter-to-sound responses / eligible items."),
    FeatureRequirement("word_recognition_accuracy", "Correct word-recognition responses / eligible items."),
    FeatureRequirement("spelling_accuracy", "Correct spelling responses / eligible items."),
    FeatureRequirement("reading_fluency_wpm", "Reading fluency using a documented timed-task protocol."),
    FeatureRequirement("phonological_awareness_accuracy", "Correct phonological-awareness responses / eligible items."),
    FeatureRequirement("reference_label", "Predefined label grounded in an independent, professionally reviewed reference assessment."),
    FeatureRequirement("participant_id", "Pseudonymous grouping key for participant-level splits; never a model predictor."),
    FeatureRequirement("language_exposure", "Optional context: duration and setting of exposure to the tested language.", required=False),
    FeatureRequirement("task_error_categories", "Optional consistently coded error categories from the task protocol.", required=False),
    FeatureRequirement("response_time_ms", "Optional response time with device and timing protocol documented.", required=False),
)

LEAKAGE_OR_ID_COLUMNS = ("participant_id", "reference_label_source", "post_assessment_decision")


def validate_dyslexia_schema(frame: pd.DataFrame) -> list[str]:
    """Return missing requirements; passing this check is not clinical validation."""
    return [
        requirement.name
        for requirement in DYSLEXIA_FEATURES
        if requirement.required and requirement.name not in frame.columns
    ]


def dyslexia_readiness_message(frame: pd.DataFrame | None = None) -> str:
    """Explain the current blocker or schema gaps without inventing any records."""
    if frame is None:
        return (
            "Dyslexia dataset acquisition and validation are pending. No Dyslexia data or independent reference labels "
            "are present; no Dyslexia model will be fitted."
        )
    missing = validate_dyslexia_schema(frame)
    if missing:
        return "Research-ready schema requirements missing: " + ", ".join(missing)
    return (
        "Required columns exist. Verify permission, age/language adaptation, assessment protocol, labels, "
        "participant-level grouping, class counts, and professional review before training."
    )