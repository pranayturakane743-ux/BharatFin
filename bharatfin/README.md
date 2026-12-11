# BharatFin — Intelligence for Every Financial Decision

**GitHub:** https://github.com/pranayturakane743-ux

BharatFin is a full-stack Indian financial intelligence platform unifying five independent AI financial services, interactive Three.js 3D visualization, PostgreSQL relational persistence, Firebase Authentication, and a server-side Gemini Intelligence Assistant.

## Five Independent AI Services

1. **FinGuard AI (`src/services/ai/finguard.ts`)** — Recall-prioritized fraud risk screening combining Logistic Regression, Random Forest, XGBoost-style interaction scoring, and Isolation Forest anomaly detection with SHAP-style risk attributions.
2. **WealthWise AI (`src/services/ai/wealthwise.ts`)** — 250-path Monte Carlo portfolio forecasting, Indian SIP modeling, Herfindahl-Hirschman diversification index, and Sharpe ratio diagnostics.
3. **SpendSmart AI (`src/services/ai/spendsmart.ts`)** — Automatic Indian merchant categorization, PostgreSQL monthly budget tracking, Z-score unusual spend detection, and 6-month seasonal expense forecasting.
4. **LoanPredict AI (`src/services/ai/loanpredict.ts`)** — Indian EMI & FOIR affordability calculator, multi-model probability of default estimates, explainable factors, and human underwriting review disclosures.
5. **Financial Crisis AI (`src/services/ai/crisis.ts`)** — Personal and Indian MSME cash-flow stress testing, liquid emergency runway tracking, and transparent weighted distress risk scoring.

## Architecture

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Three.js (interactive 3D Indian Financial Globe), Recharts, Lucide Icons.
- **Backend:** Express REST API (`/api/v1/*`) with Zod validation, Helmet security headers, rate limiting, and server-side `@google/genai` integration.
- **Database:** PostgreSQL managed via Drizzle ORM (`src/db/schema.ts`) with strict per-user data isolation (`user_uid`).
- **Authentication:** Firebase Google Sign-In verified server-side via Firebase Admin SDK (`src/middleware/auth.ts`).

## Local Setup & Commands

```bash
npm install
npm run lint     # TypeScript verification
npm test         # Run Vitest automated test suite
npm run build    # Production bundle
npm run dev      # Full-stack server on port 3000
```

## Docker Deployment

```bash
docker compose up --build
```
