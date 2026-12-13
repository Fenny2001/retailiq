// RetailIQ AI assistant: tool-calling agent over the analytics engine.
// Tools always execute first and every number comes from tool execution.
// When GEMINI_API_KEY is set, Google Gemini (free tier) explains the tool
// results in plain language; it never invents metrics. An OpenAI-compatible
// LLM (LLM_API_KEY) is a secondary option. Without any key — or if the LLM
// call fails — a deterministic planner + templated synthesis answers.
import {
  overview, analytics, forecast, recommendations, anomalies, productStats, publicProduct,
} from "./analytics.js";

const money = (n) => `$${Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const money2 = (n) => `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function parseBudget(message, fallback = 500) {
  const m = String(message).match(/\$\s?([\d,]+(?:\.\d+)?)/) ||
    String(message).match(/budget(?:\s+of)?\s+\$?\s?([\d,]+(?:\.\d+)?)/i);
  if (!m) return fallback;
  const v = parseFloat(m[1].replace(/,/g, ""));
  return Number.isFinite(v) && v > 0 ? Math.min(v, 100000) : fallback;
}

function makeTools(data) {
  return {
    get_overview: {
      description: "Store KPIs: revenue/profit last 30 days, stockout risks, dead stock, products tracked.",
      parameters: { type: "object", properties: {} },
      run: () => overview(data),
      summarize: (r) => `Revenue 30d ${money(r.revenue_30d)}, profit ${money(r.profit_30d)} (${r.margin_pct}% margin), ${r.stockout_risks} stockout risks, dead stock ${money(r.dead_stock_value)}.`,
    },
    get_stockout_risks: {
      description: "Products likely to run out soon, with stock, days of cover, lead time.",
      parameters: { type: "object", properties: {} },
      run: () => analytics(data).stockout_risks,
      summarize: (r) => `${r.length} at-risk products; most urgent: ${r.slice(0, 3).map((p) => `${p.name} (${p.stock_quantity} left, ${p.days_of_cover} days cover)`).join("; ")}.`,
    },
    get_slow_movers: {
      description: "Slow-moving / dead-stock products with high days of cover and tied-up value.",
      parameters: { type: "object", properties: {} },
      run: () => analytics(data).slow_movers,
      summarize: (r) => `${r.length} slow movers; worst: ${r.slice(0, 3).map((p) => `${p.name} (${p.days_of_cover} days cover, ${money2(p.stock_value_at_cost)} tied up)`).join("; ")}.`,
    },
    get_top_products: {
      description: "Top sellers and most profitable products (last 30 days).",
      parameters: { type: "object", properties: {} },
      run: () => {
        const a = analytics(data);
        return { top_sellers: a.top_sellers, most_profitable: a.most_profitable };
      },
      summarize: (r) => `Top seller: ${r.top_sellers[0]?.name} (${r.top_sellers[0]?.units_30d} units/30d). Most profitable: ${r.most_profitable[0]?.name} (${money(r.most_profitable[0]?.profit_30d)} profit/30d).`,
    },
    forecast_demand: {
      description: "Demand forecast for next 7, 14, or 30 days with backtest evaluation.",
      parameters: {
        type: "object",
        properties: { days: { type: "integer", enum: [7, 14, 30] } },
      },
      run: ({ days = 14 } = {}) => {
        const f = forecast(data, [7, 14, 30].includes(days) ? days : 14);
        return { ...f, products: f.products.slice(0, 10).map(({ daily, ...p }) => p) };
      },
      summarize: (r) => `${r.horizon_days}-day forecast: ${Math.round(r.total_forecast_units).toLocaleString()} units, ~${money(r.total_forecast_revenue)} revenue. Backtest WAPE model ${r.evaluation.model.wape_pct}% vs seasonal-naive ${r.evaluation.seasonal_naive_baseline.wape_pct}%.`,
    },
    recommend_reorder: {
      description: "Budget-constrained prioritized reorder list.",
      parameters: {
        type: "object",
        properties: { budget: { type: "number", description: "Purchasing budget in dollars" } },
      },
      run: ({ budget = 500 } = {}) => recommendations(data, budget),
      summarize: (r) => `${r.items_count} items for ${money2(r.total_cost)} of ${money(r.budget)} budget; expected profit ${money2(r.total_expected_profit)}. Top: ${r.items.slice(0, 3).map((i) => `${i.name} ×${i.order_qty}`).join(", ")}.`,
    },
    detect_anomalies: {
      description: "Unusual sales spikes/drops vs prior 28 days (z-score).",
      parameters: { type: "object", properties: {} },
      run: () => anomalies(data),
      summarize: (r) => r.length
        ? `${r.length} anomalies; largest: ${r[0].name} on ${r[0].date}, ${r[0].units} units vs ~${r[0].expected_units} expected (z=${r[0].z_score}).`
        : "No anomalies above threshold.",
    },
  };
}

function planDeterministic(message) {
  const q = message.toLowerCase();
  const budget = parseBudget(message);
  const days = /\b30\b|month/.test(q) ? 30 : /\b7\b|week|tomorrow/.test(q) ? 7 : 14;
  const calls = [];
  if (/reorder|order|buy|purchase|budget/.test(q)) calls.push(["recommend_reorder", { budget }]);
  if (/stock ?out|run out|running out|low stock|empty/.test(q)) calls.push(["get_stockout_risks", {}]);
  if (/slow|dead|not selling|sitting|excess|overstock/.test(q)) calls.push(["get_slow_movers", {}]);
  if (/forecast|predict|demand|next/.test(q) && !calls.some(([n]) => n === "recommend_reorder"))
    calls.push(["forecast_demand", { days }]);
  if (/anomal|unusual|spike|drop|weird|wrong/.test(q)) calls.push(["detect_anomalies", {}]);
  if (/top|best|profit|margin|sold the most|selling/.test(q)) calls.push(["get_top_products", {}]);
  if (!calls.length || /overview|summary|how.*(store|business|doing)|revenue|sales/.test(q))
    calls.unshift(["get_overview", {}]);
  return calls.slice(0, 3);
}

function synthesize(message, results) {
  const parts = [];
  for (const { tool, result } of results) {
    if (tool === "get_overview") {
      parts.push(`Last 30 days: ${money(result.revenue_30d)} revenue and ${money(result.profit_30d)} profit (${result.margin_pct}% margin) across ${result.products_tracked} products. ${result.stockout_risks} products are at stockout risk (${result.critical_stockouts} critical), and ${money(result.dead_stock_value)} is tied up in dead stock.`);
    } else if (tool === "recommend_reorder") {
      const lines = result.items.slice(0, 6).map(
        (i) => `• ${i.name}: order ${i.order_qty} (${money2(i.order_cost)}) — ${i.reason}`
      );
      parts.push(`Suggestion — reorder plan within your ${money(result.budget)} budget (total ${money2(result.total_cost)}, expected profit ${money2(result.total_expected_profit)}):\n${lines.join("\n")}`);
    } else if (tool === "get_stockout_risks") {
      const lines = result.slice(0, 6).map(
        (p) => `• ${p.name}: ${p.stock_quantity} in stock, ~${p.days_of_cover} days of cover, ${p.lead_time_days}-day lead time (${p.status}).`
      );
      parts.push(result.length ? `Most likely to run out:\n${lines.join("\n")}` : "No products are currently at stockout risk.");
    } else if (tool === "get_slow_movers") {
      const lines = result.slice(0, 6).map(
        (p) => `• ${p.name}: ${p.stock_quantity} in stock, ~${p.days_of_cover} days of cover, ${money2(p.stock_value_at_cost)} tied up at cost.`
      );
      parts.push(result.length ? `Slow movers / dead stock:\n${lines.join("\n")}\nSuggestion: discount, bundle, or pause reordering these until cover falls below ~2 weeks.` : "No significant slow movers right now.");
    } else if (tool === "get_top_products") {
      const top = result.top_sellers.slice(0, 4).map((p) => `${p.name} (${p.units_30d} units)`).join(", ");
      const prof = result.most_profitable.slice(0, 4).map((p) => `${p.name} (${money(p.profit_30d)})`).join(", ");
      parts.push(`Top sellers (30d): ${top}. Most profitable (30d): ${prof}.`);
    } else if (tool === "forecast_demand") {
      const top = result.products.slice(0, 4).map((p) => `${p.name} ~${Math.round(p.forecast_units)} units`).join(", ");
      parts.push(`Next ${result.horizon_days} days forecast: ~${Math.round(result.total_forecast_units).toLocaleString()} units and ~${money(result.total_forecast_revenue)} revenue. Biggest movers: ${top}. (Backtest on held-out data: model WAPE ${result.evaluation.model.wape_pct}% vs seasonal-naive baseline ${result.evaluation.seasonal_naive_baseline.wape_pct}%.)`);
    } else if (tool === "detect_anomalies") {
      const lines = result.slice(0, 5).map(
        (a) => `• ${a.name} on ${a.date}: ${a.units} units vs ~${a.expected_units} expected (${a.type}, z=${a.z_score}).`
      );
      parts.push(result.length ? `Unusual sales activity to investigate:\n${lines.join("\n")}` : "No unusual sales activity above the alert threshold.");
    }
  }
  return parts.join("\n\n");
}

const SUGGESTIONS = [
  "What should I reorder today with a budget of $500?",
  "Which products are likely to run out soon?",
  "What is sitting on shelves without selling?",
  "Forecast demand for the next 14 days",
  "Which products are most profitable?",
  "Any unusual sales activity?",
];

async function runGemini(message, results) {
  const model = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
  const prompt = [
    "You are RetailIQ's assistant for an independent convenience/grocery store owner.",
    "Answer the user's question using ONLY the tool results below. Every number in your answer must come from those results — never invent, estimate, or round-trip figures that are not present.",
    "Label any recommendation as a suggestion. Be concise and plain-spoken; use short bullet lines when listing products.",
    "The underlying data is a simulated demo dataset; mention that only if the user asks about data sources.",
    "",
    `User question: ${message}`,
    "",
    "Tool results (JSON):",
    JSON.stringify(results).slice(0, 12000),
  ].join("\n");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
        },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: controller.signal,
      }
    );
    if (!res.ok) throw new Error(`Gemini request failed: ${res.status}`);
    const json = await res.json();
    const text = json.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim();
    if (!text) throw new Error("Empty Gemini response");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function runLlm(message, tools, execute) {
  const base = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.LLM_MODEL || "gpt-4o-mini";
  const toolDefs = Object.entries(tools).map(([name, t]) => ({
    type: "function",
    function: { name, description: t.description, parameters: t.parameters },
  }));
  const messages = [
    {
      role: "system",
      content:
        "You are RetailIQ's assistant for a small store owner. Always call tools to get numbers; never invent metrics. " +
        "Explain results plainly, label recommendations as suggestions, and note data is a simulated demo dataset if relevant. " +
        `If the user mentions a budget, pass it to recommend_reorder (parsed budget hint: $${parseBudget(message)}).`,
    },
    { role: "user", content: message },
  ];
  for (let step = 0; step < 4; step++) {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LLM_API_KEY}` },
      body: JSON.stringify({ model, messages, tools: toolDefs, tool_choice: "auto" }),
    });
    if (!res.ok) throw new Error(`LLM request failed: ${res.status}`);
    const json = await res.json();
    const msg = json.choices?.[0]?.message;
    if (!msg) throw new Error("Empty LLM response");
    if (!msg.tool_calls?.length) return msg.content || "";
    messages.push(msg);
    for (const call of msg.tool_calls) {
      const name = call.function.name;
      let args = {};
      try { args = JSON.parse(call.function.arguments || "{}"); } catch { /* keep {} */ }
      const result = execute(name, args);
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result).slice(0, 8000) });
    }
  }
  throw new Error("LLM tool loop did not finish");
}

export async function runAgent(message, data, source) {
  const tools = makeTools(data);
  const toolsUsed = [];
  const results = [];
  const execute = (name, args = {}) => {
    if (!tools[name]) throw new Error(`Unknown tool ${name}`);
    const result = tools[name].run(args);
    toolsUsed.push({ tool: name, args, summary: tools[name].summarize(result) });
    results.push({ tool: name, result });
    return result;
  };

  // Gemini (free tier) takes precedence: deterministic tools run first so
  // every number is grounded, then Gemini explains the tool results.
  if (process.env.GEMINI_API_KEY) {
    for (const [name, args] of planDeterministic(message)) execute(name, args);
    try {
      const answer = await runGemini(message, results);
      return { answer, toolsUsed, dataSource: source, mode: "gemini", suggestions: SUGGESTIONS };
    } catch (err) {
      console.error("Gemini agent failed, using deterministic fallback:", err.message);
      return {
        answer: synthesize(message, results),
        toolsUsed,
        dataSource: source,
        mode: "agent-fallback",
        suggestions: SUGGESTIONS,
      };
    }
  }
  if (process.env.LLM_API_KEY) {
    try {
      const answer = await runLlm(message, tools, execute);
      return { answer, toolsUsed, dataSource: source, mode: "llm", suggestions: SUGGESTIONS };
    } catch (err) {
      console.error("LLM agent failed, using deterministic fallback:", err.message);
      toolsUsed.length = 0; results.length = 0;
    }
  }
  for (const [name, args] of planDeterministic(message)) execute(name, args);
  return {
    answer: synthesize(message, results),
    toolsUsed,
    dataSource: source,
    mode: "agent-fallback",
    suggestions: SUGGESTIONS,
  };
}
