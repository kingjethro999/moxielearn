import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, publicDatasetSnapshots as snapshots } from "./db";
import type { CountrySeries } from "./db/public-datasets";

const metadata = {
  file: snapshots.file,
  profile: snapshots.profile,
  retrievedAt: snapshots.retrievedAt,
  sourceUpdatedAt: snapshots.sourceUpdatedAt,
};

export function publicMetadata() {
  return db.select(metadata).from(snapshots);
}

export async function publicSnapshot(file: string) {
  const [row] = await db
    .select({ ...metadata, series: snapshots.series })
    .from(snapshots)
    .where(eq(snapshots.file, file));
  if (!row || row.profile.format === "table") return;
  return {
    ...row,
    profile: row.profile,
    series: row.series as Record<string, CountrySeries>,
  };
}

export async function benchmarkRows(file: string, offset: number | "all") {
  const [row] = await db
    .select({
      ...metadata,
      rows:
        offset === "all"
          ? sql<string[][]>`${snapshots.series} -> 'rows'`
          : sql<
              string[][]
            >`jsonb_path_query_array(${snapshots.series}, ${"$.rows[" + offset + " to " + (offset + 7) + "]"}::jsonpath)`,
    })
    .from(snapshots)
    .where(eq(snapshots.file, file));
  if (row?.profile.format === "table") return { ...row, profile: row.profile };
}

export async function publicCountry(file: string, requestedEntity: string) {
  // Send only one country's values over the database connection for an explorer read.
  const [row] = await db
    .select({
      ...metadata,
      series: sql<CountrySeries>`coalesce(
        ${snapshots.series} -> ${requestedEntity}::text,
        ${snapshots.series} -> 'Nigeria',
        ${snapshots.series} -> 'World',
        ${snapshots.series} -> (${snapshots.profile} -> 'entities' ->> 0)
      )`,
    })
    .from(snapshots)
    .where(eq(snapshots.file, file));
  if (row && row.profile.format !== "table")
    return { ...row, profile: row.profile };
}
