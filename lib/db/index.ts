import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { ensureReliableNodeNetworking } from "@/lib/network";
import * as schema from "./schema";

ensureReliableNodeNetworking();

const connectionString = process.env.DATABASE_URL ?? process.env.DB;
if (!connectionString) {
  throw new Error("DATABASE_URL is not configured in environment variables.");
}

const sql = neon(connectionString);

export const db = drizzle({ client: sql, schema });
export * from "./schema";
