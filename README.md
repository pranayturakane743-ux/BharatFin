# 🇮🇳 BharatFin – AI-Powered Financial Intelligence Platform

### Intelligence for Every Financial Decision.

<p align="center">
  <a href="https://github.com/pranayturakane743-ux">
    <img src="https://img.shields.io/badge/GitHub-pranayturakane743--ux-black?style=for-the-badge&logo=github" alt="GitHub Profile"/>
  </a>
  <img src="https://img.shields.io/badge/Domain-Data%20Science-blue?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/AI-Machine%20Learning-purple?style=for-the-badge"/>
  <img src="https://img.shields.io/badge/Status-In%20Development-orange?style=for-the-badge"/>
</p>

---

## 📌 About BharatFin

**BharatFin** is an AI-powered financial intelligence platform designed to bring multiple financial analytics and predictive services together in one ecosystem.

It combines Machine Learning, Predictive Analytics, Data Science, and Generative AI to help users understand financial patterns, identify potential risks, manage expenses, evaluate credit risk, and make informed financial decisions.

### 🎯 Project Vision

To build an intelligent financial ecosystem that makes financial analysis, risk monitoring, and predictive decision support more accessible.

---

## 🚀 Core AI Services

### 1. FinGuard AI – Fraud Detection
- Detect potentially fraudulent financial transactions.
- Identify unusual transaction patterns.
- Monitor suspicious activities.
- Generate fraud risk predictions.

**ML Algorithms:** Logistic Regression, Random Forest, XGBoost, Isolation Forest.

### 2. WealthWise AI – Wealth Analytics
- Analyze investment portfolios.
- Understand asset allocation.
- Forecast potential wealth scenarios.
- Evaluate portfolio performance.

**ML Techniques:** Regression, Random Forest, Clustering, Time-Series Analysis.

### 3. SpendSmart AI – Expense Intelligence
- Categorize and analyze expenses.
- Identify spending patterns.
- Track budgets and savings.
- Forecast future expenses.

**ML Algorithms:** K-Means, Decision Tree, Random Forest, Linear Regression.

### 4. LoanPredict AI – Credit Risk Prediction
- Estimate loan eligibility.
- Analyze applicant financial profiles.
- Predict potential loan default risk.
- Explain important prediction factors.

**ML Algorithms:** Logistic Regression, Random Forest, XGBoost, Decision Tree.

### 5. Financial Crisis AI – Financial Risk Prediction
- Identify financial distress indicators.
- Analyze cash-flow patterns.
- Forecast potential financial difficulties.
- Generate early-warning insights.

**ML Techniques:** Classification, Regression, Time-Series Forecasting, Anomaly Detection.

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[User] --> B[React Frontend]
    B --> C[FastAPI Backend]
    C --> D[Authentication and API Layer]
    D --> E[AI Service Layer]

    E --> F[FinGuard AI]
    E --> G[WealthWise AI]
    E --> H[SpendSmart AI]
    E --> I[LoanPredict AI]
    E --> J[Financial Crisis AI]

    F --> K[ML Models]
    G --> K
    H --> K
    I --> K
    J --> K

    K --> L[Prediction and Analytics]
    L --> M[Gemini AI Explanation Layer]
    M --> N[PostgreSQL Database]
    N --> O[Dashboard and Reports]
```

---

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, TypeScript, Tailwind CSS |
| Backend | Python, FastAPI |
| Data Analysis | Pandas, NumPy |
| Visualization | Matplotlib, Seaborn, Recharts |
| Machine Learning | Scikit-learn, XGBoost |
| Explainable AI | SHAP |
| Generative AI | Gemini API |
| Database | PostgreSQL |
| Development | Jupyter Notebook, VS Code |
| Deployment | GitHub, Vercel, Render, Docker |

---

## 📂 Project Structure

```text
BharatFin/
│
├── frontend/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── services/
│       └── assets/
│
├── backend/
│   ├── app/
│   ├── api/
│   ├── models/
│   ├── database/
│   └── main.py
│
├── ai_services/
│   ├── finguard_ai/
│   ├── wealthwise_ai/
│   ├── spendsmart_ai/
│   ├── loanpredict_ai/
│   └── financial_crisis_ai/
│
├── machine_learning/
│   ├── preprocessing/
│   ├── feature_engineering/
│   ├── training/
│   ├── evaluation/
│   └── explainability/
│
├── datasets/
├── notebooks/
├── reports/
├── documentation/
├── tests/
│
├── requirements.txt
├── .env.example
└── README.md
```

---

## 📊 Key Features

- Multi-service financial intelligence platform.
- AI-powered financial risk predictions.
- Fraud and anomaly detection.
- Expense and wealth analytics.
- Credit risk assessment.
- Interactive financial dashboards.
- Predictive analytics and forecasting.
- Explainable AI insights.
- Centralized financial reporting.

---

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/pranayturakane743-ux/BharatFin.git
cd BharatFin
```

### 2. Backend Setup

```bash
python -m venv venv
```

Activate the environment:

**Windows**
```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the backend:

```bash
uvicorn backend.app.main:app --reload
```

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

---

## 🔐 Environment Variables

Create a `.env` file in the backend directory.

```env
DATABASE_URL=your_postgresql_connection
GEMINI_API_KEY=your_gemini_api_key
JWT_SECRET=your_secret_key
```

Never upload your actual `.env` file or API keys to GitHub.

---

## 📈 Development Roadmap

- [ ] Project architecture and planning
- [ ] Financial dataset collection
- [ ] Data cleaning and preprocessing
- [ ] Exploratory Data Analysis
- [ ] FinGuard AI model development
- [ ] WealthWise AI model development
- [ ] SpendSmart AI model development
- [ ] LoanPredict AI model development
- [ ] Financial Crisis AI model development
- [ ] FastAPI backend integration
- [ ] React dashboard development
- [ ] Gemini AI integration
- [ ] Database integration
- [ ] Model evaluation and testing
- [ ] Deployment

---

## 🧠 Machine Learning Evaluation

| Service | Evaluation Metrics |
|---|---|
| FinGuard AI | Precision, Recall, F1-Score, PR-AUC |
| WealthWise AI | MAE, RMSE, MAPE |
| SpendSmart AI | MAE, RMSE, Silhouette Score |
| LoanPredict AI | Accuracy, Precision, Recall, ROC-AUC |
| Financial Crisis AI | Recall, Precision, PR-AUC, Forecasting MAE |

---

## 📊 GitHub Statistics

<p align="center">
  <img src="https://github-readme-stats.vercel.app/api?username=pranayturakane743-ux&show_icons=true&theme=tokyonight&hide_border=true" height="165"/>
  <img src="https://github-readme-stats.vercel.app/api/top-langs/?username=pranayturakane743-ux&layout=compact&theme=tokyonight&hide_border=true" height="165"/>
</p>

<p align="center">
  <img src="https://streak-stats.demolab.com?user=pranayturakane743-ux&theme=tokyonight&hide_border=true" alt="GitHub Streak"/>
</p>

---

## 🐍 Contribution Animation

Once the contribution workflow is configured, this image can display your GitHub contribution activity.

<p align="center">
  <img src="https://raw.githubusercontent.com/pranayturakane743-ux/pranayturakane743-ux/output/github-contribution-grid-snake.svg" alt="GitHub Contribution Snake"/>
</p>

To enable it, create a GitHub Actions workflow in your profile repository:

`pranayturakane743-ux/.github/workflows/snake.yml`

Configure the workflow to generate and publish the contribution snake SVG to the `output` branch.

---

## 🤝 Contributing

Contributions, suggestions, and improvements are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Submit a pull request.

---

## ⚠️ Disclaimer

BharatFin is an educational and development project. Its predictions and insights are intended for informational and decision-support purposes only. They are not guaranteed financial outcomes or professional financial, investment, or lending advice. Financial decisions should involve appropriate human review.

---

## 👨‍💻 Developer

**Pranay Turakane**

Data Science | Machine Learning | AI | Financial Analytics

- GitHub: https://github.com/pranayturakane743-ux
- Repository: https://github.com/pranayturakane743-ux/BharatFin

---

<p align="center">
  <b>🇮🇳 BharatFin – Intelligence for Every Financial Decision.</b>
</p>
