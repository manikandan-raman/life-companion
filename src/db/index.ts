import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import * as dotenv from "dotenv";

// Load .env files for local CLI scripts when DATABASE_URL isn't already injected
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: ".env.local" });
  dotenv.config();
}

const connectionString = process.env.DATABASE_URL ?? "";
const isSupabasePooler = /\.pooler\.supabase\.com\b/.test(connectionString);
const requiresSsl =
  !/[?&]sslmode=disable\b/.test(connectionString) &&
  (/[?&]sslmode=(require|verify-ca|verify-full)\b/.test(connectionString) ||
    /\.(supabase\.com|supabase\.co|neon\.tech)\b/.test(connectionString));

// Reuse the client across dev hot reloads and warm serverless invocations
const globalForDb = globalThis as unknown as {
  __pgClient?: ReturnType<typeof postgres>;
};

const client =
  globalForDb.__pgClient ??
  postgres(connectionString, {
    max: process.env.NODE_ENV === "production" ? 1 : 5,
    idle_timeout: 20,
    connect_timeout: 10,
    // Disable prepared statements for Supabase Supavisor pooler compatibility
    ...(isSupabasePooler ? { prepare: false } : {}),
    ...(requiresSsl ? { ssl: "require" as const } : {}),
  });

globalForDb.__pgClient = client;

// Create drizzle instance with schema
export const db = drizzle(client, { schema });

// Export schema for convenience
export * from "./schema";
