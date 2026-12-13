import "dotenv/config";
import express from "express";
import cors from "cors";
import { getData, usingDatabase, ensureDatabaseSeeded } from "./db.js";
import {
  overview, analytics, forecast, recommendations, anomalies,
  productStats, publicProduct, evaluate,
} from "./analytics.js";
import { runAgent } from "./agent.js";
import { signup, login, me, ensureDemoUser } from "./auth.js";

const app = express();
const PORT = process.env.PORT || 4000;
app.use(cors());
app.use(express.json());

const NOTE = "Simulated demo dataset — synthetic small-store simulation, not real store data.";

app.get("/", (req, res) => {
  res.json({
    name: "RetailIQ API — AI-Powered Inventory & Business Intelligence for Small Retailers",
    status: "ok",
    dataNote: NOTE,
    endpoints: [
      "/api/health", "/api/overview", "/api/products", "/api/analytics",
      "/api/forecast?days=7|14|30", "/api/recommendations?budget=500",
      "/api/anomalies", "/api/evaluation", "POST /api/agent/chat",
      "POST /api/auth/signup", "POST /api/auth/login", "GET /api/auth/me",
    ],
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "retailiq-api",
    database: usingDatabase() ? "configured (Neon Postgres)" : "not configured — serving simulated in-memory data",
    agent: process.env.GEMINI_API_KEY
      ? `Gemini tool-grounded assistant enabled (${process.env.GEMINI_MODEL || "gemini-flash-lite-latest"})`
      : process.env.LLM_API_KEY
        ? `LLM tool-calling enabled (${process.env.LLM_MODEL || "gpt-4o-mini"})`
        : "deterministic agent fallback (set GEMINI_API_KEY to enable Gemini assistant)",
    timestamp: new Date().toISOString(),
  });
});

async function withData(res, fn) {
  try {
    const { data, source } = await getData();
    res.json({ ...fn(data), dataSource: source, isSimulatedData: true, dataNote: NOTE });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal error" });
  }
}

app.get("/api/overview", (req, res) => withData(res, (d) => overview(d)));
app.get("/api/products", (req, res) =>
  withData(res, (d) => ({ products: productStats(d).map(publicProduct) })));
app.get("/api/analytics", (req, res) => withData(res, (d) => analytics(d)));
app.get("/api/forecast", (req, res) => {
  const days = [7, 14, 30].includes(parseInt(req.query.days, 10)) ? parseInt(req.query.days, 10) : 14;
  withData(res, (d) => forecast(d, days));
});
app.get("/api/recommendations", (req, res) => {
  const budget = Math.min(Math.max(parseFloat(req.query.budget) || 500, 0), 100000);
  withData(res, (d) => recommendations(d, budget));
});
app.get("/api/anomalies", (req, res) => withData(res, (d) => ({ anomalies: anomalies(d) })));
app.get("/api/evaluation", (req, res) => withData(res, (d) => ({ evaluation: evaluate(d) })));

app.post("/api/auth/signup", async (req, res) => {
  try {
    const r = await signup(req.body || {});
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.status(r.status).json({ user: r.user, token: r.token });
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "An account with this email already exists. Try logging in." });
    console.error("Signup failed:", err.message);
    res.status(500).json({ error: "Could not create your account. Please try again." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const r = await login(req.body || {});
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json({ user: r.user, token: r.token });
  } catch (err) {
    console.error("Login failed:", err.message);
    res.status(500).json({ error: "Could not log you in. Please try again." });
  }
});

app.get("/api/auth/me", async (req, res) => {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const r = await me(token);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ user: r.user });
});

app.post("/api/agent/chat", async (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message) return res.status(400).json({ error: "Field 'message' is required and must be a non-empty string." });
  if (message.length > 1000) return res.status(400).json({ error: "Message is too long (max 1000 characters)." });
  try {
    const { data, source } = await getData();
    const result = await runAgent(message, data, source);
    res.json({ ...result, isSimulatedData: true, dataNote: NOTE });
  } catch (err) {
    console.error("Agent chat failed:", err.message);
    res.status(500).json({ error: "The RetailIQ assistant could not answer that. Please try again." });
  }
});

app.use((req, res) => res.status(404).json({ error: "Not found", path: req.path }));

ensureDatabaseSeeded()
  .then((r) => console.log("Database seed check:", JSON.stringify(r)))
  .then(() => ensureDemoUser())
  .then((r) => console.log("Demo user check:", JSON.stringify(r)))
  .catch((err) => {
    let target = "unparseable DATABASE_URL";
    try {
      const u = new URL(process.env.DATABASE_URL);
      target = `host=${u.hostname} user=${decodeURIComponent(u.username)} db=${u.pathname.slice(1)} passwordLength=${decodeURIComponent(u.password).length}`;
    } catch { /* keep default */ }
    console.error(`Database seed check failed (serving simulated fallback): ${err.message} [${target}]`);
  })
  .finally(() => {
    app.listen(PORT, () => {
      console.log(`RetailIQ API listening on port ${PORT}`);
      console.log(usingDatabase()
        ? "DATABASE_URL set — reading from Neon Postgres (with simulated fallback)."
        : "DATABASE_URL not set — serving simulated in-memory data.");
    });
  });
