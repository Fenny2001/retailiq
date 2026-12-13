# RetailIQ — AI-Powered Inventory & Business Intelligence for Small Retailers

**Suggested GitHub repo description:** RetailIQ — demand forecasting, stockout warnings, and budget-aware reorder recommendations for independent convenience and grocery stores. Tool-calling AI assistant over analytics/forecasting tools. React/Netlify, Express/Render, Neon Postgres.

A full-stack retail intelligence MVP built by **Mihir Sanjeevan Peddi** (UMass Boston MSIS coursework: Database Management, Business Intelligence, Big Data, Machine Learning; Data Analyst at VJ Creative Solutions LLC).

## Live demo

- Frontend (Netlify): https://retailiq-ufzv.netlify.app/
- Backend API (Render): https://retailiq-api-wme4.onrender.com/ (health: `/api/health`)
- Database: Neon Postgres

> **Simulated data notice:** Every figure in this demo comes from a deterministic **synthetic simulation** of one small store (42 SKUs, 180 days of daily sales, current stock, costs, suppliers, lead times), generated in code with a fixed seed. It is **not** real store data and **not** observed inventory. See [Dataset & limitations](#dataset--limitations).

## The problem

Independent convenience stores and small grocers make daily decisions — what to order, how much, when — without the analytics available to large supermarket chains. Poor forecasting creates two expensive problems: **stockouts** (lost sales) and **excess inventory** (cash tied up on shelves). Owners check reports manually or decide on gut feeling.

## Target customer

Independent convenience stores and small grocery retailers with no dedicated data analyst. Initial wedge (hypothesis, to validate with store owners):

- Simple CSV-based onboarding instead of complex POS integrations
- Recommendations constrained by the store's actual purchasing budget
- Explainable predictions (method + backtest accuracy shown), not just AI-generated answers
- An interface designed for owners, not data scientists
- Affordable pricing for small businesses (see pricing hypothesis below)

## What it does

The owner opens RetailIQ and sees:

- **KPIs** — revenue/profit (30d), stockout risks, dead-stock value, inventory at cost
- **Likely to run out** — stock, days of cover, supplier lead time, reorder point, status
- **Top sellers / most profitable / slow movers** — with tied-up value for dead stock
- **Demand forecast** — 7/14/30 days per product with ~80% prediction intervals and backtest accuracy
- **Reorder recommendations** — enter a budget (default $500); get a prioritized order list with quantities, cost, expected profit, and a plain-English reason per item, capped to the budget
- **Unusual sales activity** — spike/drop alerts vs the prior 28 days
- **AI assistant** — ask *"What should I reorder today with a budget of $500?"* A tool-calling agent runs the analytics/forecasting tools and explains the results. Numbers come only from tool execution; Google Gemini (free tier, when `GEMINI_API_KEY` is set) explains those grounded results and never invents metrics. Recommendations are labelled suggestions.

## Architecture

```
React + Vite frontend (Netlify)
        │  VITE_API_URL
        ▼
Node + Express API (Render) ── analytics / forecasting / inventory / anomaly engine
        │                      └─ AI assistant (tool calling; Google Gemini explains results, deterministic fallback)
        ▼
Neon Postgres (suppliers, products, inventory, daily_sales, users)
        └─ in-memory simulated dataset fallback when DATABASE_URL is unset/unreachable
```

- **Frontend:** React, Vite, Recharts. Light, friendly retail-product design (warm cream, deep teal/coral, Sora + Inter) with an animated marketing landing page (morning-briefing mock, animated stock bars, counters, marquee, scroll-reveal), login/sign-up pages, and the owner dashboard behind auth. Works offline against a bundled demo snapshot if the API is unreachable (badged "Offline demo snapshot").
- **Auth:** real accounts against the API — scrypt password hashing (Node `crypto`), HMAC-signed 7-day tokens, `users` table in Neon (in-memory fallback without `DATABASE_URL`). Set `AUTH_SECRET` in production. **Demo account (seeded, clearly a demo): `demo@retailiq.app` / `demo1234`** — also available as a one-click button on the login page.
- **Backend:** Express API; pure analytics functions shared by endpoints and agent tools.
- **Database:** Neon Postgres; tables auto-created and auto-seeded (idempotent) on first boot when `DATABASE_URL` is set.
- **AI assistant:** tool registry (`get_overview`, `get_stockout_risks`, `get_slow_movers`, `get_top_products`, `forecast_demand`, `recommend_reorder`, `detect_anomalies`). With `GEMINI_API_KEY` set, tools execute first and **Google Gemini** (`GEMINI_MODEL`, default `gemini-flash-lite-latest`, free tier) synthesizes a plain-English answer grounded only in the tool results (response `mode: "gemini"`); on any Gemini error it falls back to the deterministic answer. An OpenAI-compatible LLM (`LLM_API_KEY`) is a secondary option. Without any key, a deterministic planner + templated synthesis answers the same questions. No key is required to run the demo.

### API

| Endpoint | Description |
|---|---|
| `GET /api/health` | Service, database, and agent mode |
| `GET /api/overview` | KPIs + 60-day trend |
| `GET /api/products` | All SKUs with stock, days of cover, margin, velocity, status, reorder point, EOQ |
| `GET /api/analytics` | Categories, top sellers, most profitable, slow movers, stockout risks |
| `GET /api/forecast?days=7\|14\|30` | Per-product + total forecast with intervals and backtest evaluation |
| `GET /api/recommendations?budget=500` | Budget-constrained prioritized reorder list |
| `GET /api/anomalies` | Sales spike/drop alerts (z-score vs prior 28 days) |
| `GET /api/evaluation` | Forecast backtest vs seasonal-naive baseline |
| `POST /api/agent/chat` | `{ "message": "..." }` → grounded answer + agent steps |
| `POST /api/auth/signup` | `{ name, email, password, storeName? }` → user + token (409 if email exists) |
| `POST /api/auth/login` | `{ email, password }` → user + token (401 on wrong credentials) |
| `GET /api/auth/me` | `Authorization: Bearer <token>` → current user |

## Dataset & limitations

**Current demo data is simulated.** The generator (`backend/src/sampleData.js`) creates 42 SKUs across Beverages, Snacks, Dairy, Grocery, Household, and Personal Care; 180 days of daily sales with weekday seasonality, per-product trends, and occasional promotion spikes/supply dips; plus current stock, unit cost, selling price, supplier, and lead time. Stock levels are deliberately varied so the demo contains genuine stockout risks and dead stock.

Why simulate? The intended real-data sources — **M5 Forecasting (Walmart)**, **Corporación Favorita Grocery Sales**, and **UCI Online Retail** — provide sales history but **not** a small store's live stock, supplier lead times, purchase orders, or acquisition costs. M5 is also access-gated (Kaggle). So this MVP uses a clearly documented operational simulation layer for those fields. **Simulated inventory must never be presented as real observed inventory**, and simulated-data accuracy does not prove real-store accuracy.

Roadmap to real data: ingest M5/UCI for forecasting benchmarks → CSV upload onboarding for pilot stores → replace the simulation layer with each store's actual stock/cost/lead-time data → validate with 1–2 pilot stores before any commercial claims.

## ML / analytics methodology

- **Demand forecasting:** blend of weekday seasonal profile (8 weeks), seasonal-naive, 28-day level, and a damped linear trend (56 days). Prediction interval ≈ ±1.28 × recent demand stddev, widening with horizon (~80% interval). Chosen over heavier models for the MVP because it is explainable, fast, and honestly benchmarked; LightGBM/XGBoost with time-series cross-validation is the planned upgrade once real data is ingested.
- **Inventory optimization:** reorder point = avg daily demand × lead time + safety stock, where safety stock = 1.65 × demand stddev × √lead time (~95% service level). Days of cover and stockout-risk classification (critical / at-risk / healthy / slow / dead-stock). EOQ shown with documented assumptions ($25 ordering cost, 25%/yr holding cost). Reorder target = forecast demand over (lead time + 7 days) + safety stock; items prioritized by urgency then profit per dollar; quantities capped so total cost never exceeds the budget.
- **Anomaly detection:** z-score of daily units vs the prior 28 days (|z| ≥ 3 flagged as spike/drop). These are investigation alerts, not fraud accusations.
- **AI assistant:** tool calling over the above; budget parsed from the question; answers synthesized only from tool outputs — by Google Gemini when configured, otherwise deterministic templates.

## Evaluation (measured, simulated data)

Rolling-origin backtest: train on all but the last 28 days, forecast the held-out 28 days for all 42 products (1,176 product-days), compare against a seasonal-naive baseline (same weekday last week). Measured on the simulated dataset, 13 Dec 2026:

| Metric | RetailIQ model | Seasonal-naive baseline |
|---|---|---|
| WAPE | **25.93%** | 31.13% |
| MAE | **3.44 units/day** | 4.14 units/day |
| ~80% interval coverage | 90.73% | — |

The model beat the baseline on this simulated backtest; that is evidence the pipeline works, **not** evidence of real-store performance. Reproduce anytime via `GET /api/evaluation`.

Demo snapshot figures (simulated): 30-day revenue $47,286, profit $18,416 (38.95% margin), 19 stockout risks (11 critical), dead stock $1,343. A $500 reorder plan produced 4 items totaling $499.80 with $431.40 expected profit. These are illustrative simulation outputs, not business results.

## Run locally

```bash
# Backend (simulated in-memory data, no database needed)
cd backend && npm install && npm start        # http://localhost:4000

# Frontend (offline demo snapshot if VITE_API_URL unset)
cd frontend && npm install
VITE_API_URL=http://localhost:4000 npm run dev # http://localhost:5173
```

Optional: set `DATABASE_URL` (Neon) for Postgres persistence — tables auto-create and auto-seed on first boot. Set `GEMINI_API_KEY` (free from Google AI Studio; optional `GEMINI_MODEL`) for the Gemini assistant, or `LLM_API_KEY` for an OpenAI-compatible alternative. See `.env.example` files. Never commit a real `.env`.

## Deployment (free tier)

1. **Neon:** create a free Postgres project; copy the pooled connection string.
2. **Render:** new free Web Service from this repo (`render.yaml`: service `retailiq-api`, root `backend`, health `/api/health`); set `DATABASE_URL` and `AUTH_SECRET`; optionally set `GEMINI_API_KEY` for the Gemini assistant. First boot seeds the simulated dataset.
3. **Netlify:** import this repo (`netlify.toml`: base `frontend`); set `VITE_API_URL` to the Render URL; deploy.
4. Verify `/api/health`, `/api/overview` (`dataSource: neon-postgres`), and the frontend "Live API data" badge.

## Startup hypothesis (unvalidated)

RetailIQ is also a startup-validation project. **Nothing here is validated yet** — no customer interviews or pilots have happened, and the pricing below is a hypothesis to test, not researched market pricing:

- **Starter — $19/mo (hypothetical):** sales dashboard, CSV uploads, basic insights
- **Pro — $49/mo (hypothetical):** AI forecasting, inventory recommendations, AI assistant, alerts

Validation plan: interview 5–10 independent store owners (how they decide orders, stockout frequency, current tools, willingness to pay), recruit 1–2 pilot stores, compare recommendations against actual decisions, and measure stockout/excess-inventory change before building subscription features. A forecasting model that works on Walmart-scale or simulated data is not automatically useful for a small store — that distinction is the core thing to validate. Product name "RetailIQ" is a working name; trademark availability must be checked before commercial use.

## Roadmap (condensed 12-week plan)

1. **Weeks 1–2 — Research:** customer interviews; M5/UCI data inspection; KPI definitions
2. **Weeks 3–4 — Data engineering:** ingestion/CSV pipeline, Postgres dimensional model (star schema: FactSales/FactInventory/FactForecast, DimProduct/DimStore/DimDate/DimSupplier), data-quality checks
3. **Week 5 — Analytics:** EDA, product segmentation, BI report (Power BI)
4. **Weeks 6–7 — ML:** LightGBM/XGBoost vs baselines, time-series CV, prediction intervals, anomaly detection, experiment tracking
5. **Week 8 — Inventory intelligence:** safety stock, reorder points, budget-constrained purchasing, policy simulation
6. **Week 9 — GenAI:** LLM assistant hardening, access controls, answer-correctness checks
7. **Week 10 — Product:** dashboard polish, CSV upload UI, product drilldowns
8. **Week 11 — Testing/deployment:** automated tests, Docker, monitoring
9. **Week 12 — Validation:** store-owner pilot, usability feedback, measured impact

**MVP status:** this repo is a working vertical slice of phases 2–7 on simulated data (dashboard, forecasting + backtest, inventory recommendations, anomaly alerts, tool-calling assistant, deployed-stack config). Real-data ingestion, CSV upload, multi-tenancy, and customer validation are next (basic auth + landing page added Dec 2026) — in that order of honesty.

## Project structure

```
retailiq/
├── frontend/          React + Vite + Recharts (Netlify)
│   └── src/           App.jsx, styles.css, fallback.json (offline demo snapshot)
├── backend/           Express API (Render)
│   ├── src/           index.js, analytics.js, agent.js, auth.js, db.js, sampleData.js
│   └── scripts/       seed.js (manual seed; auto-seed is default)
├── db/schema.sql      Neon Postgres schema
├── netlify.toml
└── render.yaml
```
