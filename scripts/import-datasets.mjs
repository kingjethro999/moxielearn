import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { Client } from "@neondatabase/serverless";
import { ensureReliableNodeNetworking } from "../lib/network.ts";
import indicators from "../lib/public-indicators.json" with { type: "json" };
import atmosphere from "../lib/atmosphere-datasets.json" with { type: "json" };
import eurostat from "../lib/eurostat-datasets.json" with { type: "json" };
import security from "../lib/security-indicators.json" with { type: "json" };
import benchmarks from "../lib/benchmark-datasets.json" with { type: "json" };
import protocols from "../lib/protocol-datasets.json" with { type: "json" };

const catalogs = new Map([
  ["world-bank", indicators],
  ["atmosphere", atmosphere],
  ["eurostat", [...eurostat, ...security]],
  ["benchmarks", benchmarks],
  ["protocols", protocols],
]);

async function fetchCollection(filename, catalog) {
  const script = fileURLToPath(new URL(filename, import.meta.url));
  const virtualenv = fileURLToPath(
    new URL(
      process.platform === "win32"
        ? "../.venv/Scripts/python.exe"
        : "../.venv/bin/python3",
      import.meta.url,
    ),
  );
  const python = existsSync(virtualenv) ? virtualenv : "python3";
  const { stdout } = await promisify(execFile)(python, [script], {
    maxBuffer: 64 * 1024 * 1024,
  });
  const snapshots = JSON.parse(stdout);
  if (
    snapshots.length !== catalog.length ||
    !catalog.every((entry, index) => snapshots[index].file === entry.file)
  ) {
    throw new Error(
      "The publisher did not return the complete dataset collection.",
    );
  }
  return snapshots;
}

async function refresh() {
  const connection = process.env.DATABASE_URL ?? process.env.DB;
  if (!connection)
    throw new Error("Set DATABASE_URL to the application's Neon connection.");
  ensureReliableNodeNetworking();
  const retrievedAt = new Date().toISOString();
  const requested = process.argv.slice(2);
  const selected = requested.length
    ? [...new Set(requested)]
    : [...catalogs.keys()];
  if (selected.some((name) => !catalogs.has(name)))
    throw new Error(
      "Choose a collection from " + [...catalogs.keys()].join(", ") + ".",
    );
  console.log("Reading public series from " + selected.join(", ") + "…");
  const batches = await Promise.all(
    selected.map((name) =>
      fetchCollection("import-" + name + ".py", catalogs.get(name)),
    ),
  );
  const snapshots = batches.flat();
  const changed = new Set();
  let transactionOpen = false;
  const client = new Client({
    connectionString: connection,
    connectionTimeoutMillis: 20000,
  });
  try {
    await client.connect();
    await client.query("BEGIN");
    transactionOpen = true;
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext('moxie.public_dataset_snapshots'))",
    );
    await client.query(`CREATE TABLE IF NOT EXISTS public_dataset_snapshots (
      file text PRIMARY KEY, profile jsonb NOT NULL, series jsonb NOT NULL,
      fingerprint text NOT NULL, source_updated_at timestamptz NOT NULL, retrieved_at timestamptz NOT NULL
    )`);
    // A persistent session keeps the transaction atomic without putting the
    // whole collection into a single Neon HTTP request.
    for (const { file, profile, series, sourceUpdatedAt } of snapshots) {
      const metadata = JSON.stringify(profile),
        data = JSON.stringify(series);
      const fingerprint = createHash("sha256")
        .update(metadata)
        .update(data)
        .digest("hex");
      const result = await client.query(
        `
        INSERT INTO public_dataset_snapshots AS previous
          (file, profile, series, fingerprint, source_updated_at, retrieved_at)
        VALUES ($1, $2::jsonb, $3::jsonb, $4, $5, $6)
        ON CONFLICT (file) DO UPDATE SET
          profile = excluded.profile, series = excluded.series, fingerprint = excluded.fingerprint,
          source_updated_at = excluded.source_updated_at, retrieved_at = excluded.retrieved_at
        WHERE excluded.source_updated_at > previous.source_updated_at OR
          (excluded.source_updated_at = previous.source_updated_at
           AND excluded.retrieved_at >= previous.retrieved_at AND excluded.fingerprint <> previous.fingerprint)
      `,
        [file, metadata, data, fingerprint, sourceUpdatedAt, retrievedAt],
      );
      if (result.rowCount) changed.add(file);
    }
    await client.query("COMMIT");
  } catch (error) {
    if (transactionOpen) await client.query("ROLLBACK").catch(() => {});
    const code = /^[A-Z0-9_]+$/.test(error.code || "")
      ? " (" + error.code + ")"
      : "";
    throw new Error(
      "Neon could not publish the dataset snapshots" + code + ".",
    );
  } finally {
    await client.end().catch(() => {});
  }
  for (const { file, profile } of snapshots) {
    const status = changed.has(file) ? "published" : "kept existing snapshot";
    const coverage =
      profile.format === "table"
        ? profile.coverage
        : profile.entities.length +
          " location(s) · " +
          profile.firstYear +
          "-" +
          profile.lastYear;
    console.log(
      file +
        ": " +
        status +
        " · " +
        profile.observationCount +
        " rows · " +
        coverage,
    );
  }
}

try {
  await refresh();
} catch (error) {
  console.error(error.stderr?.trim() || error.message);
  process.exitCode = 1;
}
