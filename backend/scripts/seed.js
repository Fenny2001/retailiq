// Manual seed: DATABASE_URL=... npm run seed
// (Normally unnecessary — the API auto-seeds on first boot.)
import "dotenv/config";
import { ensureDatabaseSeeded, closePool, usingDatabase } from "../src/db.js";

if (!usingDatabase()) {
  console.error("DATABASE_URL is not set. Set it to your Neon connection string first.");
  process.exit(1);
}
const result = await ensureDatabaseSeeded();
console.log("Seed result:", JSON.stringify(result));
await closePool();
