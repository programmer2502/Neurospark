"""Privacy-conscious PDF export for dataset and model summaries."""

from __future__ import annotations

from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from neuro_ml.models import TrainingResult


def create_model_report(result: TrainingResult, dataset_name: str) -> bytes:
    """Build a PDF with aggregate results only; never include individual records."""
    output = BytesIO()
    document = SimpleDocTemplate(output, pagesize=landscape(letter), title="NeuroSpark experimental model report")
    styles = getSampleStyleSheet()
    story = [
        Paragraph("NeuroSpark · Experimental research summary", styles["Title"]),
        Paragraph("Educational prototype only · Not a diagnostic device or validated screening result", styles["Heading2"]),
        Spacer(1, 10),
        Paragraph("Independent module: " + str(result.module).title(), styles["BodyText"]),
        Paragraph("Dataset file: " + escape(dataset_name), styles["BodyText"]),
        Paragraph("Selected target: " + escape(str(result.target)), styles["BodyText"]),
        Paragraph("Selected candidate using train-only stratified cross-validation: " + escape(str(result.best_model_name)), styles["BodyText"]),
        Paragraph("Holdout rows: " + str(result.split_summary["test_rows"]) + " · CV folds: " + str(result.split_summary["cv_folds"]), styles["BodyText"]),
        Spacer(1, 10),
    ]
    rows = [list(result.comparison.columns)]
    for row in result.comparison.itertuples(index=False, name=None):
        rows.append(["—" if value is None else (f"{value:.3f}" if isinstance(value, float) else str(value)) for value in row])
    rows = [[Paragraph(escape(str(value)), styles["BodyText"]) for value in row] for row in rows]
    table = Table(rows, colWidths=[150] + [62] * 8, repeatRows=1, hAlign="LEFT")
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2874e8")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#d9e3ef")),
                ("FONTSIZE", (0, 0), (-1, -1), 6),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f4f8fc")]),
            ]
        )
    )
    story.extend(
        [
            table,
            Spacer(1, 12),
            Paragraph("Important interpretation limits", styles["Heading2"]),
            Paragraph(
                "Metrics describe only this uploaded dataset and this experimental split. They do not establish clinical validity, screening performance, diagnosis, or real-world generalization. Feature contributions are model explanations, not medical causes. Consult qualified health or education professionals for individual concerns.",
                styles["BodyText"],
            ),
            Paragraph("Dataset preprocessing and feature choices were supplied by the research user. Verify permissions, de-identification, label definitions, age-group suitability, and potential leakage before interpreting any result.", styles["BodyText"]),
        ]
    )
    document.build(story)
    return output.getvalue()
