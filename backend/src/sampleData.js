// Deterministic SIMULATED operational dataset for RetailIQ.
//
// HONESTY NOTE: This is a synthetic simulation of one small convenience /
// grocery store, generated in code with a fixed seed. It is NOT real store
// data, NOT Walmart M5 data, and NOT observed inventory. Public datasets
// (M5, Favorita, UCI Online Retail) do not include a small store's live
// stock, supplier lead times, or acquisition costs, so this simulation
// layer stands in for those fields until a real store pilot replaces it.
// See README "Dataset & limitations".

const SUPPLIERS = [
  { supplier_id: 1, name: "Metro Wholesale Foods", lead_time_days: 2 },
  { supplier_id: 2, name: "FreshLine Distributors", lead_time_days: 3 },
  { supplier_id: 3, name: "ValueMart Supply Co.", lead_time_days: 5 },
  { supplier_id: 4, name: "City Beverage Group", lead_time_days: 2 },
];

// name, category, selling price, cost ratio, base units/day, supplier, stock profile
// stock profile: days of cover target used to set current stock
// (low = likely stockout, high = dead-stock candidate).
const CATALOG = [
  ["Cola 12oz Can", "Beverages", 1.49, 0.55, 42, 4, 1.2],
  ["Bottled Water 500ml", "Beverages", 1.19, 0.45, 38, 4, 4],
  ["Orange Juice 1L", "Beverages", 3.99, 0.62, 11, 2, 6],
  ["Energy Drink 8oz", "Beverages", 2.79, 0.58, 19, 4, 0.8],
  ["Iced Tea 16oz", "Beverages", 1.99, 0.52, 14, 4, 9],
  ["Cold Brew Coffee 11oz", "Beverages", 3.49, 0.6, 9, 4, 12],
  ["Sparkling Water 12pk", "Beverages", 5.99, 0.65, 5, 4, 20],
  ["Potato Chips 2oz", "Snacks", 1.79, 0.55, 31, 1, 2],
  ["Chocolate Bar", "Snacks", 1.59, 0.5, 26, 1, 5],
  ["Salted Peanuts 4oz", "Snacks", 2.29, 0.57, 12, 1, 14],
  ["Granola Bar", "Snacks", 1.39, 0.6, 16, 1, 3],
  ["Beef Jerky 3oz", "Snacks", 6.99, 0.68, 6, 1, 8],
  ["Gummy Candy Bag", "Snacks", 2.49, 0.48, 15, 1, 25],
  ["Trail Mix 8oz", "Snacks", 4.99, 0.63, 4, 1, 30],
  ["Whole Milk 1gal", "Dairy", 4.29, 0.78, 22, 2, 1.5],
  ["Cheddar Cheese 8oz", "Dairy", 3.79, 0.7, 9, 2, 7],
  ["Greek Yogurt Cup", "Dairy", 1.69, 0.65, 18, 2, 2.5],
  ["Butter 8oz", "Dairy", 4.99, 0.72, 7, 2, 10],
  ["Eggs 12ct", "Dairy", 3.99, 0.75, 17, 2, 1],
  ["Chocolate Milk 14oz", "Dairy", 2.19, 0.62, 10, 2, 16],
  ["Cream Cheese 8oz", "Dairy", 2.99, 0.68, 5, 2, 22],
  ["White Bread Loaf", "Grocery", 2.49, 0.66, 20, 1, 1.8],
  ["Pasta 16oz", "Grocery", 1.99, 0.58, 13, 3, 11],
  ["Rice 2lb Bag", "Grocery", 3.49, 0.64, 8, 3, 18],
  ["Canned Tomatoes", "Grocery", 1.79, 0.6, 9, 3, 6],
  ["Peanut Butter 16oz", "Grocery", 4.49, 0.67, 7, 3, 4],
  ["Instant Noodles", "Grocery", 0.99, 0.52, 28, 3, 2.2],
  ["Olive Oil 500ml", "Grocery", 8.99, 0.7, 3, 3, 35],
  ["Paper Towels 2pk", "Household", 4.99, 0.62, 8, 3, 9],
  ["Dish Soap 16oz", "Household", 3.29, 0.55, 6, 3, 15],
  ["Laundry Detergent 50oz", "Household", 11.99, 0.68, 4, 3, 13],
  ["Trash Bags 30ct", "Household", 7.49, 0.6, 5, 3, 3.5],
  ["AA Batteries 4pk", "Household", 6.49, 0.58, 4, 3, 28],
  ["Light Bulbs 2pk", "Household", 5.99, 0.56, 2.5, 3, 40],
  ["All-Purpose Cleaner", "Household", 4.29, 0.57, 5, 3, 19],
  ["Toothpaste 6oz", "Personal Care", 3.99, 0.55, 6, 3, 12],
  ["Shampoo 12oz", "Personal Care", 5.49, 0.58, 5, 3, 17],
  ["Hand Soap Bar", "Personal Care", 1.99, 0.5, 9, 3, 8],
  ["Deodorant Stick", "Personal Care", 4.79, 0.6, 6, 3, 2.8],
  ["Pain Reliever 24ct", "Personal Care", 6.99, 0.52, 5, 3, 6],
  ["Sunscreen SPF50", "Personal Care", 9.99, 0.62, 2, 3, 45],
  ["Lip Balm", "Personal Care", 2.49, 0.45, 7, 3, 21],
];

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DAYS = 180;
export const END_DATE = "2025-12-12"; // fixed simulation end (a Friday)

function addDays(iso, n) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function generate() {
  const rand = mulberry32(20261213);
  const products = CATALOG.map(([name, category, price, costRatio, base, supplierId, cover], i) => ({
    product_id: i + 1,
    sku: `SKU-${String(i + 1).padStart(3, "0")}`,
    name,
    category,
    selling_price: price,
    cost: Math.round(price * costRatio * 100) / 100,
    supplier_id: supplierId,
    lead_time_days: SUPPLIERS.find((s) => s.supplier_id === supplierId).lead_time_days,
    base_demand: base,
    trend: (rand() - 0.42) * 0.0016, // slight per-product drift per day
    stock_quantity: Math.max(0, Math.round(base * cover * (0.85 + rand() * 0.3))),
  }));

  const weekdayFactor = [1.12, 0.88, 0.9, 0.95, 1.02, 1.22, 1.3]; // Sun..Sat
  const sales = [];
  for (let day = 0; day < DAYS; day++) {
    const date = addDays(END_DATE, day - (DAYS - 1));
    const dow = new Date(date + "T00:00:00Z").getUTCDay();
    for (const p of products) {
      let mean = p.base_demand * weekdayFactor[dow] * (1 + p.trend * day);
      mean *= 1 + 0.08 * Math.sin(day / 14 + p.product_id);
      // Occasional promotion spike / supply dip (creates genuine anomalies).
      const r = rand();
      if (r > 0.992) mean *= 2.6;
      else if (r < 0.006) mean *= 0.25;
      // Normal approximation to Poisson demand.
      const sd = Math.sqrt(Math.max(mean, 0.5));
      const u1 = Math.max(rand(), 1e-9), u2 = rand();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      const units = Math.max(0, Math.round(mean + z * sd));
      sales.push({
        product_id: p.product_id,
        sale_date: date,
        units,
        revenue: Math.round(units * p.selling_price * 100) / 100,
        profit: Math.round(units * (p.selling_price - p.cost) * 100) / 100,
      });
    }
  }
  return { suppliers: SUPPLIERS, products, sales, endDate: END_DATE, days: DAYS };
}

export const sampleData = generate();
export const CATEGORIES = [...new Set(CATALOG.map((c) => c[1]))];
