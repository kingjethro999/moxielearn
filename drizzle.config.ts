import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { ensureReliableNodeNetworking } from "./lib/network";

ensureReliableNodeNetworking();

export default defineConfig({
  out: "./drizzle",
  schema: "./lib/db/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL!,
  },
});
