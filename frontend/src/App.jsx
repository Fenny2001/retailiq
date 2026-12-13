import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, Cell,
} from "recharts";
import fallback from "./fallback.json";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const money = (n) => `$${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const money2 = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const CAT_COLORS = ["#0f766e", "#f59e0b", "#2563eb", "#dc2626", "#7c3aed", "#0891b2"];

async function fetchJson(path, options) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(`${API_BASE}${path}`, { ...options, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally { clearTimeout(t); }
}

const SUGGESTIONS = [
  "What should I reorder today with a budget of $500?",
  "Which products are likely to run out soon?",
  "What is sitting on shelves without selling?",
  "Forecast demand for the next 14 days",
  "Which products are most profitable?",
  "Any unusual sales activity?",
];

// Offline fallback agent over the bundled demo snapshot.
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

export default function App() {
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
        // Scale the snapshot list to the requested budget offline.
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
    { label: "Revenue (30d)", value: money(overview.revenue_30d) },
    { label: "Gross profit (30d)", value: money(overview.profit_30d), sub: `${overview.margin_pct}% margin` },
    { label: "Stockout risks", value: overview.stockout_risks, sub: `${overview.critical_stockouts} critical`, alert: true },
    { label: "Products tracked", value: overview.products_tracked },
    { label: "Dead stock value", value: money(overview.dead_stock_value), sub: `${overview.dead_stock_products} products` },
    { label: "Inventory at cost", value: money(overview.inventory_value_at_cost) },
  ], [overview]);

  return (
    <div className="page">
      <header className="hero">
        <div>
          <h1>RetailIQ</h1>
          <p className="tagline">AI-powered inventory &amp; business intelligence for small retailers</p>
          <p className="sub">
            Independent convenience and grocery stores decide every day what to order, how much,
            and when — without the analytics team big chains have. RetailIQ turns sales and stock
            data into demand forecasts, stockout warnings, and budget-aware reorder suggestions.
          </p>
        </div>
        <div className="badges">
          <span className="badge warn">Simulated demo data</span>
          <span className={`badge ${live ? "ok" : ""}`}>{live ? "Live API data" : "Offline demo snapshot"}</span>
        </div>
      </header>

      <div className="notice">
        Demo notice: this store is a <strong>deterministic simulation</strong> (42 SKUs, 180 days) standing in for
        live stock, supplier lead times, and costs that public datasets don't provide. It is not real store data.
      </div>

      <section className="kpis">
        {kpis.map((k) => (
          <div key={k.label} className={`kpi ${k.alert ? "alert" : ""}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value">{k.value}</div>
            {k.sub && <div className="kpi-sub">{k.sub}</div>}
          </div>
        ))}
      </section>

      <section className="grid2">
        <div className="card">
          <h2>Sales trend — last 60 days</h2>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={overview.trend_60d}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={40} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}`} />
              <Tooltip formatter={(v, name) => [money2(v), name]} />
              <Legend />
              <Area type="monotone" dataKey="revenue" stroke="#0f766e" fill="#99f6e4" name="Revenue" />
              <Area type="monotone" dataKey="profit" stroke="#f59e0b" fill="#fde68a" name="Profit" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <h2>Revenue by category (30d)</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={analytics.categories}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="category" tick={{ fontSize: 11 }} interval={0} angle={-18} textAnchor="end" height={55} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v / 1000}k`} />
              <Tooltip formatter={(v) => money2(v)} />
              <Bar dataKey="revenue_30d" name="Revenue 30d">
                {analytics.categories.map((c, i) => <Cell key={c.category} fill={CAT_COLORS[i % CAT_COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="card">
        <h2>⚠️ Likely to run out</h2>
        <div className="table-wrap"><table>
          <thead><tr><th>Product</th><th>Category</th><th>In stock</th><th>Days of cover</th><th>Lead time</th><th>Reorder point</th><th>Status</th></tr></thead>
          <tbody>
            {analytics.stockout_risks.slice(0, 10).map((p) => (
              <tr key={p.product_id}>
                <td>{p.name}</td><td>{p.category}</td><td>{p.stock_quantity}</td>
                <td>{p.days_of_cover}</td><td>{p.lead_time_days}d</td><td>{Math.round(p.reorder_point)}</td>
                <td><span className={`pill ${p.status}`}>{p.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>

      <section className="grid2">
        <div className="card">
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
        <div className="card">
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

      <section className="card">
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
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={30} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Area type="monotone" dataKey="upper" stroke="#cbd5e1" fill="#e2e8f0" name="Upper (~80%)" />
            <Area type="monotone" dataKey="predicted_units" stroke="#0f766e" fill="#99f6e4" name="Forecast units" />
            <Area type="monotone" dataKey="lower" stroke="#cbd5e1" fill="#ffffff" name="Lower (~80%)" />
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

      <section className="card">
        <div className="row-between">
          <h2>Reorder recommendations</h2>
          <label className="budget">
            Budget $
            <input type="number" min="0" step="50" value={budget}
              onChange={(e) => setBudget(Math.max(0, Number(e.target.value) || 0))} />
          </label>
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

      <section className="card">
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

      <section className="card chat-card">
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
          {asking && <div className="msg assistant"><div className="msg-text">Checking the numbers…</div></div>}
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
    </div>
  );
}
