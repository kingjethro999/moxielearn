import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Papa from "papaparse";
import { collectionFor, collections } from "./collections";

const directory = path.join(
  process.cwd(),
  "public/datasets/Education Track-20261129T001924Z-1-001/Education Track",
);
type Row = Record<string, string>;
const cache = new Map<string, Promise<{ columns: string[]; rows: Row[] }>>();
async function read(file: string) {
  if (!collectionFor(file)) throw new Error("Unknown collection");
  let pending = cache.get(file);
  if (!pending) {
    pending = readFile(path.join(directory, file), "utf8")
      .then((raw) => {
        const parsed = Papa.parse<Row>(raw, {
          header: true,
          skipEmptyLines: "greedy",
        });
        return { columns: parsed.meta.fields ?? [], rows: parsed.data };
      })
      .catch((error) => {
        cache.delete(file);
        throw error;
      });
    cache.set(file, pending);
  }
  return pending;
}
function number(value?: string) {
  return value?.trim() && Number.isFinite(Number(value)) ? Number(value) : null;
}
export async function listDatasets() {
  return Promise.all(
    collections.map(async ({ file }) => {
      const { columns, rows } = await read(file);
      return { file, columns, rows: rows.length };
    }),
  );
}
export async function loadDataset(file: string) {
  if (!collectionFor(file)) return null;
  const { columns, rows } = await read(file);
  const stats: Record<
    string,
    { min: number; max: number; mean: number; observed: number }
  > = {};
  for (const col of columns.slice(3)) {
    const nums = rows
      .map((r) => number(r[col]))
      .filter((n): n is number => n !== null);
    if (nums.length)
      stats[col] = {
        min: Math.min(...nums),
        max: Math.max(...nums),
        mean: nums.reduce((sum, n) => sum + n, 0) / nums.length,
        observed: nums.length,
      };
  }
  return { file, columns, rows: rows.length, sample: rows.slice(0, 8), stats };
}
export async function datasetSlice(file: string, requestedEntity?: string) {
  const { columns, rows } = await read(file);
  const entities = [...new Set(rows.map((r) => r.Entity))].sort();
  const entity =
    requestedEntity && entities.includes(requestedEntity)
      ? requestedEntity
      : entities.includes("Nigeria")
        ? "Nigeria"
        : entities[0];
  return {
    file,
    entities,
    entity,
    metrics: columns.slice(3),
    rows: rows
      .filter((r) => r.Entity === entity)
      .map((r) => ({
        year: Number(r.Year),
        values: columns.slice(3).map((c) => number(r[c])),
      }))
      .sort((a, b) => a.year - b.year),
    total: rows.length,
  };
}
