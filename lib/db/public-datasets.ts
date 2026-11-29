import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export interface PublicDatasetProfile {
  title: string;
  category: string;
  indicator: string;
  metric: string;
  unit: string;
  sourceUnit?: string;
  publisher: string;
  definition: string;
  sourceOrganization: string;
  sourceUrl: string;
  dataUrl: string;
  entityDataUrls?: Record<string, string>;
  hasObservationStatus?: boolean;
  license: string;
  licenseUrl: string;
  entities: string[];
  observationCount: number;
  firstYear: number;
  lastYear: number;
  stats: { min: number; max: number; mean: number; observed: number };
}

export interface CountrySeries {
  code: string;
  points: [year: number, publishedValue: string][];
  statusByYear?: Record<string, string>;
}

export const publicDatasetSnapshots = pgTable("public_dataset_snapshots", {
  file: text("file").primaryKey(),
  profile: jsonb("profile").$type<PublicDatasetProfile>().notNull(),
  series: jsonb("series").$type<Record<string, CountrySeries>>().notNull(),
  fingerprint: text("fingerprint").notNull(),
  sourceUpdatedAt: timestamp("source_updated_at", {
    withTimezone: true,
  }).notNull(),
  retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
});
