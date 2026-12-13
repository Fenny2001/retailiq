// RetailIQ analytics, forecasting, inventory optimization, anomaly detection.
// All functions are pure over a dataset { products, sales, suppliers, endDate }
// so they work identically on Neon rows or the in-memory simulated dataset.

const round2 = (n) => Math.round(n * 100) / 100;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const std = (a) => {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
};

export function seriesByProduct(data) {
  const map = new Map(data.products.map((p) => [p.product_id, []]));
  const sorted = [...data.sales].sort((a, b) => a.sale_date.localeCompare(b.sale_date));
  for (const s of sorted) map.get(s.product_id)?.push(s);
  return map;
}

function lastNDays(rows, n) {
  return rows.slice(-n);
}

export function productStats(data) {
  const series = seriesByProduct(data);
  return data.products.map((p) => {
    const rows = series.get(p.product_id) || [];
    const units = rows.map((r) => r.units);
    const last28 = lastNDays(rows, 28);
    const last7 = lastNDays(rows, 7);
    const avgDaily28 = mean(last28.map((r) => r.units));
    const avgDaily7 = mean(last7.map((r) => r.units));
    const sd28 = std(last28.map((r) => r.units));
    const velocity = avgDaily28; // units/day, recent
    const daysOfCover = velocity > 0 ? p.stock_quantity / velocity : 999;
    const safetyStock = 1.65 * sd28 * Math.sqrt(p.lead_time_days);
    const reorderPoint = avgDaily28 * p.lead_time_days + safetyStock;
    const margin = p.selling_price > 0 ? (p.selling_price - p.cost) / p.selling_price : 0;
    const revenue30 = lastNDays(rows, 30).reduce((s, r) => s + r.revenue, 0);
    const profit30 = lastNDays(rows, 30).reduce((s, r) => s + r.profit, 0);
    const units30 = lastNDays(rows, 30).reduce((s, r) => s + r.units, 0);
    let status = "healthy";
    if (daysOfCover <= p.lead_time_days) status = "critical";
    else if (daysOfCover <= p.lead_time_days + 3 || p.stock_quantity <= reorderPoint) status = "at-risk";
    else if (daysOfCover >= 30) status = "dead-stock";
    else if (daysOfCover >= 18) status = "slow";
    // EOQ with assumed $25 ordering cost and 25%/yr holding cost (documented assumption).
    const annualDemand = avgDaily28 * 365;
    const eoq = p.cost > 0 ? Math.sqrt((2 * annualDemand * 25) / (0.25 * p.cost)) : 0;
    return {
      ...p,
      avg_daily_demand: round2(avgDaily28),
      avg_daily_7d: round2(avgDaily7),
      demand_stddev: round2(sd28),
      days_of_cover: round2(Math.min(daysOfCover, 999)),
      safety_stock: round2(safetyStock),
      reorder_point: round2(reorderPoint),
      margin_pct: round2(margin * 100),
      unit_profit: round2(p.selling_price - p.cost),
      revenue_30d: round2(revenue30),
      profit_30d: round2(profit30),
      units_30d: units30,
      stock_value_at_cost: round2(p.stock_quantity * p.cost),
      eoq: Math.round(eoq),
      status,
      _units: units,
      _dates: rows.map((r) => r.sale_date),
    };
  });
}

const strip = ({ _units, _dates, base_demand, trend, ...rest }) => rest;

export function overview(data) {
  const stats = productStats(data);
  const dates = [...new Set(data.sales.map((s) => s.sale_date))].sort();
  const last30 = new Set(dates.slice(-30));
  const rows30 = data.sales.filter((s) => last30.has(s.sale_date));
  const revenue = rows30.reduce((s, r) => s + r.revenue, 0);
  const profit = rows30.reduce((s, r) => s + r.profit, 0);
  const trend = dates.slice(-60).map((d) => {
    const day = data.sales.filter((s) => s.sale_date === d);
    return {
      date: d,
      revenue: round2(day.reduce((s, r) => s + r.revenue, 0)),
      profit: round2(day.reduce((s, r) => s + r.profit, 0)),
      units: day.reduce((s, r) => s + r.units, 0),
    };
  });
  return {
    as_of: data.endDate,
    period_days: 30,
    revenue_30d: round2(revenue),
    profit_30d: round2(profit),
    margin_pct: revenue ? round2((profit / revenue) * 100) : 0,
    units_30d: rows30.reduce((s, r) => s + r.units, 0),
    products_tracked: stats.length,
    stockout_risks: stats.filter((s) => s.status === "critical" || s.status === "at-risk").length,
    critical_stockouts: stats.filter((s) => s.status === "critical").length,
    dead_stock_products: stats.filter((s) => s.status === "dead-stock").length,
    dead_stock_value: round2(
      stats.filter((s) => s.status === "dead-stock").reduce((s, x) => s + x.stock_value_at_cost, 0)
    ),
    inventory_value_at_cost: round2(stats.reduce((s, x) => s + x.stock_value_at_cost, 0)),
    trend_60d: trend,
  };
}

export function analytics(data) {
  const stats = productStats(data).map(strip);
  const byCategory = {};
  for (const s of stats) {
    byCategory[s.category] ??= { category: s.category, revenue_30d: 0, profit_30d: 0, units_30d: 0, products: 0 };
    const c = byCategory[s.category];
    c.revenue_30d += s.revenue_30d; c.profit_30d += s.profit_30d; c.units_30d += s.units_30d; c.products++;
  }
  const categories = Object.values(byCategory).map((c) => ({
    ...c, revenue_30d: round2(c.revenue_30d), profit_30d: round2(c.profit_30d),
  })).sort((a, b) => b.revenue_30d - a.revenue_30d);
  const by = (key, dir = -1) => [...stats].sort((a, b) => dir * (a[key] - b[key]));
  return {
    categories,
    top_sellers: by("units_30d").slice(0, 8),
    most_profitable: by("profit_30d").slice(0, 8),
    highest_margin: by("margin_pct").slice(0, 8),
    slow_movers: by("days_of_cover").filter((s) => s.days_of_cover >= 18).slice(0, 10),
    stockout_risks: [...stats]
      .filter((s) => s.status === "critical" || s.status === "at-risk")
      .sort((a, b) => a.days_of_cover - b.days_of_cover),
  };
}

// ---- Forecasting -----------------------------------------------------------
// Model: blend of (a) seasonal-naive weekday profile from the last 4 weeks,
// (b) recent 28-day mean level, and (c) damped linear trend over 56 days.
// Baseline: pure seasonal naive (same weekday last week, rolled forward).

function weekdayOf(iso) { return new Date(iso + "T00:00:00Z").getUTCDay(); }
function addDays(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function forecastSeries(units, dates, horizon) {
  const n = units.length;
  const last28 = units.slice(-28);
  const level = mean(last28);
  const sd = std(last28);
  // Weekday profile from last 8 weeks.
  const wd = Array.from({ length: 7 }, () => []);
  for (let i = Math.max(0, n - 56); i < n; i++) wd[weekdayOf(dates[i])].push(units[i]);
  const wdMean = wd.map((a) => (a.length ? mean(a) : level));
  const overall = mean(wdMean) || level || 1;
  // Damped trend: OLS slope on last 56 days, damped by 0.5, capped.
  const t = units.slice(-56);
  const mt = mean(t.map((_, i) => i)), my = mean(t);
  let num = 0, den = 0;
  t.forEach((y, i) => { num += (i - mt) * (y - my); den += (i - mt) ** 2; });
  let slope = den ? num / den : 0;
  slope = Math.max(-0.02 * level, Math.min(0.02 * level, slope)) * 0.5;
  const out = [];
  for (let h = 1; h <= horizon; h++) {
    const date = addDays(dates[n - 1], h);
    const seasonal = level * (wdMean[weekdayOf(date)] / overall);
    const naive = units[n - 7 + ((h - 1) % 7)] ?? level;
    const pred = Math.max(0, 0.55 * seasonal + 0.3 * naive + 0.15 * level + slope * h);
    const half = 1.28 * sd * Math.sqrt(1 + h / 14); // ~80% interval, widening
    out.push({
      date, predicted_units: round2(pred),
      lower: round2(Math.max(0, pred - half)), upper: round2(pred + half),
    });
  }
  return out;
}

export function seasonalNaive(units, horizon) {
  const n = units.length;
  return Array.from({ length: horizon }, (_, h) => Math.max(0, units[n - 7 + (h % 7)] ?? mean(units.slice(-7))));
}

export function forecast(data, days = 14) {
  const stats = productStats(data);
  const products = stats.map((s) => {
    const f = forecastSeries(s._units, s._dates, days);
    const total = f.reduce((sum, x) => sum + x.predicted_units, 0);
    return {
      product_id: s.product_id, sku: s.sku, name: s.name, category: s.category,
      stock_quantity: s.stock_quantity, days_of_cover: s.days_of_cover, status: s.status,
      forecast_units: round2(total),
      forecast_revenue: round2(total * s.selling_price),
      lower_units: round2(f.reduce((sum, x) => sum + x.lower, 0)),
      upper_units: round2(f.reduce((sum, x) => sum + x.upper, 0)),
      daily: f,
    };
  }).sort((a, b) => b.forecast_units - a.forecast_units);
  const dailyTotals = Array.from({ length: days }, (_, h) => ({
    date: products[0]?.daily[h]?.date,
    predicted_units: round2(products.reduce((s, p) => s + p.daily[h].predicted_units, 0)),
    lower: round2(products.reduce((s, p) => s + p.daily[h].lower, 0)),
    upper: round2(products.reduce((s, p) => s + p.daily[h].upper, 0)),
  }));
  return {
    horizon_days: days,
    method: "Blend of weekday seasonal profile (8 wks), seasonal-naive, 28-day level, damped trend; ~80% interval from recent demand stddev.",
    total_forecast_units: round2(products.reduce((s, p) => s + p.forecast_units, 0)),
    total_forecast_revenue: round2(products.reduce((s, p) => s + p.forecast_revenue, 0)),
    daily_totals: dailyTotals,
    products,
    evaluation: evaluate(data),
  };
}

// Rolling-origin backtest: hold out last 28 days, forecast them from prior
// data only, compare model vs seasonal-naive baseline (WAPE + MAE, units).
export function evaluate(data, holdout = 28) {
  const stats = productStats(data);
  let absModel = 0, absBase = 0, actualSum = 0, count = 0, covered = 0;
  for (const s of stats) {
    const units = s._units, dates = s._dates;
    const trainU = units.slice(0, -holdout), trainD = dates.slice(0, -holdout);
    const actual = units.slice(-holdout);
    const model = forecastSeries(trainU, trainD, holdout);
    const base = seasonalNaive(trainU, holdout);
    actual.forEach((a, i) => {
      absModel += Math.abs(a - model[i].predicted_units);
      absBase += Math.abs(a - base[i]);
      actualSum += a; count++;
      if (a >= model[i].lower && a <= model[i].upper) covered++;
    });
  }
  const wape = (abs) => (actualSum ? round2((abs / actualSum) * 100) : 0);
  return {
    holdout_days: holdout,
    products: stats.length,
    observations: count,
    model: { wape_pct: wape(absModel), mae_units: round2(absModel / count) },
    seasonal_naive_baseline: { wape_pct: wape(absBase), mae_units: round2(absBase / count) },
    interval_coverage_pct: round2((covered / count) * 100),
    note: "Backtest on the simulated dataset: train on all but the last 28 days, forecast the held-out 28 days. Simulated-data accuracy does not prove real-store accuracy.",
  };
}

// ---- Inventory recommendations ---------------------------------------------
export function recommendations(data, budget = 500) {
  const stats = productStats(data);
  const candidates = [];
  for (const s of stats) {
    const horizon = s.lead_time_days + 7; // cover lead time + one week
    const f = forecastSeries(s._units, s._dates, horizon);
    const demandHorizon = f.reduce((sum, x) => sum + x.predicted_units, 0);
    const target = demandHorizon + s.safety_stock;
    const need = Math.ceil(target - s.stock_quantity);
    if (need <= 0) continue;
    const urgency = s.status === "critical" ? 3 : s.status === "at-risk" ? 2 : 1;
    // Priority: urgency first, then expected profit per dollar of cost.
    const profitPerDollar = s.cost > 0 ? s.unit_profit / s.cost : 0;
    const score = urgency * 10 + profitPerDollar * 5 + Math.min(s.avg_daily_demand, 30) / 10;
    candidates.push({
      product_id: s.product_id, sku: s.sku, name: s.name, category: s.category,
      supplier_id: s.supplier_id, lead_time_days: s.lead_time_days,
      stock_quantity: s.stock_quantity, days_of_cover: s.days_of_cover, status: s.status,
      reorder_point: s.reorder_point, safety_stock: s.safety_stock,
      forecast_demand_lead_plus_7d: round2(demandHorizon),
      recommended_qty: need, unit_cost: s.cost, selling_price: s.selling_price,
      unit_profit: s.unit_profit, margin_pct: s.margin_pct,
      _score: score,
      reason:
        s.status === "critical"
          ? `Only ${s.days_of_cover} days of cover left vs ${s.lead_time_days}-day supplier lead time — likely to stock out before a delivery arrives.`
          : s.status === "at-risk"
            ? `${s.days_of_cover} days of cover; stock is at/below the reorder point of ${s.reorder_point} units.`
            : `Forecast demand over lead time + 7 days (${round2(demandHorizon)} units) exceeds current stock plus safety stock.`,
    });
  }
  candidates.sort((a, b) => b._score - a._score);
  let remaining = budget;
  const items = [];
  for (const c of candidates) {
    if (remaining <= 0) break;
    let qty = c.recommended_qty;
    if (qty * c.unit_cost > remaining) qty = Math.floor(remaining / c.unit_cost);
    if (qty <= 0) continue;
    const cost = round2(qty * c.unit_cost);
    remaining = round2(remaining - cost);
    const { _score, ...rest } = c;
    items.push({
      ...rest, order_qty: qty, order_cost: cost,
      expected_profit: round2(Math.min(qty, Math.ceil(c.forecast_demand_lead_plus_7d)) * c.unit_profit),
      capped_by_budget: qty < c.recommended_qty,
    });
  }
  return {
    budget, total_cost: round2(budget - remaining), remaining_budget: remaining,
    items_count: items.length,
    total_expected_profit: round2(items.reduce((s, i) => s + i.expected_profit, 0)),
    method: "Target stock = forecast demand over (supplier lead time + 7 days) + safety stock (1.65 × demand stddev × √lead time). Prioritized by stockout urgency, then profit per dollar; quantities capped to respect the budget.",
    items,
  };
}

// ---- Anomalies ---------------------------------------------------------------
export function anomalies(data) {
  const stats = productStats(data);
  const out = [];
  for (const s of stats) {
    const units = s._units, dates = s._dates;
    for (let i = 28; i < units.length; i++) {
      const window = units.slice(i - 28, i);
      const m = mean(window), sd = std(window) || 1;
      const z = (units[i] - m) / sd;
      if (Math.abs(z) >= 3) {
        out.push({
          product_id: s.product_id, sku: s.sku, name: s.name, category: s.category,
          date: dates[i], units: units[i], expected_units: round2(m),
          z_score: round2(z), type: z > 0 ? "sales-spike" : "sales-drop",
          note: z > 0
            ? "Unusually high sales vs prior 28 days — check for a promotion, bulk buyer, or recording error."
            : "Unusually low sales vs prior 28 days — check stock availability, pricing, or recording errors.",
        });
      }
    }
  }
  return out.sort((a, b) => Math.abs(b.z_score) - Math.abs(a.z_score)).slice(0, 25);
}

export { strip as publicProduct };
