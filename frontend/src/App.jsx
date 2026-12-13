import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, Cell,
} from "recharts";
import fallback from "./fallback.json";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const money = (n) => `$${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const money2 = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const CAT_COLORS = ["#0b6e5d", "#ff6b4a", "#a8c256", "#f2b134", "#2a9d8f", "#e76f51"];
const GITHUB_URL = "https://github.com/Fenny2001/retailiq";
const DEMO = { email: "demo@retailiq.app", password: "demo1234" };

async function fetchJson(path, options, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, { ...options, signal: ctrl.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  } finally { clearTimeout(t); }
}

/* ---------- motion helpers ---------- */
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll(".reveal:not(.in)");
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }),
      { threshold: 0.12 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  });
}

function Counter({ to, prefix = "", suffix = "", decimals = 0, duration = 1400 }) {
  const ref = useRef(null);
  const [val, setVal] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - start) / duration);
        setVal(to * (1 - Math.pow(1 - p, 3)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, duration]);
  return <span ref={ref}>{prefix}{val.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</span>;
}

function Logo({ onClick }) {
  return (
    <button className="logo" onClick={onClick} aria-label="RetailIQ home">
      <span className="logo-mark" aria-hidden="true"><i /><i /><i /></span>
      Retail<span className="logo-iq">IQ</span>
    </button>
  );
}

function go(route) { window.location.hash = route; }

/* ---------- landing ---------- */
function BriefingMock() {
  const bars = [
    { name: "Cola 12oz", cover: "0.96 days left", pct: 8, cls: "crit" },
    { name: "Eggs 12ct", cover: "0.9 days left", pct: 12, cls: "crit" },
    { name: "Potato Chips", cover: "1.9 days left", pct: 22, cls: "warn" },
    { name: "Bottled Water", cover: "2.8 days left", pct: 34, cls: "warn" },
    { name: "Milk 1gal", cover: "6.4 days left", pct: 68, cls: "ok" },
  ];
  return (
    <div className="briefing" aria-label="Example RetailIQ morning briefing">
      <div className="briefing-head">
        <div>
          <strong>Good morning ☀️</strong>
          <small>Your store briefing · simulated demo store</small>
        </div>
        <span className="briefing-live"><i /> Live demo</span>
      </div>
      <div className="briefing-alert">
        <span className="alert-dot" />
        <div><strong>11 products may run out before the next delivery</strong>
        <small>Cola, eggs and chips are the most urgent.</small></div>
      </div>
      <div className="stock-bars">
        {bars.map((b, i) => (
          <div className="stock-row" key={b.name} style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
            <span className="stock-name">{b.name}</span>
            <span className="stock-track"><span className={`stock-fill ${b.cls}`} style={{ "--w": `${b.pct}%`, animationDelay: `${0.3 + i * 0.15}s` }} /></span>
            <span className="stock-cover">{b.cover}</span>
          </div>
        ))}
      </div>
      <div className="briefing-plan">
        <div>
          <small>Reorder plan · $500 budget</small>
          <strong>$499.80 · 4 items · ~$431 expected profit</strong>
        </div>
        <span className="plan-chip">Instant Noodles ×316</span>
        <span className="plan-chip">Chips ×304</span>
        <span className="plan-chip">Cola ×49</span>
      </div>
      <div className="float-chip fc1">📈 Forecast +7 / 14 / 30 days</div>
      <div className="float-chip fc2">⚠️ Stockout warning</div>
      <div className="float-chip fc3">💬 “Reorder with $500?”</div>
    </div>
  );
}

function Landing({ user }) {
  useReveal();
  const ev = fallback.forecast14.evaluation;
  return (
    <div className="landing">
      <nav className="nav">
        <Logo onClick={() => go("#/")} />
        <div className="nav-links">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#pricing">Pricing</a>
        </div>
        <div className="nav-actions">
          {user
            ? <button className="btn btn-primary" onClick={() => go("#/app")}>Open dashboard</button>
            : <>
                <button className="btn btn-ghost" onClick={() => go("#/login")}>Log in</button>
                <button className="btn btn-primary" onClick={() => go("#/signup")}>Start free</button>
              </>}
        </div>
      </nav>

      <header className="hero2">
        <div className="hero-copy reveal in">
          <span className="eyebrow">For independent convenience &amp; grocery stores</span>
          <h1>Know what to reorder <em>before</em> you run out.</h1>
          <p>
            Big chains have analysts watching every shelf. You have a store to run.
            RetailIQ turns your sales and stock data into demand forecasts, stockout
            warnings, and a reorder plan that fits your budget — every morning, in plain English.
          </p>
          <div className="hero-ctas">
            <button className="btn btn-primary btn-lg" onClick={() => go(user ? "#/app" : "#/signup")}>Start free — see the demo store</button>
            <button className="btn btn-soft btn-lg" onClick={() => go("#/login")}>Try the demo account</button>
          </div>
          <div className="hero-stats">
            <div><strong><Counter to={42} /></strong><span>products tracked in demo</span></div>
            <div><strong><Counter to={ev.model.wape_pct} decimals={1} suffix="%" /></strong><span>forecast WAPE (backtest)</span></div>
            <div><strong><Counter to={499.8} prefix="$" decimals={2} /></strong><span>reorder plan from a $500 budget</span></div>
          </div>
          <p className="demo-note">Demo runs on a clearly labelled simulated store — see the honesty note below.</p>
        </div>
        <div className="hero-visual reveal in"><BriefingMock /></div>
      </header>

      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">
          {[0, 1].map((n) => (
            <span key={n}>
              Fewer stockouts ✦ Less cash stuck on shelves ✦ Reorder within budget ✦
              7 / 14 / 30-day forecasts ✦ Dead-stock alerts ✦ Answers in plain English ✦&nbsp;
            </span>
          ))}
        </div>
      </div>

      <section className="section reveal">
        <h2>The two expensive problems on every small-store shelf</h2>
        <div className="problem-grid">
          <article className="problem-card tilt">
            <div className="problem-icon coral">🕳️</div>
            <h3>Empty shelf, lost sale</h3>
            <p>A product runs out on Friday, the supplier delivers Tuesday, and four days of sales walk to the store down the road. RetailIQ flags products whose days of cover fall below supplier lead time — while there's still time to act.</p>
          </article>
          <article className="problem-card tilt">
            <div className="problem-icon lime">🧊</div>
            <h3>Full shelf, frozen cash</h3>
            <p>Slow movers quietly tie up money that could be working. RetailIQ surfaces dead stock by value and days of cover, so you can discount, bundle, or simply stop reordering until it moves.</p>
          </article>
          <article className="problem-card tilt">
            <div className="problem-icon teal">🧾</div>
            <h3>Reports nobody has time for</h3>
            <p>Owners check spreadsheets at midnight or order on gut feeling. Ask RetailIQ “What should I reorder today with $500?” and get a prioritized list with quantities, costs, and a reason for every line.</p>
          </article>
        </div>
      </section>

      <section className="section" id="features">
        <h2 className="reveal">What RetailIQ does</h2>
        <div className="feature-grid">
          {[
            ["🔮", "Demand forecasting", `7, 14 and 30-day forecasts per product with prediction intervals. Backtested on held-out data: WAPE ${ev.model.wape_pct}% vs ${ev.seasonal_naive_baseline.wape_pct}% for a seasonal-naive baseline (simulated store).`],
            ["🛒", "Budget-aware reorder plans", "Tell it your budget. It ranks products by stockout urgency and profit per dollar, respects lead times and reorder points, and never spends past your number."],
            ["🚨", "Anomaly alerts", "Sales spikes and sudden drops are flagged against each product's own pattern — an investigation prompt, not an accusation."],
            ["💬", "AI assistant, grounded numbers", "A tool-calling assistant runs the analytics and forecasting tools, then explains the results. The LLM never invents a metric; every number traces to a tool."],
            ["📦", "Inventory intelligence", "Days of cover, safety stock, reorder points and EOQ per product — the same logic big chains use, explained in owner language."],
            ["📈", "Business intelligence", "Revenue, margin, top sellers, most profitable lines and category mix, without building a single spreadsheet."],
          ].map(([icon, title, body], i) => (
            <article className="feature-card reveal" key={title} style={{ transitionDelay: `${(i % 3) * 90}ms` }}>
              <div className="feature-icon">{icon}</div>
              <h3>{title}</h3><p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section how" id="how">
        <h2 className="reveal">How it works</h2>
        <div className="steps">
          {[
            ["1", "Bring your data", "Start with a simple CSV of sales and stock — no complex POS integration needed. The demo store is pre-loaded so you can explore first."],
            ["2", "RetailIQ forecasts", "It learns each product's rhythm — weekday patterns, trends, lead times — and predicts demand with honest accuracy scores."],
            ["3", "You reorder with confidence", "Each morning: what may run out, what's sitting still, and exactly what to order within your budget. You make the final call."],
          ].map(([n, title, body], i) => (
            <article className="step reveal" key={n} style={{ transitionDelay: `${i * 120}ms` }}>
              <span className="step-num">{n}</span><h3>{title}</h3><p>{body}</p>
            </article>
          ))}
        </div>
        <div className="chat-demo reveal">
          <div className="chat-q">“What should I reorder today with a budget of $500?”</div>
          <div className="chat-a">
            <strong>Suggestion — reorder plan within your $500 budget (total $499.80, expected profit $431.40):</strong>
            <ul>
              <li>Instant Noodles ×316 — 2.2 days of cover vs 5-day lead time</li>
              <li>Potato Chips ×304 — 1.9 days of cover vs 2-day lead time</li>
              <li>Cola 12oz ×49 — under 1 day of cover left</li>
              <li>Bottled Water ×1 — at its reorder point</li>
            </ul>
            <small>Real answer from the live demo store. Suggestions only — you decide.</small>
          </div>
        </div>
      </section>

      <section className="section" id="pricing">
        <h2 className="reveal">Pricing hypothesis</h2>
        <p className="section-sub reveal">To be validated with real store owners — not researched market prices, and nothing to pay today.</p>
        <div className="pricing-grid">
          <article className="price-card reveal">
            <h3>Starter</h3><div className="price">$19<span>/month</span></div>
            <ul><li>Sales dashboard</li><li>CSV uploads</li><li>Basic insights &amp; alerts</li></ul>
            <button className="btn btn-soft" onClick={() => go("#/signup")}>Start free</button>
          </article>
          <article className="price-card featured reveal">
            <span className="price-tag">Most useful</span>
            <h3>Pro</h3><div className="price">$49<span>/month</span></div>
            <ul><li>AI demand forecasting</li><li>Budget reorder recommendations</li><li>AI assistant</li><li>Stockout &amp; anomaly alerts</li></ul>
            <button className="btn btn-primary" onClick={() => go("#/signup")}>Start free</button>
          </article>
        </div>
      </section>

      <section className="section honesty reveal">
        <h2>Honest about the demo data</h2>
        <p>
          This live demo runs on a <strong>deterministic simulated store</strong> (42 SKUs, 180 days) because public
          datasets like M5, Corporación Favorita and UCI Online Retail don't include a small store's live stock,
          supplier lead times or purchase costs. Simulated inventory is never presented as real. The roadmap:
          benchmark forecasting on M5/UCI, then pilot with real stores and replace the simulation with their data.
        </p>
        <button className="btn btn-primary btn-lg" onClick={() => go(user ? "#/app" : "#/signup")}>Explore the demo store</button>
      </section>

      <footer className="landing-footer">
        <Logo onClick={() => go("#/")} />
        <p>RetailIQ — portfolio / startup-validation MVP by Mihir Sanjeevan Peddi. Simulated demo data; recommendations are suggestions, not purchasing advice.</p>
        <a href={GITHUB_URL} target="_blank" rel="noreferrer">GitHub ↗</a>
      </footer>
    </div>
  );
}

/* ---------- auth ---------- */
function AuthPage({ mode, onAuth }) {
  const isSignup = mode === "signup";
  const [form, setForm] = useState({ name: "", email: "", password: "", storeName: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (isSignup && !form.name.trim()) return setError("Please enter your name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return setError("Enter a valid email address.");
    if (form.password.length < 8) return setError("Password must be at least 8 characters.");
    setBusy(true);
    try {
      const data = await fetchJson(`/api/auth/${isSignup ? "signup" : "login"}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      onAuth(data.user, data.token);
    } catch (err) {
      setError(err.message === "Failed to fetch" || err.name === "AbortError"
        ? "Can't reach the RetailIQ API right now — it may be waking up. Try again, or use the demo account."
        : err.message);
    } finally { setBusy(false); }
  }

  async function demoLogin() {
    setError(""); setBusy(true);
    try {
      const data = await fetchJson("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(DEMO),
      });
      onAuth(data.user, data.token);
    } catch {
      // API unreachable: clearly-labelled offline demo session over the snapshot.
      onAuth({ name: "Demo Store Owner", email: DEMO.email, storeName: "Demo Corner Store" }, "offline-demo");
    } finally { setBusy(false); }
  }

  return (
    <div className="auth-page">
      <div className="auth-art" aria-hidden="true">
        <div className="auth-blob b1" /><div className="auth-blob b2" /><div className="auth-blob b3" />
        <div className="auth-art-card ac1">🥤 Cola — 0.96 days left</div>
        <div className="auth-art-card ac2">🛒 Reorder plan · $499.80 / $500</div>
        <div className="auth-art-card ac3">📈 14-day forecast ready</div>
      </div>
      <div className="auth-card">
        <Logo onClick={() => go("#/")} />
        <h1>{isSignup ? "Create your store account" : "Welcome back"}</h1>
        <p className="auth-sub">
          {isSignup
            ? "Free while RetailIQ is in validation. You'll land in the demo store to explore."
            : "Log in to your morning briefing, forecasts and reorder plans."}
        </p>
        {error && <div className="form-error" role="alert">{error}</div>}
        <form onSubmit={submit} noValidate>
          {isSignup && (
            <>
              <label>Your name<input value={form.name} onChange={set("name")} placeholder="Mihir Peddi" autoComplete="name" /></label>
              <label>Store name <span className="optional">(optional)</span>
                <input value={form.storeName} onChange={set("storeName")} placeholder="Harbor Corner Store" autoComplete="organization" /></label>
            </>
          )}
          <label>Email<input type="email" value={form.email} onChange={set("email")} placeholder="you@yourstore.com" autoComplete="email" /></label>
          <label>Password<input type="password" value={form.password} onChange={set("password")}
            placeholder={isSignup ? "At least 8 characters" : "Your password"}
            autoComplete={isSignup ? "new-password" : "current-password"} /></label>
          <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
            {busy ? "One moment…" : isSignup ? "Create account & explore" : "Log in"}
          </button>
        </form>
        <div className="auth-divider"><span>or</span></div>
        <button className="btn btn-soft btn-block" onClick={demoLogin} disabled={busy}>
          ▶ One-click demo account <small>({DEMO.email})</small>
        </button>
        <p className="auth-switch">
          {isSignup
            ? <>Already have an account? <button onClick={() => go("#/login")}>Log in</button></>
            : <>New to RetailIQ? <button onClick={() => go("#/signup")}>Create an account</button></>}
        </p>
        <button className="auth-back" onClick={() => go("#/")}>← Back to home</button>
      </div>
    </div>
  );
}

/* ---------- dashboard ---------- */
const SUGGESTIONS = [
  "What should I reorder today with a budget of $500?",
  "Which products are likely to run out soon?",
  "What is sitting on shelves without selling?",
  "Forecast demand for the next 14 days",
  "Which products are most profitable?",
  "Any unusual sales activity?",
];

function offlineAnswer(message) {
  const q = message.toLowerCase();
  const budgetMatch = q.match(/\$\s?([\d,]+)/);
  if (/reorder|order|budget|buy/.test(q)) {
    const budget = budgetMatch ? parseFloat(budgetMatch[1].replace(/,/g, "")) : 500;
    let remaining = budget; const lines = [];
    for (const i of fallback.recommendations500.items) {
      if (remaining <= 0) break;
      const qty = Math.min(i.order_qty, Math.floor(remaining / i.unit_cost));
      if (qty <= 0) continue;
      remaining -= qty * i.unit_cost;
      lines.push(`• ${i.name}: order ${qty} (${money2(qty * i.unit_cost)}) — ${i.reason}`);
    }
    return { answer: `Suggestion — reorder plan within your ${money(budget)} budget (offline demo snapshot):\n${lines.join("\n")}`,
      toolsUsed: [{ tool: "recommend_reorder", args: { budget }, summary: "Offline snapshot recommendation list, capped to budget." }] };
  }
  if (/stock ?out|run out/.test(q)) {
    const lines = fallback.analytics.stockout_risks.slice(0, 6).map(
      (p) => `• ${p.name}: ${p.stock_quantity} in stock, ~${p.days_of_cover} days of cover, ${p.lead_time_days}-day lead time (${p.status}).`);
    return { answer: `Most likely to run out:\n${lines.join("\n")}`,
      toolsUsed: [{ tool: "get_stockout_risks", args: {}, summary: `${fallback.analytics.stockout_risks.length} at-risk products in snapshot.` }] };
  }
  if (/slow|dead|sitting/.test(q)) {
    const lines = fallback.analytics.slow_movers.slice(0, 6).map(
      (p) => `• ${p.name}: ~${p.days_of_cover} days of cover, ${money2(p.stock_value_at_cost)} tied up.`);
    return { answer: `Slow movers / dead stock:\n${lines.join("\n")}`,
      toolsUsed: [{ tool: "get_slow_movers", args: {}, summary: "Snapshot slow movers." }] };
  }
  if (/forecast|predict|demand/.test(q)) {
    const f = fallback.forecast14;
    return { answer: `Next 14 days forecast: ~${Math.round(f.total_forecast_units).toLocaleString()} units, ~${money(f.total_forecast_revenue)} revenue. Backtest WAPE ${f.evaluation.model.wape_pct}% vs seasonal-naive ${f.evaluation.seasonal_naive_baseline.wape_pct}%.`,
      toolsUsed: [{ tool: "forecast_demand", args: { days: 14 }, summary: "Snapshot 14-day forecast." }] };
  }
  if (/anomal|unusual|spike/.test(q)) {
    const lines = fallback.anomalies.slice(0, 5).map(
      (a) => `• ${a.name} on ${a.date}: ${a.units} units vs ~${a.expected_units} expected (${a.type}).`);
    return { answer: `Unusual sales activity:\n${lines.join("\n")}`,
      toolsUsed: [{ tool: "detect_anomalies", args: {}, summary: `${fallback.anomalies.length} anomalies in snapshot.` }] };
  }
  const o = fallback.overview;
  return { answer: `Last 30 days: ${money(o.revenue_30d)} revenue, ${money(o.profit_30d)} profit (${o.margin_pct}% margin), ${o.stockout_risks} stockout risks, ${money(o.dead_stock_value)} in dead stock. (Offline demo snapshot — simulated data.)`,
    toolsUsed: [{ tool: "get_overview", args: {}, summary: "Snapshot KPIs." }] };
}

function Dashboard({ user, onLogout }) {
  useReveal();
  const [live, setLive] = useState(false);
  const [overview, setOverview] = useState(fallback.overview);
  const [analytics, setAnalytics] = useState(fallback.analytics);
  const [anomalies, setAnomalies] = useState(fallback.anomalies);
  const [forecastDays, setForecastDays] = useState(14);
  const [forecast, setForecast] = useState(fallback.forecast14);
  const [budget, setBudget] = useState(500);
  const [recs, setRecs] = useState(fallback.recommendations500);
  const [messages, setMessages] = useState([
    { role: "assistant", text: "Hi — I'm the RetailIQ assistant. Ask me what to reorder, what's about to run out, or what's not selling. Every number I give you comes from the analytics and forecasting tools, not from guessing." },
  ]);
  const [input, setInput] = useState("");
  const [asking, setAsking] = useState(false);
  const chatEnd = useRef(null);

  useEffect(() => {
    if (!API_BASE) return;
    (async () => {
      try {
        const [o, a, an] = await Promise.all([
          fetchJson("/api/overview"), fetchJson("/api/analytics"), fetchJson("/api/anomalies"),
        ]);
        setOverview(o); setAnalytics(a); setAnomalies(an.anomalies); setLive(true);
      } catch { setLive(false); }
    })();
  }, []);

  useEffect(() => {
    if (!live) { setForecast(fallback[`forecast${forecastDays}`]); return; }
    fetchJson(`/api/forecast?days=${forecastDays}`).then(setForecast).catch(() => {});
  }, [forecastDays, live]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (!live) {
        let remaining = budget; const items = [];
        for (const i of fallback.recommendations500.items) {
          if (remaining <= 0) break;
          const qty = Math.min(i.order_qty, Math.floor(remaining / i.unit_cost));
          if (qty <= 0) continue;
          remaining -= qty * i.unit_cost;
          items.push({ ...i, order_qty: qty, order_cost: Math.round(qty * i.unit_cost * 100) / 100 });
        }
        setRecs({ ...fallback.recommendations500, budget, items, items_count: items.length,
          total_cost: Math.round((budget - remaining) * 100) / 100, remaining_budget: Math.round(remaining * 100) / 100 });
        return;
      }
      fetchJson(`/api/recommendations?budget=${budget}`).then(setRecs).catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [budget, live]);

  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function ask(text) {
    const message = (text ?? input).trim();
    if (!message || asking) return;
    setInput(""); setAsking(true);
    setMessages((m) => [...m, { role: "user", text: message }]);
    try {
      let result;
      if (live) {
        result = await fetchJson("/api/agent/chat", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message }),
        });
      } else {
        result = { ...offlineAnswer(message), mode: "offline-snapshot" };
      }
      setMessages((m) => [...m, { role: "assistant", text: result.answer, tools: result.toolsUsed, mode: result.mode }]);
    } catch {
      const result = offlineAnswer(message);
      setMessages((m) => [...m, { role: "assistant", text: result.answer, tools: result.toolsUsed, mode: "offline-snapshot" }]);
    } finally { setAsking(false); }
  }

  const kpis = useMemo(() => [
    { label: "Revenue (30d)", value: money(overview.revenue_30d), icon: "💵" },
    { label: "Gross profit (30d)", value: money(overview.profit_30d), sub: `${overview.margin_pct}% margin`, icon: "🌱" },
    { label: "Stockout risks", value: overview.stockout_risks, sub: `${overview.critical_stockouts} critical`, alert: true, icon: "🚨" },
    { label: "Products tracked", value: overview.products_tracked, icon: "📦" },
    { label: "Dead stock value", value: money(overview.dead_stock_value), sub: `${overview.dead_stock_products} products`, icon: "🧊" },
    { label: "Inventory at cost", value: money(overview.inventory_value_at_cost), icon: "🏪" },
  ], [overview]);

  return (
    <div className="app-shell">
      <nav className="nav app-nav">
        <Logo onClick={() => go("#/")} />
        <div className="nav-actions">
          <span className="badge warn">Simulated demo data</span>
          <span className={`badge ${live ? "ok" : ""}`}>{live ? "Live API · Neon Postgres" : "Offline demo snapshot"}</span>
          <span className="user-chip" title={user.email}>
            <span className="avatar">{(user.name || user.email || "?").slice(0, 1).toUpperCase()}</span>
            {user.storeName || user.email}
          </span>
          <button className="btn btn-ghost" onClick={onLogout}>Log out</button>
        </div>
      </nav>

      <main className="page">
        <header className="dash-head reveal in">
          <div>
            <h1>Good morning{user.name ? `, ${user.name.split(" ")[0]}` : ""} ☀️</h1>
            <p>Here's {user.storeName ? <strong>{user.storeName}</strong> : "your store"} at a glance — what's selling, what's about to run out, and what to reorder.</p>
          </div>
        </header>

        <div className="notice">
          Demo notice: this store is a <strong>deterministic simulation</strong> (42 SKUs, 180 days) standing in for
          live stock, supplier lead times, and costs that public datasets don't provide. It is not real store data.
        </div>

        <section className="kpis">
          {kpis.map((k, i) => (
            <div key={k.label} className={`kpi reveal ${k.alert ? "alert" : ""}`} style={{ transitionDelay: `${i * 60}ms` }}>
              <div className="kpi-icon">{k.icon}</div>
              <div className="kpi-label">{k.label}</div>
              <div className="kpi-value">{k.value}</div>
              {k.sub && <div className="kpi-sub">{k.sub}</div>}
            </div>
          ))}
        </section>

        <section className="grid2">
          <div className="card reveal">
            <h2>Sales trend — last 60 days</h2>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={overview.trend_60d}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8e2d4" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={40} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
                <Tooltip formatter={(v, name) => [money2(v), name]} />
                <Legend />
                <Area type="monotone" dataKey="revenue" stroke="#0b6e5d" fill="#bfe3d0" name="Revenue" />
                <Area type="monotone" dataKey="profit" stroke="#ff6b4a" fill="#ffd9cf" name="Profit" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="card reveal">
            <h2>Revenue by category (30d)</h2>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={analytics.categories}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8e2d4" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} interval={0} angle={-18} textAnchor="end" height={55} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v / 1000}k`} />
                <Tooltip formatter={(v) => money2(v)} />
                <Bar dataKey="revenue_30d" name="Revenue 30d" radius={[8, 8, 0, 0]}>
                  {analytics.categories.map((c, i) => <Cell key={c.category} fill={CAT_COLORS[i % CAT_COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card reveal">
          <h2>⚠️ Likely to run out</h2>
          <div className="table-wrap"><table>
            <thead><tr><th>Product</th><th>Category</th><th>In stock</th><th>Days of cover</th><th>Lead time</th><th>Reorder point</th><th>Status</th></tr></thead>
            <tbody>
              {analytics.stockout_risks.slice(0, 10).map((p) => (
                <tr key={p.product_id}>
                  <td>{p.name}</td><td>{p.category}</td><td>{p.stock_quantity}</td>
                  <td>
                    <span className="cover-cell">
                      <span className="cover-track"><span className={`cover-fill ${p.status}`} style={{ width: `${Math.min(100, p.days_of_cover * 10)}%` }} /></span>
                      {p.days_of_cover}
                    </span>
                  </td>
                  <td>{p.lead_time_days}d</td><td>{Math.round(p.reorder_point)}</td>
                  <td><span className={`pill ${p.status}`}>{p.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>

        <section className="grid2">
          <div className="card reveal">
            <h2>Top sellers (30d)</h2>
            <ul className="rank">
              {analytics.top_sellers.map((p) => (
                <li key={p.product_id}><span>{p.name}</span><strong>{p.units_30d.toLocaleString()} units · {money(p.revenue_30d)}</strong></li>
              ))}
            </ul>
            <h2 className="mt">Most profitable (30d)</h2>
            <ul className="rank">
              {analytics.most_profitable.map((p) => (
                <li key={p.product_id}><span>{p.name}</span><strong>{money(p.profit_30d)} · {p.margin_pct}% margin</strong></li>
              ))}
            </ul>
          </div>
          <div className="card reveal">
            <h2>Slow movers / dead stock</h2>
            <ul className="rank">
              {analytics.slow_movers.map((p) => (
                <li key={p.product_id}>
                  <span>{p.name}<small>{p.stock_quantity} in stock · {p.days_of_cover} days of cover</small></span>
                  <strong>{money2(p.stock_value_at_cost)} tied up</strong>
                </li>
              ))}
            </ul>
            <p className="hint">Suggestion: discount, bundle, or pause reordering until cover drops below ~2 weeks.</p>
          </div>
        </section>

        <section className="card reveal">
          <div className="row-between">
            <h2>Demand forecast</h2>
            <div className="toggle">
              {[7, 14, 30].map((d) => (
                <button key={d} className={forecastDays === d ? "active" : ""} onClick={() => setForecastDays(d)}>{d} days</button>
              ))}
            </div>
          </div>
          <p className="hint">
            Next {forecast.horizon_days} days: ~{Math.round(forecast.total_forecast_units).toLocaleString()} units,
            ~{money(forecast.total_forecast_revenue)} revenue. Backtest (held-out last 28 days):
            model WAPE <strong>{forecast.evaluation.model.wape_pct}%</strong> vs seasonal-naive baseline{" "}
            <strong>{forecast.evaluation.seasonal_naive_baseline.wape_pct}%</strong>;
            interval coverage {forecast.evaluation.interval_coverage_pct}%. Simulated-data accuracy — not proof of real-store accuracy.
          </p>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={forecast.daily_totals}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8e2d4" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={30} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="upper" stroke="#d8cfba" fill="#f3ecd9" name="Upper (~80%)" />
              <Area type="monotone" dataKey="predicted_units" stroke="#0b6e5d" fill="#bfe3d0" name="Forecast units" />
              <Area type="monotone" dataKey="lower" stroke="#d8cfba" fill="#fffdf7" name="Lower (~80%)" />
            </AreaChart>
          </ResponsiveContainer>
          <div className="table-wrap"><table>
            <thead><tr><th>Product</th><th>In stock</th><th>Forecast ({forecast.horizon_days}d)</th><th>Range</th><th>Forecast revenue</th></tr></thead>
            <tbody>
              {forecast.products.slice(0, 8).map((p) => (
                <tr key={p.product_id}>
                  <td>{p.name}</td><td>{p.stock_quantity}</td>
                  <td>{Math.round(p.forecast_units).toLocaleString()} units</td>
                  <td>{Math.round(p.lower_units)}–{Math.round(p.upper_units)}</td>
                  <td>{money(p.forecast_revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>

        <section className="card reveal">
          <div className="row-between">
            <h2>Reorder recommendations</h2>
            <label className="budget">
              Budget $
              <input type="number" min="0" step="50" value={budget}
                onChange={(e) => setBudget(Math.max(0, Number(e.target.value) || 0))} />
            </label>
          </div>
          <div className="budget-bar" aria-hidden="true">
            <span style={{ width: `${budget ? Math.min(100, (recs.total_cost / budget) * 100) : 0}%` }} />
          </div>
          <p className="hint">
            {recs.items_count} items · total {money2(recs.total_cost)} of {money(recs.budget)} ·
            expected profit {money2(recs.total_expected_profit)}. Prioritized by stockout urgency, then profit per dollar.
            Suggestions only — you make the final call.
          </p>
          <div className="table-wrap"><table>
            <thead><tr><th>Product</th><th>Order qty</th><th>Cost</th><th>Expected profit</th><th>Why</th></tr></thead>
            <tbody>
              {recs.items.map((i) => (
                <tr key={i.product_id}>
                  <td>{i.name}{i.capped_by_budget ? " (capped by budget)" : ""}</td>
                  <td>{i.order_qty}</td><td>{money2(i.order_cost)}</td>
                  <td>{money2(i.expected_profit)}</td><td className="why">{i.reason}</td>
                </tr>
              ))}
              {!recs.items.length && <tr><td colSpan="5">Nothing to reorder within this budget.</td></tr>}
            </tbody>
          </table></div>
        </section>

        <section className="card reveal">
          <h2>Unusual sales activity</h2>
          <ul className="rank">
            {anomalies.slice(0, 8).map((a, idx) => (
              <li key={idx}>
                <span>{a.name} — {a.date}<small>{a.note}</small></span>
                <strong>{a.units} vs ~{a.expected_units} expected ({a.type})</strong>
              </li>
            ))}
            {!anomalies.length && <li>No anomalies above threshold.</li>}
          </ul>
        </section>

        <section className="card chat-card reveal">
          <h2>Ask RetailIQ</h2>
          <div className="suggestions">
            {SUGGESTIONS.map((s) => <button key={s} onClick={() => ask(s)} disabled={asking}>{s}</button>)}
          </div>
          <div className="chat">
            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.role}`}>
                <div className="msg-text">{m.text}</div>
                {m.tools?.length > 0 && (
                  <details className="steps">
                    <summary>Agent steps ({m.mode || "agent"})</summary>
                    <ul>{m.tools.map((t, j) => <li key={j}><code>{t.tool}</code> — {t.summary}</li>)}</ul>
                  </details>
                )}
              </div>
            ))}
            {asking && <div className="msg assistant"><div className="msg-text typing"><i /><i /><i /></div></div>}
            <div ref={chatEnd} />
          </div>
          <div className="chat-input">
            <input value={input} placeholder="e.g. What should I reorder today with a budget of $300?"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && ask()} />
            <button onClick={() => ask()} disabled={asking}>Ask</button>
          </div>
        </section>

        <footer>
          RetailIQ — portfolio / startup-validation MVP by Mihir Sanjeevan Peddi.
          Simulated demo data only; recommendations are suggestions, not purchasing advice.
        </footer>
      </main>
    </div>
  );
}

/* ---------- app root / routing ---------- */
export default function App() {
  const [route, setRoute] = useState(window.location.hash || "#/");
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("retailiq_user") || "null"); } catch { return null; }
  });

  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash || "#/";
      if (["#features", "#how", "#pricing"].includes(h)) return; // in-page anchors
      setRoute(h); window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Verify a stored session against the API (skip the offline demo token).
  useEffect(() => {
    const token = localStorage.getItem("retailiq_token");
    if (!token || token === "offline-demo" || !API_BASE) return;
    fetchJson("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } })
      .then((d) => setUser(d.user))
      .catch(() => { localStorage.removeItem("retailiq_token"); localStorage.removeItem("retailiq_user"); setUser(null); });
  }, []);

  function handleAuth(u, token) {
    localStorage.setItem("retailiq_token", token);
    localStorage.setItem("retailiq_user", JSON.stringify(u));
    setUser(u);
    go("#/app");
  }
  function handleLogout() {
    localStorage.removeItem("retailiq_token");
    localStorage.removeItem("retailiq_user");
    setUser(null);
    go("#/");
  }

  if (route.startsWith("#/login")) return <AuthPage mode="login" onAuth={handleAuth} />;
  if (route.startsWith("#/signup")) return <AuthPage mode="signup" onAuth={handleAuth} />;
  if (route.startsWith("#/app")) {
    if (!user) return <AuthPage mode="login" onAuth={handleAuth} />;
    return <Dashboard user={user} onLogout={handleLogout} />;
  }
  return <Landing user={user} />;
}
