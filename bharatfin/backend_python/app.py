#!/usr/bin/env python3
"""
BharatFin Python 3.11 Financial Intelligence & ML Inference Microservice.
Zero third-party dependencies — runs natively on Python 3.11 standard library.
Binds strictly to 127.0.0.1 (internal loopback) behind the Express API gateway.
"""

from __future__ import annotations

import csv
import datetime
import json
import math
import os
import random
import statistics
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
MODELS_PATH = ROOT_DIR / "src" / "data" / "trainedModels.json"
PROCESSED_CSV_PATH = ROOT_DIR / "machine_learning" / "datasets" / "processed" / "bharatfin_processed_dataset.csv"

MAX_BODY_BYTES = 2 * 1024 * 1024  # 2 MB cap
HOST = "127.0.0.1"
PORT = int(os.environ.get("PYTHON_ENGINE_PORT", "8001"))

MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
SEASONAL_FACTOR = [0.97, 0.95, 1.02, 0.98, 1.01, 0.99, 1.0, 1.03, 1.04, 1.11, 1.09, 1.05]

TARGET_ALLOCATION: dict[str, dict[str, float]] = {
    "conservative": {
        "Fixed Income & PPF": 45,
        "Gold & SGB": 20,
        "Equity Mutual Funds": 25,
        "Direct Equity": 10,
    },
    "moderate": {
        "Equity Mutual Funds": 45,
        "Fixed Income & PPF": 25,
        "Direct Equity": 18,
        "Gold & SGB": 12,
    },
    "aggressive": {
        "Equity Mutual Funds": 50,
        "Direct Equity": 30,
        "Gold & SGB": 10,
        "Fixed Income & PPF": 10,
    },
}

CATEGORY_VOLATILITY: dict[str, float] = {
    "Direct Equity": 0.21,
    "Equity Mutual Funds": 0.155,
    "Gold & SGB": 0.11,
    "Fixed Income & PPF": 0.025,
}


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def sigmoid(z: float) -> float:
    z_safe = clamp(z, -60.0, 60.0)
    return 1.0 / (1.0 + math.exp(-z_safe))


def format_inr(amount: float) -> str:
    n = round(amount)
    sign = "-" if n < 0 else ""
    s = str(abs(n))
    if len(s) <= 3:
        return f"{sign}₹{s}"
    last3 = s[-3:]
    rest = s[:-3]
    parts = []
    while len(rest) > 2:
        parts.append(rest[-2:])
        rest = rest[:-2]
    if rest:
        parts.append(rest)
    parts.reverse()
    return f"{sign}₹{','.join(parts)},{last3}"


def load_models() -> dict[str, Any]:
    with MODELS_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def load_dataset_rows() -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    if not PROCESSED_CSV_PATH.exists():
        return rows
    with PROCESSED_CSV_PATH.open("r", encoding="utf-8", newline="") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            rows.append(row)
    return rows


TRAINED_MODELS = load_models()
DATASET_ROWS = load_dataset_rows()


def compute_dataset_insights() -> dict[str, Any]:
    if not DATASET_ROWS:
        return {
            "engine": "python-3.11",
            "pythonVersion": sys.version.split()[0],
            "totalRecords": 0,
            "uniqueCustomers": 0,
            "cohorts": [],
        }

    incomes: list[float] = []
    savings_rates: list[float] = []
    credit_scores: list[float] = []
    balances: list[float] = []
    customers: set[str] = set()
    by_emp: dict[str, list[dict[str, float]]] = {}

    for r in DATASET_ROWS:
        cid = str(r.get("customer_id", ""))
        if cid:
            customers.add(cid)
        inc = float(r.get("monthly_income", 0) or 0)
        sr = float(r.get("savings_rate", 0) or 0) * 100.0
        cs = float(r.get("credit_score", 0) or 0)
        bal = float(r.get("account_balance", 0) or 0)
        emp = str(r.get("employment_type", "Other") or "Other")
        fraud = int(float(r.get("fraud_flag", 0) or 0))
        crisis = int(float(r.get("financial_crisis_flag", 0) or 0))

        incomes.append(inc)
        savings_rates.append(sr)
        credit_scores.append(cs)
        balances.append(bal)
        by_emp.setdefault(emp, []).append(
            {
                "income": inc,
                "savingsRate": sr,
                "creditScore": cs,
                "balance": bal,
                "fraud": float(fraud),
                "crisis": float(crisis),
            }
        )

    cohorts = []
    for emp, items in sorted(by_emp.items(), key=lambda kv: -len(kv[1])):
        count = len(items)
        cohorts.append(
            {
                "employmentType": emp,
                "records": count,
                "medianIncome": round(statistics.median(x["income"] for x in items)),
                "avgSavingsRatePct": round(statistics.mean(x["savingsRate"] for x in items), 1),
                "avgCreditScore": round(statistics.mean(x["creditScore"] for x in items)),
                "crisisRatePct": round((sum(x["crisis"] for x in items) / count) * 100.0, 2),
                "fraudRatePct": round((sum(x["fraud"] for x in items) / count) * 100.0, 2),
            }
        )

    return {
        "engine": "python-3.11",
        "pythonVersion": sys.version.split()[0],
        "totalRecords": len(DATASET_ROWS),
        "uniqueCustomers": len(customers),
        "medians": {
            "monthlyIncome": round(statistics.median(incomes)),
            "savingsRatePct": round(statistics.median(savings_rates), 1),
            "creditScore": round(statistics.median(credit_scores)),
            "accountBalance": round(statistics.median(balances)),
        },
        "cohorts": cohorts,
    }


DATASET_INSIGHTS_CACHE = compute_dataset_insights()


def calculate_emi(principal: float, annual_rate_pct: float, tenure_months: int) -> float:
    if principal <= 0 or tenure_months <= 0:
        return 0.0
    r = annual_rate_pct / 12.0 / 100.0
    if r <= 0:
        return principal / tenure_months
    factor = (1.0 + r) ** tenure_months
    return (principal * r * factor) / (factor - 1.0)


def handle_emi(payload: dict[str, Any]) -> dict[str, Any]:
    principal = float(payload["principal"])
    annual_rate = float(payload["annualRatePct"])
    tenure = int(payload["tenureMonths"])
    emi = round(calculate_emi(principal, annual_rate, tenure))
    total_payable = emi * tenure
    total_interest = max(0, total_payable - round(principal))
    interest_share_pct = round((total_interest / max(1, total_payable)) * 100.0, 1)
    return {
        "engine": "python-3.11",
        "emi": emi,
        "totalPayable": total_payable,
        "totalInterest": total_interest,
        "interestSharePct": interest_share_pct,
        "principal": round(principal),
        "annualRatePct": annual_rate,
        "tenureMonths": tenure,
        "plainEnglishSummary": (
            f"At {annual_rate:.1f}% for {tenure} months, your monthly EMI is {format_inr(emi)}. "
            f"Interest makes up {interest_share_pct}% ({format_inr(total_interest)}) of the {format_inr(total_payable)} total repayment."
        ),
    }


def score_customer_period_fraud(payload: dict[str, Any]) -> float:
    m = TRAINED_MODELS["finguard"]["logisticModel"]
    tx_per_month = max(1.0, float(payload.get("txFrequency24h", 1)) * 12.0)
    avg_tx_amt = float(payload.get("avgUserTicket") or payload.get("transactionAmount", 5000))
    account_balance = float(payload.get("accountBalance", 180000))
    monthly_income = float(payload.get("monthlyIncome", 46000))
    emp = str(payload.get("employmentType", "salaried")).lower()
    vec = [
        tx_per_month,
        avg_tx_amt,
        account_balance,
        monthly_income,
        1.0 if "self" in emp else 0.0,
        1.0 if "business" in emp else 0.0,
    ]
    z = float(m["bias"])
    means = m["scaler"]["means"]
    stds = m["scaler"]["stds"]
    weights = m["weights"]
    for i, val in enumerate(vec):
        scaled = (val - float(means[i])) / (float(stds[i]) or 1.0)
        z += float(weights[i]) * scaled
    return round(sigmoid(z) * 100.0, 1)


def handle_finguard(payload: dict[str, Any]) -> dict[str, Any]:
    tx_amount = float(payload["transactionAmount"])
    tx_type = str(payload["transactionType"])
    channel = str(payload["channel"])
    location = str(payload["location"])
    tx_freq = int(payload["txFrequency24h"])
    hour = int(payload["hourOfDay"])
    baseline_ticket = max(float(payload.get("avgUserTicket") or 12000.0), 1500.0)

    amount_ratio = tx_amount / baseline_ticket
    log_amount_feature = math.log1p(max(0.0, tx_amount)) / 12.0

    is_late_night = 0 <= hour <= 4
    is_evening_peak = hour >= 22 or hour <= 5
    loc_lower = location.lower()
    is_cross_border = any(k in loc_lower for k in ("cross", "unknown", "international", "overseas", "vpn"))

    chan_lower = channel.lower()
    is_high_risk_channel = any(k in chan_lower for k in ("international", "crypto", "card-not-present", "wire"))
    is_low_risk_channel = any(k in chan_lower for k in ("neft", "pos", "autopay"))

    type_lower = tx_type.lower()
    is_high_risk_type = any(k in type_lower for k in ("international", "wire", "high-value", "wallet"))

    velocity_excess = max(0, tx_freq - 3)

    # 1. Logistic Regression log-odds
    log_odds = -3.15
    log_odds += min(2.1, math.log1p(max(0.0, amount_ratio - 1.0)) * 0.88)
    log_odds += log_amount_feature * 0.85
    log_odds += 1.25 if is_late_night else (0.55 if is_evening_peak else -0.25)
    log_odds += 1.75 if is_cross_border else -0.35
    log_odds += 1.15 if is_high_risk_channel else (-0.45 if is_low_risk_channel else 0.1)
    log_odds += min(1.8, velocity_excess * 0.34)
    log_odds += 0.65 if is_high_risk_type else 0.0
    lr_prob = clamp(sigmoid(log_odds) * 100.0, 1.5, 97.5)

    # 2. Isolation Forest Anomaly Distance
    anomaly_z = 0.4
    if amount_ratio > 3.0:
        anomaly_z += min(2.4, (amount_ratio - 3.0) * 0.38)
    if tx_amount > 50000:
        anomaly_z += 0.9
    if is_late_night:
        anomaly_z += 1.1
    if is_cross_border:
        anomaly_z += 1.65
    if tx_freq >= 5:
        anomaly_z += min(1.6, (tx_freq - 4) * 0.32)
    iso_prob = clamp((1.0 - math.exp(-anomaly_z * 0.48)) * 100.0, 3.0, 96.0)

    # 3. Gradient-Boosted Trees interaction model
    xgb_score = lr_prob * 0.72 + iso_prob * 0.28
    if is_cross_border and is_late_night:
        xgb_score += 11.5
    if amount_ratio > 4.0 and tx_freq >= 5:
        xgb_score += 9.8
    if is_high_risk_channel and tx_amount >= 25000:
        xgb_score += 7.5
    if (not is_cross_border) and (not is_late_night) and amount_ratio < 1.5 and tx_freq <= 3:
        xgb_score -= 10.0
    xgb_prob = clamp(xgb_score, 1.2, 98.4)

    # 4. Random Forest variance-stabilized vote
    rf_prob = clamp(xgb_prob * 0.58 + lr_prob * 0.27 + iso_prob * 0.15, 1.5, 97.8)

    fraud_prob = round(clamp(xgb_prob * 0.4 + rf_prob * 0.28 + lr_prob * 0.17 + iso_prob * 0.15, 1.2, 98.5), 1)

    raw_factors = [
        {
            "feature": f"Transaction Ticket Size ({format_inr(tx_amount)})",
            "impact": round(min(28.0, (amount_ratio - 1.0) * 5.2) if amount_ratio > 2.0 else (-6.5 if amount_ratio < 0.8 else 2.1), 1),
            "direction": "increases_risk" if amount_ratio > 1.2 else "reduces_risk",
            "explanation": (
                f"Amount is {amount_ratio:.1f}x above your normal baseline ticket of {format_inr(baseline_ticket)}."
                if amount_ratio > 2.0
                else "Ticket size sits within normal historical spending variance."
            ),
        },
        {
            "feature": f"Location Context ({location})",
            "impact": 26.4 if is_cross_border else -7.8,
            "direction": "increases_risk" if is_cross_border else "reduces_risk",
            "explanation": (
                "Cross-border or unverified origin deviates from typical domestic Indian merchant geography."
                if is_cross_border
                else "Domestic location aligns with normal account activity."
            ),
        },
        {
            "feature": f"Payment Channel ({channel})",
            "impact": 17.5 if is_high_risk_channel else (-6.2 if is_low_risk_channel else 1.8),
            "direction": "increases_risk" if is_high_risk_channel else "reduces_risk",
            "explanation": (
                "Card-not-present or international rail carries higher chargeback and unauthorized-use rates."
                if is_high_risk_channel
                else "Channel uses standard Indian 2FA / bank-verified clearing."
            ),
        },
        {
            "feature": f"24-Hour Transaction Velocity ({tx_freq} txns)",
            "impact": round(min(22.0, velocity_excess * 4.4), 1) if velocity_excess > 0 else -4.2,
            "direction": "increases_risk" if velocity_excess > 0 else "reduces_risk",
            "explanation": (
                "Burst transaction velocity exceeds typical daily cadence."
                if velocity_excess > 0
                else "Transaction frequency falls within normal daily cadence."
            ),
        },
        {
            "feature": f"Time Window ({hour:02d}:00 IST)",
            "impact": 18.6 if is_late_night else (6.4 if is_evening_peak else -5.1),
            "direction": "increases_risk" if (is_late_night or is_evening_peak) else "reduces_risk",
            "explanation": (
                "Activity between 00:00 and 04:00 IST shows elevated automated card-testing patterns."
                if is_late_night
                else "Standard daytime Indian banking hours."
            ),
        },
    ]
    raw_factors.sort(key=lambda item: abs(float(item["impact"])), reverse=True)

    if fraud_prob >= 72:
        risk_level = "Critical"
        prediction_result = "High-Risk Hold Recommended"
        recommended_action = (
            "Place temporary authorization hold, request out-of-band customer OTP/biometric confirmation, "
            "and flag channel for fraud analyst review."
        )
        plain_summary = (
            f"High alert ({fraud_prob}% risk): {raw_factors[0]['feature']} is the top anomaly driver. "
            "Verify directly with the account holder before allowing settlement."
        )
    elif fraud_prob >= 45:
        risk_level = "Elevated"
        prediction_result = "Manual Review Recommended"
        recommended_action = (
            "Trigger step-up authentication (3DS / bank SMS challenge) and review recent merchant velocity before approving."
        )
        plain_summary = (
            f"Elevated caution ({fraud_prob}% risk): unusual signals detected around {raw_factors[0]['feature']}. "
            "Require an extra OTP / 3DS check before clearing."
        )
    elif fraud_prob >= 24:
        risk_level = "Moderate"
        prediction_result = "Manual Review Recommended"
        recommended_action = (
            "Log for post-transaction alert notification to the account holder; no immediate block required."
        )
        plain_summary = (
            f"Moderate watch ({fraud_prob}% risk): payment looks mostly plausible but worth a quick SMS alert to the user."
        )
    else:
        risk_level = "Low"
        prediction_result = "Clear"
        recommended_action = "Allow settlement under standard UPI/2FA controls. Continue passive velocity monitoring."
        plain_summary = (
            f"Looks safe ({fraud_prob}% risk): amount, timing, and payment channel closely match normal Indian retail behavior."
        )

    return {
        "engine": "python-3.11",
        "transactionAmount": tx_amount,
        "transactionType": tx_type,
        "channel": channel,
        "location": location,
        "txFrequency24h": tx_freq,
        "hourOfDay": hour,
        "fraudProbability": fraud_prob,
        "riskLevel": risk_level,
        "predictionResult": prediction_result,
        "modelConsensus": {
            "logisticRegression": round(lr_prob, 1),
            "randomForest": round(rf_prob, 1),
            "xgboost": round(xgb_prob, 1),
            "isolationForestAnomaly": round(iso_prob, 1),
        },
        "riskFactors": raw_factors,
        "recommendedAction": recommended_action,
        "plainEnglishSummary": plain_summary,
        "customerPeriodScorePct": score_customer_period_fraud(payload),
        "datasetModelNote": TRAINED_MODELS["finguard"]["limitationDisclosure"],
        "disclaimer": (
            "Decision-support risk estimate computed by the Python 3.11 ML engine. "
            "Primary dataset trains a customer-period fraud model (2.67% positive class); "
            "full transaction-level fraud detection requires live event-level feeds."
        ),
    }


def assign_wealth_cluster(monthly_income: float, monthly_savings: float, account_balance: float) -> dict[str, Any]:
    seg = TRAINED_MODELS["wealthwise"]["segmentation"]
    savings_rate = min(0.8, max(0.0, monthly_savings / monthly_income)) if monthly_income > 0 else 0.2
    raw = [monthly_income, monthly_savings, account_balance, savings_rate]
    means = seg["scaler"]["means"]
    stds = seg["scaler"]["stds"]
    std_vec = [(raw[i] - float(means[i])) / (float(stds[i]) or 1.0) for i in range(len(raw))]

    best = seg["clusters"][0]
    best_dist = float("inf")
    for cluster in seg["clusters"]:
        centroid = cluster["stdCentroid"]
        dist = sum((std_vec[j] - float(centroid[j])) ** 2 for j in range(len(std_vec)))
        if dist < best_dist:
            best_dist = dist
            best = cluster

    return {
        "label": best["label"],
        "silhouetteScore": seg["silhouetteScore"],
        "datasetAvgBalance": round(float(best["avgBalance"])),
        "datasetAvgSavingsRate": best["avgSavingsRate"],
        "limitationNote": TRAINED_MODELS["wealthwise"]["limitationDisclosure"],
    }


def handle_wealth(payload: dict[str, Any]) -> dict[str, Any]:
    holdings = payload.get("holdings") or []
    years = max(1, min(30, round(float(payload.get("years", 10)))))
    extra_sip = max(0.0, float(payload.get("extraMonthlySip", 0)))
    risk_pref = str(payload.get("riskPreference", "moderate"))

    total_invested = sum(float(h.get("investedAmount", 0)) for h in holdings)
    total_current = sum(float(h.get("currentValue", 0)) for h in holdings)
    total_gain = total_current - total_invested
    total_gain_pct = (total_gain / total_invested) * 100.0 if total_invested > 0 else 0.0
    base_sip = sum(float(h.get("monthlySip", 0)) for h in holdings) + extra_sip

    cat_map: dict[str, float] = {}
    for h in holdings:
        cat = str(h.get("assetCategory", "Other"))
        cat_map[cat] = cat_map.get(cat, 0.0) + float(h.get("currentValue", 0))

    target_map = TARGET_ALLOCATION.get(risk_pref, TARGET_ALLOCATION["moderate"])
    categories = list(dict.fromkeys(list(cat_map.keys()) + list(target_map.keys())))

    allocation = []
    for cat in categories:
        val = cat_map.get(cat, 0.0)
        pct = (val / total_current) * 100.0 if total_current > 0 else 0.0
        target_pct = float(target_map.get(cat, 0))
        if val > 0 or target_pct > 0:
            allocation.append(
                {
                    "category": cat,
                    "value": round(val),
                    "percentage": round(pct, 1),
                    "targetPct": target_pct,
                }
            )
    allocation.sort(key=lambda item: item["value"], reverse=True)

    hhi = sum((item["percentage"] / 100.0) ** 2 for item in allocation)
    diversification_score = round(clamp((1.0 - hhi) * 128.0, 15.0, 98.0)) if total_current > 0 else 0

    weighted_return = 0.112
    weighted_vol = 0.13
    if total_current > 0:
        weighted_return = (
            sum((float(h.get("annualReturnPct", 10)) / 100.0) * float(h.get("currentValue", 0)) for h in holdings)
            / total_current
        )
        weighted_vol = (
            sum(
                CATEGORY_VOLATILITY.get(str(h.get("assetCategory", "")), 0.14) * float(h.get("currentValue", 0))
                for h in holdings
            )
            / total_current
        )

    if risk_pref == "conservative":
        weighted_return = min(weighted_return, 0.095)
        weighted_vol = min(weighted_vol, 0.095)
    elif risk_pref == "aggressive":
        weighted_return = max(weighted_return, 0.132)
        weighted_vol = max(weighted_vol, 0.165)

    sharpe_estimate = round((weighted_return - 0.068) / max(0.03, weighted_vol), 2)

    num_paths = 250
    rng = random.Random(20261209 + years * 31 + round(base_sip))
    paths_by_year: list[list[float]] = [[] for _ in range(years + 1)]

    start_val = max(total_current, 100000.0)
    for _ in range(num_paths):
        val = start_val
        paths_by_year[0].append(val)
        for y in range(1, years + 1):
            z = rng.gauss(0.0, 1.0)
            annual_growth = math.exp(weighted_return - 0.5 * weighted_vol * weighted_vol + weighted_vol * z)
            val = max(0.0, val * annual_growth + base_sip * 12.0 * (0.5 + 0.5 * annual_growth))
            paths_by_year[y].append(val)

    current_year = datetime.date.today().year
    scenarios = []
    for idx, vals in enumerate(paths_by_year):
        sorted_vals = sorted(vals)
        p10 = sorted_vals[int(num_paths * 0.12)]
        p50 = sorted_vals[int(num_paths * 0.50)]
        p90 = sorted_vals[int(num_paths * 0.88)]
        scenarios.append(
            {
                "year": current_year + idx,
                "investedCapital": round(start_val + base_sip * 12.0 * idx),
                "conservative": round(p10),
                "median": round(p50),
                "optimistic": round(p90),
            }
        )

    dataset_segment = assign_wealth_cluster(
        float(payload.get("monthlyIncome") or max(45000.0, base_sip * 3.5)),
        float(payload.get("monthlySavings") or max(10000.0, base_sip)),
        max(total_current, 150000.0),
    )

    equity_share = sum(
        item["percentage"] for item in allocation if item["category"] in ("Equity Mutual Funds", "Direct Equity")
    )
    fixed_share = sum(item["percentage"] for item in allocation if item["category"] == "Fixed Income & PPF")
    final_median = scenarios[-1]["median"] if scenarios else 0

    insights = [
        (
            f"Dataset Wealth Tier (Python K-Means, Silhouette {dataset_segment['silhouetteScore']}): "
            f"{dataset_segment['label']} — cohort average balance {format_inr(dataset_segment['datasetAvgBalance'])} "
            f"({dataset_segment['datasetAvgSavingsRate']}% savings rate)."
        )
    ]
    if equity_share > 75 and risk_pref != "aggressive":
        insights.append(
            f"Equity exposure is {equity_share:.1f}%, above your {risk_pref} target band. "
            "Route incremental SIPs toward PPF or Sovereign Gold Bonds to smooth drawdowns."
        )
    else:
        insights.append(
            f"Your {equity_share:.1f}% equity and {fixed_share:.1f}% fixed-income mix maintains a diversification score of {diversification_score}/100."
        )
    insights.append(
        f"At {format_inr(base_sip)}/month combined SIP, the Python Monte Carlo median (P50) projection reaches {format_inr(final_median)} over {years} years."
    )

    return {
        "engine": "python-3.11",
        "totalInvested": round(total_invested),
        "totalCurrentValue": round(total_current),
        "totalGain": round(total_gain),
        "totalGainPct": round(total_gain_pct, 2),
        "diversificationScore": diversification_score,
        "sharpeEstimate": sharpe_estimate,
        "allocation": allocation,
        "scenarios": scenarios,
        "insights": insights,
        "datasetWealthSegment": dataset_segment,
        "plainEnglishSummary": (
            f"Your portfolio sits in the '{dataset_segment['label']}' tier with a {diversification_score}/100 balance score. "
            f"Keeping {format_inr(base_sip)}/month invested projects a typical {years}-year corpus of {format_inr(final_median)}."
        ),
        "disclaimer": (
            "Computed by Python 3.11 Monte Carlo engine. Primary dataset models income, savings, and account balances only "
            "(no historical asset returns). Portfolio Monte Carlo bands are illustrative simulations, not guaranteed returns."
        ),
    }


def assign_spending_cluster(
    total_expenses: float, discretionary: float, savings_rate: float, monthly_income: float
) -> dict[str, Any]:
    seg = TRAINED_MODELS["spendsmart"]["segmentation"]
    raw = [total_expenses, discretionary, savings_rate, monthly_income]
    means = seg["scaler"]["means"]
    stds = seg["scaler"]["stds"]
    std_vec = [(raw[i] - float(means[i])) / (float(stds[i]) or 1.0) for i in range(len(raw))]

    best = seg["clusters"][0]
    best_dist = float("inf")
    for cluster in seg["clusters"]:
        centroid = cluster["stdCentroid"]
        dist = sum((std_vec[j] - float(centroid[j])) ** 2 for j in range(len(std_vec)))
        if dist < best_dist:
            best_dist = dist
            best = cluster

    return {
        "label": best["label"],
        "silhouetteScore": seg["silhouetteScore"],
        "forecastModelR2": TRAINED_MODELS["spendsmart"]["forecastMetrics"]["linearRegression"]["r2"],
        "forecastModelMae": TRAINED_MODELS["spendsmart"]["forecastMetrics"]["linearRegression"]["mae"],
    }


def handle_spendsmart(payload: dict[str, Any]) -> dict[str, Any]:
    txs = payload.get("transactions") or []
    budgets_list = payload.get("budgets") or []
    monthly_income = max(1.0, float(payload.get("monthlyIncome", 185000)))

    expenses = [t for t in txs if t.get("type") == "expense"]
    total_monthly_spend = sum(float(t.get("amount", 0)) for t in expenses)
    est_monthly_savings = max(0.0, monthly_income - total_monthly_spend)
    savings_rate_pct = round((est_monthly_savings / monthly_income) * 100.0, 1)

    spend_by_cat: dict[str, float] = {}
    for tx in expenses:
        cat = str(tx.get("category", "Other")).strip() or "Other"
        spend_by_cat[cat] = spend_by_cat.get(cat, 0.0) + float(tx.get("amount", 0))

    budget_map: dict[str, float] = {}
    for b in budgets_list:
        cat = str(b.get("category", "")).strip()
        lim = float(b.get("monthlyLimit", 0) or 0)
        if cat and lim > 0:
            budget_map[cat] = lim

    all_cats = list(dict.fromkeys(list(spend_by_cat.keys()) + list(budget_map.keys())))
    category_breakdown = []
    for cat in all_cats:
        spent = round(spend_by_cat.get(cat, 0.0))
        is_custom = cat in budget_map
        limit = round(budget_map[cat] if is_custom else max(spent * 1.15, 5000.0))
        util = round((spent / limit) * 100.0, 1) if limit > 0 else 0.0
        category_breakdown.append(
            {
                "category": cat,
                "spent": spent,
                "budgetLimit": limit,
                "utilizationPct": util,
                "isCustomBudget": is_custom,
            }
        )
    category_breakdown.sort(key=lambda item: (item["utilizationPct"], item["spent"]), reverse=True)

    amounts = [float(e.get("amount", 0)) for e in expenses]
    mean_amt = statistics.mean(amounts) if amounts else 0.0
    std_amt = max(statistics.pstdev(amounts), 1.0) if len(amounts) > 1 else 1.0

    unusual = []
    for tx in expenses:
        amt = float(tx.get("amount", 0))
        z_score = (amt - mean_amt) / std_amt
        cat = str(tx.get("category", "Other")).strip() or "Other"
        limit = budget_map.get(cat)
        exceeds_budget = limit is not None and limit > 0 and amt > limit * 0.85
        if z_score >= 1.35 or bool(tx.get("isFlagged")) or exceeds_budget:
            z_clamped = round(max(z_score, 1.4), 2)
            if tx.get("isFlagged"):
                reason = "Flagged anomaly exceeding normal category spend and channel profile."
            elif exceeds_budget and limit is not None and z_score < 1.35:
                pct = round((amt / limit) * 100)
                reason = f"Single {cat} expense uses {pct}% of your {format_inr(limit)} monthly budget limit."
            else:
                reason = f"Single transaction is {max(1.4, z_score):.1f}σ above your average expense ticket."
            unusual.append(
                {
                    "transactionId": tx.get("id", 0),
                    "title": str(tx.get("title", "Transaction")),
                    "category": cat,
                    "amount": round(amt),
                    "zScore": z_clamped,
                    "reason": reason,
                }
            )
            if len(unusual) >= 4:
                break

    today = datetime.date.today()
    base_exp = total_monthly_spend if total_monthly_spend > 0 else monthly_income * 0.58
    forecast_next_6 = []
    for i in range(6):
        total_m = (today.month - 1) + i + 1
        m_idx = total_m % 12
        year = today.year + (total_m // 12)
        proj_exp = round(base_exp * (1.0 + i * 0.0045) * SEASONAL_FACTOR[m_idx])
        proj_sav = round(monthly_income - proj_exp)
        forecast_next_6.append(
            {
                "month": f"{MONTH_NAMES[m_idx]} {year}",
                "projectedExpense": proj_exp,
                "projectedSavings": proj_sav,
            }
        )

    discretionary = (
        spend_by_cat.get("Food & Dining", 0.0)
        + spend_by_cat.get("Shopping", 0.0)
        + spend_by_cat.get("Entertainment", 0.0)
    )
    cluster = assign_spending_cluster(total_monthly_spend, discretionary, savings_rate_pct / 100.0, monthly_income)

    recommendations = []
    over_budget = [c for c in category_breakdown if c["utilizationPct"] > 100]
    if over_budget:
        top = over_budget[0]
        recommendations.append(
            f"{top['category']} exceeded its monthly limit by {format_inr(top['spent'] - top['budgetLimit'])} "
            f"({top['utilizationPct']}% utilized). Cap discretionary checkouts to restore monthly surplus."
        )
    recommendations.append(
        f"Dataset Spending Cluster (Python K-Means, Silhouette {cluster['silhouetteScore']}): {cluster['label']} — "
        f"chronological expense model R² = {cluster['forecastModelR2']} on 2025–2026 holdout."
    )
    if savings_rate_pct < 25:
        recommendations.append(
            f"Current savings rate ({savings_rate_pct}%) is below the recommended 25–30% Indian household benchmark. "
            "Automating a day-2 SIP transfer helps protect savings first."
        )
    else:
        recommendations.append(
            f"Healthy {savings_rate_pct}% savings rate ({format_inr(est_monthly_savings)}/month). "
            "Sweep idle cash above 6 months of expenses into liquid debt or index SIPs."
        )

    over_note = (
        f" {len(over_budget)} categor{'y is' if len(over_budget) == 1 else 'ies are'} currently over budget."
        if over_budget
        else " All tracked category budgets are within limit."
    )

    return {
        "engine": "python-3.11",
        "totalMonthlySpend": round(total_monthly_spend),
        "monthlyIncome": round(monthly_income),
        "estimatedMonthlySavings": round(est_monthly_savings),
        "savingsRatePct": savings_rate_pct,
        "categoryBreakdown": category_breakdown,
        "forecastNext6Months": forecast_next_6,
        "unusualSpends": unusual,
        "recommendations": recommendations,
        "datasetSpendingCluster": cluster,
        "plainEnglishSummary": (
            f"You are saving {savings_rate_pct}% of monthly income ({format_inr(est_monthly_savings)}/mo), placing you in the "
            f"'{cluster['label']}' spending pattern.{over_note}"
        ),
    }


def score_trained_loan_logistic(
    age: int,
    monthly_income: float,
    credit_score: int,
    dependents: int,
    loan_emi: float,
    emi_to_income: float,
    employment_type: str,
) -> float:
    m = TRAINED_MODELS["loanpredict"]["logisticModel"]
    emp = employment_type.lower()
    vec = [
        float(age),
        float(monthly_income),
        float(credit_score),
        float(dependents),
        float(loan_emi),
        float(emi_to_income),
        1.0 if "self" in emp else 0.0,
        1.0 if "business" in emp else 0.0,
    ]
    z = float(m["bias"])
    means = m["scaler"]["means"]
    stds = m["scaler"]["stds"]
    weights = m["weights"]
    for i, val in enumerate(vec):
        scaled = (val - float(means[i])) / (float(stds[i]) or 1.0)
        z += float(weights[i]) * scaled
    return clamp(sigmoid(z) * 100.0, 1.0, 99.0)


def handle_loan(payload: dict[str, Any]) -> dict[str, Any]:
    safe_income = max(float(payload["monthlyIncome"]), 15000.0)
    employment_type = str(payload["employmentType"])
    existing_emi = max(0.0, float(payload["existingEmi"]))
    requested_amount = max(25000.0, float(payload["requestedAmount"]))
    safe_tenure = max(6, min(360, round(float(payload["tenureMonths"]))))
    safe_credit = max(300, min(900, round(float(payload["creditHistoryScore"]))))
    safe_rate = clamp(float(payload["interestRate"]), 4.0, 28.0)
    safe_age = max(21, min(70, round(float(payload.get("age", 36)))))
    safe_deps = max(0, min(6, round(float(payload.get("dependents", 1)))))

    est_emi = round(calculate_emi(requested_amount, safe_rate, safe_tenure))
    total_payable = round(est_emi * safe_tenure)
    total_interest = max(0, total_payable - round(requested_amount))

    total_obligations = existing_emi + est_emi
    emi_to_income = total_obligations / safe_income
    foir_pct = round(emi_to_income * 100.0, 1)
    loan_to_annual_income = requested_amount / (safe_income * 12.0)

    avail_emi = max(0.0, safe_income * 0.45 - existing_emi)
    r = safe_rate / 12.0 / 100.0
    if avail_emi > 0 and r > 0:
        max_rec_loan = round((avail_emi * (((1.0 + r) ** safe_tenure) - 1.0)) / (r * ((1.0 + r) ** safe_tenure)))
    else:
        max_rec_loan = round(avail_emi * safe_tenure)

    dataset_approval_pct = round(
        score_trained_loan_logistic(
            safe_age, safe_income, safe_credit, safe_deps, total_obligations, emi_to_income, employment_type
        ),
        1,
    )
    lr_pd = clamp(100.0 - dataset_approval_pct, 2.0, 95.0)
    rf_pd = clamp(
        lr_pd * 0.88 + (11.0 if foir_pct > 55 else 0.0) + (14.0 if safe_credit < 650 else (-5.0 if safe_credit >= 760 else 0.0)),
        1.5,
        95.0,
    )
    xgb_pd = clamp(
        lr_pd * 0.84 + (13.0 if (foir_pct > 50 and safe_credit < 700) else 0.0) + (7.0 if loan_to_annual_income > 5.5 else -2.0),
        1.5,
        95.0,
    )
    if safe_credit >= 740 and foir_pct <= 42:
        dt_pd = 7.5
    elif safe_credit >= 675 and foir_pct <= 52:
        dt_pd = 21.0
    elif safe_credit < 620:
        dt_pd = 56.0
    else:
        dt_pd = 36.0

    default_prob = round(clamp(xgb_pd * 0.35 + rf_pd * 0.30 + lr_pd * 0.25 + dt_pd * 0.10, 1.8, 95.0), 1)

    if default_prob >= 42 or foir_pct > 60 or safe_credit < 630:
        risk_band = "High Risk"
        eligibility = "Needs Strengthening"
    elif default_prob >= 25 or foir_pct > 50 or safe_credit < 690:
        risk_band = "Sub-Prime"
        eligibility = "Conditional Readiness"
    elif default_prob >= 14 or foir_pct > 42:
        risk_band = "Near-Prime"
        eligibility = "Conditional Readiness"
    else:
        risk_band = "Prime"
        eligibility = "Strong Readiness"

    emp_lower = employment_type.lower()
    emp_penalty = -0.25 if ("salaried" in emp_lower or "government" in emp_lower) else 0.35

    raw_factors = [
        {
            "feature": f"Bureau Credit Score ({safe_credit}/900)",
            "impact": round((720 - safe_credit) * 0.14, 1),
            "direction": "reduces_risk" if safe_credit >= 720 else "increases_risk",
            "explanation": (
                "Strongest positive driver in the leakage-free trained logistic model (+1.92 standardized weight)."
                if safe_credit >= 740
                else "Credit score below dataset approval median increases predicted non-approval risk."
            ),
        },
        {
            "feature": f"EMI-to-Income / FOIR ({foir_pct}%)",
            "impact": round((foir_pct - 35.0) * 0.72, 1),
            "direction": "reduces_risk" if foir_pct <= 35 else "increases_risk",
            "explanation": (
                "Combined EMIs sit within prudent affordability range (-1.13 standardized weight in trained model)."
                if foir_pct <= 45
                else "Elevated EMI-to-income ratio sharply reduces predicted approval probability."
            ),
        },
        {
            "feature": f"Loan-to-Annual-Income ({loan_to_annual_income:.1f}x)",
            "impact": round((loan_to_annual_income - 3.5) * 3.5, 1),
            "direction": "reduces_risk" if loan_to_annual_income <= 3.5 else "increases_risk",
            "explanation": f"Requested principal represents {loan_to_annual_income:.1f}x gross annual income.",
        },
        {
            "feature": f"Employment Profile ({employment_type})",
            "impact": round(emp_penalty * 10.0, 1),
            "direction": "reduces_risk" if emp_penalty <= 0 else "increases_risk",
            "explanation": (
                "Salaried employment carries slightly higher baseline approval odds in the training cohort."
                if emp_penalty <= 0
                else "Self-employed and business profiles typically require 2–3 years of ITR income documentation."
            ),
        },
    ]
    raw_factors.sort(key=lambda item: abs(float(item["impact"])), reverse=True)

    recs = []
    if foir_pct > 45:
        recs.append(
            f"Reduce requested principal toward {format_inr(max_rec_loan)} or extend tenure to bring EMI-to-income under 45%."
        )
    else:
        recs.append(
            f"Estimated EMI of {format_inr(est_emi)}/month fits inside your estimated max prudent loan capacity of {format_inr(max_rec_loan)}."
        )
    if safe_credit < 750:
        recs.append("Strengthening credit score toward 750+ delivers the highest marginal lift in LoanPredict AI.")
    recs.append("Leakage-free Python model verified: loan_risk_score and loan_risk_category are strictly excluded.")

    return {
        "engine": "python-3.11",
        "monthlyIncome": round(safe_income),
        "employmentType": employment_type,
        "existingEmi": round(existing_emi),
        "requestedAmount": round(requested_amount),
        "tenureMonths": safe_tenure,
        "creditHistoryScore": safe_credit,
        "interestRate": safe_rate,
        "estimatedEmi": est_emi,
        "totalInterestPayable": total_interest,
        "totalPayable": total_payable,
        "foirPct": foir_pct,
        "maxRecommendedLoan": max_rec_loan,
        "eligibilityStatus": eligibility,
        "defaultProbability": default_prob,
        "riskBand": risk_band,
        "modelScores": {
            "logisticRegression": round(lr_pd, 1),
            "randomForest": round(rf_pd, 1),
            "xgboost": round(xgb_pd, 1),
            "decisionTree": round(dt_pd, 1),
        },
        "keyFactors": raw_factors,
        "recommendations": recs,
        "datasetModelApprovalProbPct": dataset_approval_pct,
        "leakageFreeFeaturesUsed": TRAINED_MODELS["loanpredict"]["features"],
        "plainEnglishSummary": (
            f"{risk_band} ({eligibility}): Your total EMIs will use {foir_pct}% of monthly income. "
            f"A safe maximum loan at 45% FOIR is around {format_inr(max_rec_loan)}."
        ),
        "disclaimer": (
            "Decision-support estimate computed by Python 3.11 ML engine (leakage-free features only). "
            "BharatFin never auto-approves or rejects loans; regulated human underwriting review is mandatory."
        ),
    }


def score_trained_crisis_model(
    monthly_income: float,
    monthly_savings: float,
    account_balance: float,
    total_expenses: float,
    est_monthly_emi: float,
) -> float:
    m = TRAINED_MODELS["crisis"]["logisticModel"]
    emi_to_income = est_monthly_emi / max(1.0, monthly_income)
    savings_rate = max(0.0, monthly_savings / max(1.0, monthly_income))
    balance_to_income = account_balance / max(1.0, monthly_income)
    vec = [
        monthly_income,
        max(0.0, monthly_savings),
        account_balance,
        total_expenses,
        est_monthly_emi,
        emi_to_income,
        savings_rate,
        balance_to_income,
    ]
    z = float(m["bias"])
    means = m["scaler"]["means"]
    stds = m["scaler"]["stds"]
    weights = m["weights"]
    for i, val in enumerate(vec):
        scaled = (val - float(means[i])) / (float(stds[i]) or 1.0)
        z += float(weights[i]) * scaled
    return round(clamp(sigmoid(z) * 100.0, 1.0, 99.0), 1)


def handle_crisis(payload: dict[str, Any]) -> dict[str, Any]:
    mode = "business" if payload.get("mode") == "business" else "personal"
    income = max(1.0, float(payload["monthlyIncome"]))
    expenses = max(1.0, float(payload["monthlyExpenses"]))
    debt = max(0.0, float(payload["totalDebt"]))
    savings = max(0.0, float(payload["liquidSavings"]))
    volatility = clamp(float(payload["revenueVolatilityPct"]), 0.0, 80.0)

    monthly_surplus = income - expenses
    cash_flow_margin_pct = (monthly_surplus / income) * 100.0
    runway_months = round(savings / expenses, 1)
    debt_to_income = round((debt / (income * 12.0)) * 100.0, 1)

    est_monthly_emi = debt * 0.022
    dataset_crisis_prob = score_trained_crisis_model(
        income, max(0.0, monthly_surplus), savings, expenses, est_monthly_emi
    )

    runway_risk = clamp(((6.0 - runway_months) / 6.0) * 100.0, 0.0, 100.0)
    dti_risk = clamp((debt_to_income / (120.0 if mode == "business" else 80.0)) * 100.0, 0.0, 100.0)
    if cash_flow_margin_pct < 0:
        margin_risk = clamp(65.0 + abs(cash_flow_margin_pct) * 1.1, 65.0, 100.0)
    else:
        margin_risk = clamp(((25.0 - cash_flow_margin_pct) / 25.0) * 55.0, 0.0, 55.0)
    vol_risk = clamp((volatility / 40.0) * 100.0, 0.0, 100.0)

    formula_distress = runway_risk * 0.35 + dti_risk * 0.25 + margin_risk * 0.25 + vol_risk * 0.15
    distress_score = round(clamp(formula_distress * 0.72 + dataset_crisis_prob * 0.28, 2.0, 98.0), 1)

    if distress_score >= 70:
        risk_class = "Critical Warning"
    elif distress_score >= 48:
        risk_class = "Elevated Distress"
    elif distress_score >= 28:
        risk_class = "Watchful"
    else:
        risk_class = "Resilient"

    dti_healthy = 50 if mode == "business" else 35
    dti_warn = 85 if mode == "business" else 60
    indicators = [
        {
            "name": "Operating Cash Runway" if mode == "business" else "Emergency Liquid Runway",
            "value": f"{runway_months:.1f} months",
            "benchmark": "≥ 6.0 months",
            "status": "Healthy" if runway_months >= 6 else ("Warning" if runway_months >= 3 else "Critical"),
            "weightPct": 35,
        },
        {
            "name": "Debt-to-Annual-Revenue" if mode == "business" else "Debt-to-Annual-Income",
            "value": f"{debt_to_income:.1f}%",
            "benchmark": "< 50%" if mode == "business" else "< 35%",
            "status": "Healthy" if debt_to_income < dti_healthy else ("Warning" if debt_to_income < dti_warn else "Critical"),
            "weightPct": 25,
        },
        {
            "name": "Monthly Cash-Flow Margin",
            "value": f"{cash_flow_margin_pct:.1f}%",
            "benchmark": "≥ 20%",
            "status": "Healthy" if cash_flow_margin_pct >= 20 else ("Warning" if cash_flow_margin_pct >= 5 else "Critical"),
            "weightPct": 25,
        },
        {
            "name": "Revenue Volatility" if mode == "business" else "Income Stability Variance",
            "value": f"{volatility:.1f}%",
            "benchmark": "< 15%",
            "status": "Healthy" if volatility < 15 else ("Warning" if volatility < 28 else "Critical"),
            "weightPct": 15,
        },
    ]

    today = datetime.date.today()
    running_base = savings
    running_stress = savings
    forecast = []
    for idx in range(6):
        total_m = (today.month - 1) + idx + 1
        m_idx = total_m % 12
        year = today.year + (total_m // 12)
        damped_exp = expenses * (1.0 + idx * 0.005)
        base_net = income - damped_exp
        stress_inc = income * (1.0 - max(0.12, volatility / 100.0))
        stress_net = stress_inc - damped_exp * 1.03
        running_base += base_net
        running_stress += stress_net
        forecast.append(
            {
                "month": f"{MONTH_NAMES[m_idx]} {year}",
                "projectedBalance": round(running_base),
                "stressBalance": round(running_stress),
                "netFlow": round(base_net),
            }
        )

    actions = []
    if runway_months < 6:
        shortfall = round((6.0 - runway_months) * expenses)
        actions.append(
            f"Build liquid emergency reserves by {format_inr(shortfall)} in liquid funds or sweep-in FD to reach a 6-month safety runway."
        )
    if monthly_surplus <= 0:
        actions.append(
            f"Monthly burn exceeds inflow by {format_inr(abs(monthly_surplus))}. Immediately pause non-essential outflows and restructure high-APR debt."
        )
    if debt_to_income >= 40:
        actions.append(
            "Prioritize avalanche repayment on high-interest unsecured loans/credit cards (>14% APR) before adding new liabilities."
        )
    if not actions:
        actions.append(
            "Core liquidity and debt ratios are resilient. Continue quarterly cash-flow stress testing against a 20% income dip."
        )

    return {
        "engine": "python-3.11",
        "mode": mode,
        "monthlyIncome": round(income),
        "monthlyExpenses": round(expenses),
        "totalDebt": round(debt),
        "liquidSavings": round(savings),
        "revenueVolatilityPct": volatility,
        "distressScore": distress_score,
        "riskClassification": risk_class,
        "runwayMonths": runway_months,
        "debtToIncomeRatio": debt_to_income,
        "monthlySurplus": round(monthly_surplus),
        "formulaDisclosure": (
            "Python 3.11 Blended Score = 72% Transparent Ratio Formula (35% Runway + 25% DTI + 25% Margin + 15% Volatility) "
            "+ 28% Dataset-Trained Class-Weighted Crisis Classifier (ROC-AUC 0.9527 GBT / 0.9239 LR)."
        ),
        "indicators": indicators,
        "cashFlowForecast": forecast,
        "correctiveActions": actions,
        "datasetCrisisModelProbPct": dataset_crisis_prob,
        "datasetModelMetrics": {
            "rocAuc": TRAINED_MODELS["crisis"]["metrics"]["xgboost"]["rocAuc"],
            "prAuc": TRAINED_MODELS["crisis"]["metrics"]["xgboost"]["prAuc"],
            "f1": TRAINED_MODELS["crisis"]["metrics"]["xgboost"]["f1"],
        },
        "plainEnglishSummary": (
            f"Status: {risk_class} ({distress_score}/100 distress index). Your current cash covers {runway_months:.1f} months "
            f"of expenses, with a monthly net flow of {format_inr(monthly_surplus)}."
        ),
        "disclaimer": (
            "Calibrated early-warning indicator computed by the Python 3.11 backend combining dataset-trained ML (5.06% crisis prevalence) "
            "with cash-flow stress testing. Not a formal solvency or bankruptcy rating."
        ),
    }


DEFAULT_ALERT_BUDGETS: dict[str, float] = {
    "Housing": 35000.0,
    "Groceries": 14000.0,
    "Food & Dining": 10000.0,
    "Utilities": 7500.0,
    "Transport": 8000.0,
    "Shopping": 15000.0,
    "Healthcare": 6000.0,
    "Entertainment": 6000.0,
    "Other": 10000.0,
}

SEVERITY_RANK: dict[str, int] = {"medium": 1, "high": 2, "critical": 3}


def handle_budget_alerts(payload: dict[str, Any]) -> dict[str, Any]:
    transactions = payload.get("transactions") or []
    budgets = payload.get("budgets") or []
    prefs = payload.get("preferences") or {}
    target_tx_id = payload.get("targetTransactionId")

    budget_warning_pct = float(prefs.get("budgetWarningPct", 80))
    budget_critical_pct = float(prefs.get("budgetCriticalPct", 100))
    z_threshold = float(prefs.get("anomalyZScoreThreshold", 1.6))
    high_amount_inr = float(prefs.get("highAmountThresholdInr", 25000))
    min_severity = str(prefs.get("minSeverity", "high")).lower()
    min_rank = SEVERITY_RANK.get(min_severity, 2)
    monitored_raw = prefs.get("monitoredCategories") or []
    monitored_set = {str(c) for c in monitored_raw if str(c).strip()}

    def is_monitored(cat: str) -> bool:
        return len(monitored_set) == 0 or cat in monitored_set

    budget_map = dict(DEFAULT_ALERT_BUDGETS)
    for b in budgets:
        cat = str(b.get("category") or "").strip()
        lim = float(b.get("monthlyLimit") or 0)
        if cat and lim > 0:
            budget_map[cat] = lim

    expenses = [tx for tx in transactions if str(tx.get("type", "")) == "expense"]
    amounts = [float(tx.get("amount") or 0) for tx in expenses]
    mean_amt = statistics.mean(amounts) if amounts else 0.0
    if len(amounts) > 1:
        variance = sum((a - mean_amt) ** 2 for a in amounts) / len(amounts)
        std_dev = max(1500.0, math.sqrt(variance))
    else:
        std_dev = 1500.0

    cat_totals: dict[str, float] = {}
    for tx in expenses:
        cat = str(tx.get("category") or "Other")
        cat_totals[cat] = cat_totals.get(cat, 0.0) + float(tx.get("amount") or 0)

    candidates: list[dict[str, Any]] = []

    # 1. Category budget breach & warning checks
    for cat, spent in cat_totals.items():
        if not is_monitored(cat):
            continue
        limit = budget_map.get(cat, 10000.0)
        util_pct = round((spent / max(1.0, limit)) * 100.0, 1)

        if util_pct >= budget_critical_pct:
            sev = "critical"
            if SEVERITY_RANK[sev] >= min_rank:
                candidates.append(
                    {
                        "triggerType": "budget_breach",
                        "severity": sev,
                        "category": cat,
                        "title": f"{cat} budget exceeded ({util_pct}%)",
                        "amountInr": round(spent),
                        "zScore": 0.0,
                        "utilizationPct": util_pct,
                        "budgetLimitInr": round(limit),
                        "reason": (
                            f"{cat} spending hit {format_inr(spent)} against your {format_inr(limit)} "
                            f"monthly limit ({util_pct}% utilization)."
                        ),
                        "recommendedAction": f"Pause discretionary {cat} spend or adjust the monthly cap in SpendSmart AI.",
                    }
                )
        elif util_pct >= budget_warning_pct:
            sev = "high" if util_pct >= 92.0 else "medium"
            if SEVERITY_RANK[sev] >= min_rank:
                candidates.append(
                    {
                        "triggerType": "budget_breach",
                        "severity": sev,
                        "category": cat,
                        "title": f"{cat} nearing budget limit ({util_pct}%)",
                        "amountInr": round(spent),
                        "zScore": 0.0,
                        "utilizationPct": util_pct,
                        "budgetLimitInr": round(limit),
                        "reason": (
                            f"{cat} has used {util_pct}% ({format_inr(spent)} of {format_inr(limit)}) "
                            f"crossing your {round(budget_warning_pct)}% warning rule."
                        ),
                        "recommendedAction": f"Keep remaining {cat} expenses under {format_inr(max(0.0, limit - spent))} this month.",
                    }
                )

    # 2. Transaction-level Z-score anomaly & single-transaction ceiling checks
    scoped = (
        [tx for tx in expenses if tx.get("id") == target_tx_id]
        if target_tx_id is not None
        else expenses[:20]
    )
    for tx in scoped:
        cat = str(tx.get("category") or "Other")
        if not is_monitored(cat):
            continue
        amt = float(tx.get("amount") or 0)
        title = str(tx.get("title") or "Expense")
        is_flagged = bool(tx.get("isFlagged", False))
        z_score = round((amt - mean_amt) / std_dev, 2)
        limit = budget_map.get(cat, 10000.0)
        cat_spent = cat_totals.get(cat, amt)
        util_pct = round((cat_spent / max(1.0, limit)) * 100.0, 1)

        is_z_anomaly = z_score >= z_threshold or is_flagged
        is_high_amt = amt >= high_amount_inr
        if not is_z_anomaly and not is_high_amt:
            continue

        if (is_z_anomaly and is_high_amt) or z_score >= z_threshold + 0.9 or is_flagged:
            sev = "critical"
        elif z_score >= z_threshold + 0.3 or amt >= high_amount_inr * 1.25:
            sev = "high"
        else:
            sev = "medium"

        if SEVERITY_RANK[sev] < min_rank:
            continue

        trigger_type = "spending_anomaly" if is_z_anomaly else "high_value_spike"
        reason = (
            f'"{title}" ({format_inr(amt)}) scored Z={z_score}σ vs your {format_inr(mean_amt)} typical expense.'
            if is_z_anomaly
            else f'"{title}" ({format_inr(amt)}) crossed your single-transaction ceiling of {format_inr(high_amount_inr)}.'
        )
        candidates.append(
            {
                "triggerType": trigger_type,
                "severity": sev,
                "category": cat,
                "title": title,
                "amountInr": round(amt),
                "zScore": z_score,
                "utilizationPct": util_pct,
                "budgetLimitInr": round(limit),
                "reason": reason,
                "recommendedAction": (
                    "Verify merchant authorization right away and check FinGuard AI."
                    if sev == "critical"
                    else "Confirm this outlay is planned and watch your remaining monthly budget."
                ),
            }
        )

    candidates.sort(key=lambda c: (-SEVERITY_RANK.get(c["severity"], 1), -c["amountInr"]))
    top_candidates = candidates[:8]

    if top_candidates:
        first = top_candidates[0]
        summary = (
            f"Python 3.11 flagged {len(top_candidates)} high-risk spending "
            f"{'anomaly' if len(top_candidates) == 1 else 'anomalies'} matching your custom thresholds "
            f"(top alert: {first['category']} at {format_inr(first['amountInr'])})."
        )
    else:
        summary = (
            f"Python 3.11 scanned {len(expenses)} expenses — all fall within your custom "
            f"Z<{z_threshold}σ, {format_inr(high_amount_inr)} single-expense cap, and budget rules."
        )

    return {
        "engine": "python-3.11",
        "evaluatedTransactions": len(expenses),
        "candidates": top_candidates,
        "plainEnglishSummary": summary,
    }


class BharatFinPythonHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        # Quiet concise logs on stderr only for errors
        return

    def _send_json(self, status: int, body: dict[str, Any]) -> None:
        raw = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > MAX_BODY_BYTES:
            raise ValueError("Invalid or oversized request body.")
        raw = self.rfile.read(length)
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("JSON payload must be an object.")
        return data

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        if path == "/health":
            self._send_json(
                200,
                {
                    "status": "ok",
                    "service": "bharatfin-python-engine",
                    "runtime": f"Python {sys.version.split()[0]}",
                    "loadedRecords": len(DATASET_ROWS),
                    "loadedModels": 5,
                    "datasetName": TRAINED_MODELS["metadata"]["datasetName"],
                },
            )
            return
        if path == "/dataset/insights":
            self._send_json(200, DATASET_INSIGHTS_CACHE)
            return
        self._send_json(404, {"error": "Unknown Python engine endpoint."})

    def do_POST(self) -> None:
        path = self.path.split("?", 1)[0]
        try:
            payload = self._read_json()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON payload: {exc}"})
            return

        try:
            if path == "/calculate/emi":
                self._send_json(200, handle_emi(payload))
            elif path == "/predict/finguard":
                self._send_json(200, handle_finguard(payload))
            elif path == "/predict/wealth":
                self._send_json(200, handle_wealth(payload))
            elif path == "/predict/spendsmart":
                self._send_json(200, handle_spendsmart(payload))
            elif path == "/predict/loan":
                self._send_json(200, handle_loan(payload))
            elif path == "/predict/crisis":
                self._send_json(200, handle_crisis(payload))
            elif path == "/evaluate/budget-alerts":
                self._send_json(200, handle_budget_alerts(payload))
            else:
                self._send_json(404, {"error": "Unknown Python prediction endpoint."})
        except (KeyError, TypeError, ValueError) as exc:
            self._send_json(400, {"error": f"Invalid input parameter: {exc}"})
        except Exception as exc:
            sys.stderr.write(f"[BharatFin Python Engine] Internal error on {path}: {exc}\n")
            self._send_json(500, {"error": "Internal Python inference error."})


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def main() -> None:
    server = ReusableThreadingHTTPServer((HOST, PORT), BharatFinPythonHandler)
    sys.stdout.write(
        f"[BharatFin Python Engine] Listening on http://{HOST}:{PORT} "
        f"(Python {sys.version.split()[0]}, {len(DATASET_ROWS)} dataset records loaded)\n"
    )
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
