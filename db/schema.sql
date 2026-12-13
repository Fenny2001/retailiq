-- RetailIQ — Neon Postgres schema.
-- Holds the SIMULATED operational dataset (synthetic small-store simulation).
-- The API also auto-creates and auto-seeds these tables on first boot when
-- DATABASE_URL is set (backend/src/db.js), so running this file manually is
-- optional. See README "Dataset & limitations" — never present this
-- simulated inventory as real observed inventory.

CREATE TABLE IF NOT EXISTS suppliers (
    supplier_id    INTEGER PRIMARY KEY,
    name           VARCHAR(120) NOT NULL,
    lead_time_days INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
    product_id    INTEGER PRIMARY KEY,
    sku           VARCHAR(20) UNIQUE NOT NULL,
    name          VARCHAR(120) NOT NULL,
    category      VARCHAR(60) NOT NULL,
    selling_price NUMERIC(10,2) NOT NULL,
    cost          NUMERIC(10,2) NOT NULL,
    supplier_id   INTEGER REFERENCES suppliers(supplier_id),
    lead_time_days INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory (
    product_id     INTEGER PRIMARY KEY REFERENCES products(product_id),
    stock_quantity INTEGER NOT NULL,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS daily_sales (
    id         SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(product_id),
    sale_date  DATE NOT NULL,
    units      INTEGER NOT NULL,
    revenue    NUMERIC(12,2) NOT NULL,
    profit     NUMERIC(12,2) NOT NULL,
    UNIQUE (product_id, sale_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_sales_date    ON daily_sales (sale_date);
CREATE INDEX IF NOT EXISTS idx_daily_sales_product ON daily_sales (product_id);

CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(120) NOT NULL,
    email         VARCHAR(200) UNIQUE NOT NULL,
    store_name    VARCHAR(160),
    password_hash TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
