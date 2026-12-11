"""BharatFin Multi-Service ML Training Pipeline (Python / Scikit-learn Reference).

Trains models for all five BharatFin AI services using customer-grouped splits
(GroupShuffleSplit by customer_id) and chronological holdouts (2021-2024 vs 2025-2026)
while excluding PII (customer_id, name) and target-leaking columns (loan_risk_score,
loan_risk_category) from predictive feature matrices.
"""

from __future__ import annotations

import json
from pathlib import Path
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier, RandomForestRegressor
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (
    average_precision_score,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
    root_mean_squared_error,
    silhouette_score,
)
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

PROCESSED_PATH = Path(__file__).resolve().parents[1] / "datasets" / "processed" / "bharatfin_processed_dataset.csv"
EVAL_OUT = Path(__file__).resolve().parents[1] / "evaluation" / "python_model_metrics.json"


def eval_binary(y_true, y_prob, threshold: float = 0.5) -> dict:
    y_pred = (y_prob >= threshold).astype(int)
    return {
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "roc_auc": round(float(roc_auc_score(y_true, y_prob)), 4),
        "pr_auc": round(float(average_precision_score(y_true, y_prob)), 4),
    }


def run_training() -> dict:
    df = pd.read_csv(PROCESSED_PATH)
    gss = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
    train_idx, test_idx = next(gss.split(df, groups=df["customer_id"]))
    train_df, test_df = df.iloc[train_idx], df.iloc[test_idx]

    chrono_train = df[df["year"] <= 2024]
    chrono_test = df[df["year"] >= 2025]

    results: dict = {}

    # 1. FinGuard AI (Customer-Period Fraud Risk)
    fg_num = ["transactions_per_month", "avg_transaction_amount", "account_balance", "monthly_income"]
    fg_cat = ["employment_type"]
    fg_prep = ColumnTransformer([
        ("num", StandardScaler(), fg_num),
        ("cat", OneHotEncoder(drop="first"), fg_cat),
    ])
    results["finguard"] = {}
    for name, clf in [
        ("logistic_regression", LogisticRegression(class_weight="balanced", max_iter=1000)),
        ("random_forest", RandomForestClassifier(n_estimators=200, max_depth=6, class_weight="balanced", random_state=42)),
        ("gradient_boosting", GradientBoostingClassifier(random_state=42)),
    ]:
        pipe = Pipeline([("prep", fg_prep), ("model", clf)])
        pipe.fit(train_df[fg_num + fg_cat], train_df["fraud_flag"])
        probs = pipe.predict_proba(test_df[fg_num + fg_cat])[:, 1]
        results["finguard"][name] = eval_binary(test_df["fraud_flag"], probs)

    # 2. LoanPredict AI (Strictly Leakage-Free: excludes loan_risk_score & loan_risk_category)
    lp_num = ["age", "monthly_income", "credit_score", "dependents", "loan_emi", "emi_to_income"]
    lp_cat = ["employment_type"]
    lp_prep = ColumnTransformer([
        ("num", StandardScaler(), lp_num),
        ("cat", OneHotEncoder(drop="first"), lp_cat),
    ])
    results["loanpredict"] = {}
    for name, clf in [
        ("logistic_regression", LogisticRegression(max_iter=1000)),
        ("random_forest", RandomForestClassifier(n_estimators=200, max_depth=7, random_state=42)),
        ("gradient_boosting", GradientBoostingClassifier(random_state=42)),
    ]:
        pipe = Pipeline([("prep", lp_prep), ("model", clf)])
        pipe.fit(train_df[lp_num + lp_cat], train_df["loan_approval_status"])
        probs = pipe.predict_proba(test_df[lp_num + lp_cat])[:, 1]
        results["loanpredict"][name] = eval_binary(test_df["loan_approval_status"], probs)

    # 3. Financial Crisis AI
    fc_cols = [
        "monthly_income", "monthly_savings", "account_balance", "total_monthly_expenses",
        "loan_emi", "emi_to_income", "savings_rate", "balance_to_income",
    ]
    results["crisis"] = {}
    for name, clf in [
        ("logistic_regression", LogisticRegression(class_weight="balanced", max_iter=1000)),
        ("random_forest", RandomForestClassifier(n_estimators=200, max_depth=6, class_weight="balanced", random_state=42)),
        ("gradient_boosting", GradientBoostingClassifier(random_state=42)),
    ]:
        pipe = Pipeline([("scale", StandardScaler()), ("model", clf)])
        pipe.fit(train_df[fc_cols], train_df["financial_crisis_flag"])
        probs = pipe.predict_proba(test_df[fc_cols])[:, 1]
        results["crisis"][name] = eval_binary(test_df["financial_crisis_flag"], probs)

    # 4. WealthWise AI (Chronological Regression + K-Means)
    ww_cols = ["monthly_income", "monthly_savings", "savings_rate", "age", "dependents"]
    ww_lin = Pipeline([("scale", StandardScaler()), ("reg", LinearRegression())])
    ww_lin.fit(chrono_train[ww_cols], chrono_train["account_balance"])
    ww_pred = ww_lin.predict(chrono_test[ww_cols])
    ww_scaled = StandardScaler().fit_transform(df[["monthly_income", "monthly_savings", "account_balance", "savings_rate"]])
    ww_km = KMeans(n_clusters=4, random_state=42, n_init="auto").fit(ww_scaled)
    results["wealthwise"] = {
        "linear_regression": {
            "mae": round(float(mean_absolute_error(chrono_test["account_balance"], ww_pred)), 2),
            "rmse": round(float(root_mean_squared_error(chrono_test["account_balance"], ww_pred)), 2),
            "r2": round(float(r2_score(chrono_test["account_balance"], ww_pred)), 4),
        },
        "kmeans_silhouette": round(float(silhouette_score(ww_scaled, ww_km.labels_)), 4),
    }

    # 5. SpendSmart AI (Expense Regression + Spending Segmentation)
    ss_cols = ["monthly_income", "rent", "groceries", "transport", "utilities", "entertainment", "loan_emi"]
    ss_rf = RandomForestRegressor(n_estimators=150, max_depth=7, random_state=42)
    ss_rf.fit(chrono_train[ss_cols], chrono_train["total_monthly_expenses"])
    ss_pred = ss_rf.predict(chrono_test[ss_cols])
    ss_scaled = StandardScaler().fit_transform(df[["total_monthly_expenses", "discretionary_spending", "savings_rate", "monthly_income"]])
    ss_km = KMeans(n_clusters=4, random_state=42, n_init="auto").fit(ss_scaled)
    results["spendsmart"] = {
        "random_forest_regression": {
            "mae": round(float(mean_absolute_error(chrono_test["total_monthly_expenses"], ss_pred)), 2),
            "rmse": round(float(root_mean_squared_error(chrono_test["total_monthly_expenses"], ss_pred)), 2),
            "r2": round(float(r2_score(chrono_test["total_monthly_expenses"], ss_pred)), 4),
        },
        "kmeans_silhouette": round(float(silhouette_score(ss_scaled, ss_km.labels_)), 4),
    }

    EVAL_OUT.parent.mkdir(parents=True, exist_ok=True)
    EVAL_OUT.write_text(json.dumps(results, indent=2), encoding="utf-8")
    return results


if __name__ == "__main__":
    summary = run_training()
    print(json.dumps(summary, indent=2))
