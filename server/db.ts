import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
  statement_timeout: 15000,
  max: Number(process.env.DB_POOL_MAX) || 10,
});
pool.on("error", () => console.error("Idle PostgreSQL connection failed"));
export const db = drizzle(pool, { schema });
