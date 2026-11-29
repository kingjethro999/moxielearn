import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { neon } from "@neondatabase/serverless";
import { ensureReliableNodeNetworking } from "../lib/network.ts";
import indicators from "../lib/public-indicators.json" with { type: "json" };

async function refresh() {
  const connection = process.env.DATABASE_URL ?? process.env.DB;
  if (!connection)
    throw new Error("Set DATABASE_URL to the application's Neon connection.");
  ensureReliableNodeNetworking();
  let sql;
  try {
    sql = neon(connection);
  } catch {
    throw new Error("DATABASE_URL must contain a valid Neon connection.");
  }
  const retrievedAt = new Date().toISOString();
  console.log("Reading World Bank glossary pages and the WDI bulk archive…");
  const script = fileURLToPath(
    new URL("import-world-bank.py", import.meta.url),
  );
  const { stdout } = await promisify(execFile)("python3", [script], {
    maxBuffer: 32 * 1024 * 1024,
  });
  const snapshots = JSON.parse(stdout);
  if (
    snapshots.length !== indicators.length ||
    !indicators.every((entry, i) => entry.file === snapshots[i].file)
  ) {
    throw new Error(
      "The importer did not return the complete dataset catalog.",
    );
  }

  // Each row contains one complete release. All eight replacements commit together.
  const results = await sql
    .transaction([
      sql`SELECT pg_advisory_xact_lock(hashtext('moxie.public_dataset_snapshots'))`,
      sql`CREATE TABLE IF NOT EXISTS public_dataset_snapshots (
      file text PRIMARY KEY, profile jsonb NOT NULL, series jsonb NOT NULL,
      fingerprint text NOT NULL, source_updated_at timestamptz NOT NULL, retrieved_at timestamptz NOT NULL
    )`,
      ...snapshots.map(({ file, profile, series, sourceUpdatedAt }) => {
        const metadata = JSON.stringify(profile);
        const data = JSON.stringify(series);
        const fingerprint = createHash("sha256")
          .update(metadata)
          .update(data)
          .digest("hex");
        return sql`
        INSERT INTO public_dataset_snapshots AS previous
          (file, profile, series, fingerprint, source_updated_at, retrieved_at)
        VALUES (${file}, ${metadata}::jsonb, ${data}::jsonb, ${fingerprint}, ${sourceUpdatedAt}, ${retrievedAt})
        ON CONFLICT (file) DO UPDATE SET
          profile = excluded.profile, series = excluded.series, fingerprint = excluded.fingerprint,
          source_updated_at = excluded.source_updated_at, retrieved_at = excluded.retrieved_at
        WHERE excluded.source_updated_at > previous.source_updated_at OR
          (excluded.source_updated_at = previous.source_updated_at
           AND excluded.retrieved_at >= previous.retrieved_at AND excluded.fingerprint <> previous.fingerprint)
        RETURNING file
      `;
      }),
    ])
    .catch((error) => {
      const code = /^[A-Z0-9_]+$/.test(error.code || "")
        ? " (" + error.code + ")"
        : "";
      throw new Error(
        "Neon could not publish the dataset snapshots" + code + ".",
      );
    });
  for (const [index, snapshot] of snapshots.entries()) {
    const { firstYear, lastYear, observationCount, entities } =
      snapshot.profile;
    const result = results[index + 2].length
      ? "published"
      : "kept existing snapshot";
    console.log(
      `${snapshot.file}: ${result} · ${observationCount} observations · ${entities.length} economies · ${firstYear}–${lastYear}`,
    );
  }
}

try {
  await refresh();
} catch (error) {
  console.error(error.stderr?.trim() || error.message);
  process.exitCode = 1;
}
