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
  return row;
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
  return row;
}
