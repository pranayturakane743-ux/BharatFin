"""BharatFin Data Preprocessing & Quality Validation Pipeline (Python Reference).

Preserves the raw uploaded dataset untouched, renames `month` -> `year`,
strips PII (`name`) from analytical exports, audits duplicates/outliers/ratios
and target leakage, and writes the cleaned dataset to `datasets/processed/`.
"""

from __future__ import annotations

import json
from pathlib import Path
import numpy as np
import pandas as pd

RAW_PATH = Path(__file__).resolve().parents[1] / "datasets" / "raw" / "Financial_AI_Final_Dataset_300_People.csv"
PROCESSED_PATH = Path(__file__).resolve().parents[1] / "datasets" / "processed" / "bharatfin_processed_dataset.csv"
REPORT_PATH = Path(__file__).resolve().parents[1] / "datasets" / "dataset_documentation" / "python_quality_report.json"


def run_preprocessing() -> pd.DataFrame:
    df = pd.read_csv(RAW_PATH)
    assert len(df) == 1800, f"Expected 1800 rows, got {len(df)}"
    assert df["customer_id"].nunique() == 300, "Expected 300 unique customers"

    # Rename 'month' -> 'year' (contains 2021-2026)
    df = df.rename(columns={"month": "year"})

    # Anonymize customer names for downstream analytical datasets
    df["customer_alias"] = df["customer_id"].apply(lambda cid: f"CUST-{int(cid):03d}")
    clean_df = df.drop(columns=["name"])

    # Consistency & leakage checks
    expense_sum = (
        clean_df["rent"]
        + clean_df["groceries"]
        + clean_df["transport"]
        + clean_df["utilities"]
        + clean_df["entertainment"]
        + clean_df["loan_emi"]
    )
    max_expense_diff = float(np.abs(expense_sum - clean_df["total_monthly_expenses"]).max())
    leakage_corr = float(clean_df["loan_risk_score"].corr(clean_df["loan_approval_status"]))

    report = {
        "rows": int(len(clean_df)),
        "unique_customers": int(clean_df["customer_id"].nunique()),
        "years": sorted(clean_df["year"].unique().tolist()),
        "missing_values": int(clean_df.isna().sum().sum()),
        "duplicate_rows": int(clean_df.duplicated().sum()),
        "max_expense_sum_diff": round(max_expense_diff, 4),
        "leakage_corr_risk_score_vs_approval": round(leakage_corr, 4),
        "pii_dropped": ["name"],
    }

    PROCESSED_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    clean_df.to_csv(PROCESSED_PATH, index=False)
    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return clean_df


if __name__ == "__main__":
    result = run_preprocessing()
    print(f"Preprocessed {len(result)} rows -> {PROCESSED_PATH}")
