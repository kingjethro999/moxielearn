import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

interface DatasetCredit {
  title: string;
  category: string;
  indicator: string;
  publisher: string;
  definition: string;
  sourceOrganization: string;
  sourceUrl: string;
  dataUrl: string;
  license: string;
  licenseUrl: string;
  observationCount: number;
}

export interface IndicatorProfile extends DatasetCredit {
  format?: "series";
  metric: string;
  unit: string;
  sourceUnit?: string;
  entityDataUrls?: Record<string, string>;
  hasObservationStatus?: boolean;
  entities: string[];
  firstYear: number;
  lastYear: number;
  stats: { min: number; max: number; mean: number; observed: number };
}

export interface BenchmarkProfile extends DatasetCredit {
  format: "table";
  task: string;
  coverage: string;
  columns: string[];
  targetColumns?: string[];
  classLabels?: Record<string, string[]>;
  revision?: string;
}

export type PublicDatasetProfile = IndicatorProfile | BenchmarkProfile;

export interface CountrySeries {
  code: string;
  points: [year: number, publishedValue: string][];
  statusByYear?: Record<string, string>;
}

export const publicDatasetSnapshots = pgTable("public_dataset_snapshots", {
  file: text("file").primaryKey(),
  profile: jsonb("profile").$type<PublicDatasetProfile>().notNull(),
  series: jsonb("series")
    .$type<Record<string, CountrySeries> | { rows: string[][] }>()
    .notNull(),
  fingerprint: text("fingerprint").notNull(),
  sourceUpdatedAt: timestamp("source_updated_at", {
    withTimezone: true,
  }).notNull(),
  retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
});
