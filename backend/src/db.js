import pg from "pg";
import { sampleData } from "./sampleData.js";

const { Pool } = pg;
let pool = null;
if (process.env.DATABASE_URL) {
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  pool.on("error", (err) => console.error("Unexpected Postgres pool error:", err.message));
}
export const usingDatabase = () => Boolean(pool);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS suppliers (
  supplier_id INTEGER PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  lead_time_days INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  product_id INTEGER PRIMARY KEY,
  sku VARCHAR(20) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  category VARCHAR(60) NOT NULL,
  selling_price NUMERIC(10,2) NOT NULL,
  cost NUMERIC(10,2) NOT NULL,
  supplier_id INTEGER REFERENCES suppliers(supplier_id),
  lead_time_days INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS inventory (
  product_id INTEGER PRIMARY KEY REFERENCES products(product_id),
  stock_quantity INTEGER NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS daily_sales (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(product_id),
  sale_date DATE NOT NULL,
  units INTEGER NOT NULL,
  revenue NUMERIC(12,2) NOT NULL,
  profit NUMERIC(12,2) NOT NULL,
  UNIQUE (product_id, sale_date)
);
CREATE INDEX IF NOT EXISTS idx_daily_sales_date ON daily_sales (sale_date);
CREATE INDEX IF NOT EXISTS idx_daily_sales_product ON daily_sales (product_id);
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(200) UNIQUE NOT NULL,
  store_name VARCHAR(160),
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

// ---- Users (auth) -------------------------------------------------------
// Neon when DATABASE_URL is set; in-memory map otherwise (demo/sample mode,
// resets on restart). Passwords are only ever stored as scrypt hashes.
const memoryUsers = new Map();
let memoryUserSeq = 1;

export async function findUserByEmail(email) {
  if (!pool) return memoryUsers.get(email) || null;
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, name VARCHAR(120) NOT NULL,
      email VARCHAR(200) UNIQUE NOT NULL, store_name VARCHAR(160),
      password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const { rows } = await pool.query(
      "SELECT id, name, email, store_name, password_hash FROM users WHERE email = $1", [email]);
    return rows[0] || null;
  } catch (err) {
    console.error("findUserByEmail failed, using in-memory users:", err.message);
    return memoryUsers.get(email) || null;
  }
}

export async function findUserById(id) {
  if (!pool) return [...memoryUsers.values()].find((u) => u.id === id) || null;
  try {
    const { rows } = await pool.query(
      "SELECT id, name, email, store_name, password_hash FROM users WHERE id = $1", [id]);
    return rows[0] || null;
  } catch (err) {
    console.error("findUserById failed, using in-memory users:", err.message);
    return [...memoryUsers.values()].find((u) => u.id === id) || null;
  }
}

export async function createUser({ name, email, store_name, password_hash }) {
  if (!pool) {
    const user = { id: memoryUserSeq++, name, email, store_name, password_hash };
    memoryUsers.set(email, user);
    return user;
  }
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, name VARCHAR(120) NOT NULL,
      email VARCHAR(200) UNIQUE NOT NULL, store_name VARCHAR(160),
      password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, store_name, password_hash)
       VALUES ($1,$2,$3,$4) RETURNING id, name, email, store_name, password_hash`,
      [name, email, store_name, password_hash]);
    return rows[0];
  } catch (err) {
    if (err.code === "23505") throw err; // unique violation -> caller maps to 409 path
    console.error("createUser failed, using in-memory users:", err.message);
    const user = { id: memoryUserSeq++, name, email, store_name, password_hash };
    memoryUsers.set(email, user);
    return user;
  }
}

/** Idempotent first-boot seed of the SIMULATED dataset. Existing data untouched. */
export async function ensureDatabaseSeeded() {
  if (!pool) return { seeded: false, reason: "no DATABASE_URL" };
  const client = await pool.connect();
  try {
    await client.query(SCHEMA);
    const { rows } = await client.query("SELECT COUNT(*)::int AS n FROM products");
    if (rows[0].n > 0) return { seeded: false, reason: `already has ${rows[0].n} products` };
    await client.query("BEGIN");
    for (const s of sampleData.suppliers) {
      await client.query(
        "INSERT INTO suppliers (supplier_id, name, lead_time_days) VALUES ($1,$2,$3)",
        [s.supplier_id, s.name, s.lead_time_days]
      );
    }
    for (const p of sampleData.products) {
      await client.query(
        `INSERT INTO products (product_id, sku, name, category, selling_price, cost, supplier_id, lead_time_days)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [p.product_id, p.sku, p.name, p.category, p.selling_price, p.cost, p.supplier_id, p.lead_time_days]
      );
      await client.query(
        "INSERT INTO inventory (product_id, stock_quantity) VALUES ($1,$2)",
        [p.product_id, p.stock_quantity]
      );
    }
    // Bulk-insert daily sales in chunks.
    const chunk = 500;
    for (let i = 0; i < sampleData.sales.length; i += chunk) {
      const part = sampleData.sales.slice(i, i + chunk);
      const values = [];
      const params = [];
      part.forEach((s, j) => {
        const b = j * 5;
        values.push(`($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5})`);
        params.push(s.product_id, s.sale_date, s.units, s.revenue, s.profit);
      });
      await client.query(
        `INSERT INTO daily_sales (product_id, sale_date, units, revenue, profit) VALUES ${values.join(",")}`,
        params
      );
    }
    await client.query("COMMIT");
    return { seeded: true, products: sampleData.products.length, sales_rows: sampleData.sales.length };
  } catch (err) {
    try { await client.query("ROLLBACK"); } catch { /* no transaction */ }
    throw err;
  } finally {
    client.release();
  }
}

/** Dataset from Neon when configured, else in-memory simulated data. */
export async function getData() {
  if (!pool) return { data: sampleData, source: "simulated-in-memory" };
  try {
    const [sup, prod, sales] = await Promise.all([
      pool.query("SELECT supplier_id, name, lead_time_days FROM suppliers ORDER BY supplier_id"),
      pool.query(`SELECT p.product_id, p.sku, p.name, p.category,
                         p.selling_price::float AS selling_price, p.cost::float AS cost,
                         p.supplier_id, p.lead_time_days,
                         COALESCE(i.stock_quantity, 0) AS stock_quantity
                    FROM products p LEFT JOIN inventory i USING (product_id)
                   ORDER BY p.product_id`),
      pool.query(`SELECT product_id, to_char(sale_date,'YYYY-MM-DD') AS sale_date,
                         units, revenue::float AS revenue, profit::float AS profit
                    FROM daily_sales ORDER BY sale_date ASC`),
    ]);
    if (!prod.rows.length || !sales.rows.length) {
      return { data: sampleData, source: "simulated-in-memory-empty-db" };
    }
    const endDate = sales.rows[sales.rows.length - 1].sale_date;
    return {
      data: { suppliers: sup.rows, products: prod.rows, sales: sales.rows, endDate },
      source: "neon-postgres",
    };
  } catch (err) {
    console.error("Database query failed, serving simulated data:", err.message);
    return { data: sampleData, source: "simulated-in-memory-db-error" };
  }
}

export async function closePool() { if (pool) await pool.end(); }
