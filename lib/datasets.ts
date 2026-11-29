import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Papa from "papaparse";
import { z } from "zod";
import {
  collectionDirectory,
  collectionFor,
  collectionUrl,
  collections,
} from "./collections";

const directory = path.join(process.cwd(), "public", collectionDirectory);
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
export const observationSchema = z.object({
  file: z.string().refine((file) => Boolean(collectionFor(file))),
  entity: z.string().min(1).max(200),
  indicator: z.string().min(1).max(300),
  year: z.number().int(),
});

export async function observationNote(
  selection: z.infer<typeof observationSchema>,
) {
  const { file, entity, indicator, year } = selection;
  const collection = collectionFor(file);
  if (!collection) return null;
  const { columns, rows } = await read(file);
  if (!columns.slice(3).includes(indicator)) return null;
  const sourceRow = rows.find(
    (row) => row.Entity === entity && Number(row.Year) === year,
  );
  const raw = sourceRow?.[indicator]?.trim();
  if (!raw || number(raw) === null) return null;
  const measured =
    collection.unit === "%"
      ? raw + "%"
      : raw + " " + collection.unit.toLowerCase();
  return {
    title: entity + " · " + collection.field + " · " + year,
    content:
      entity +
      " reported " +
      measured +
      " in " +
      year +
      " for “" +
      indicator +
      "”.\n\nSource: [10alytics Education Track · " +
      file +
      "](" +
      collectionUrl(file) +
      ")",
    tags: ["dataset"],
  };
}
export async function listDatasets() {
  return Promise.all(
    collections.map(async ({ file }) => {
      const { columns, rows } = await read(file);
      return { file, columns, rows: rows.length };
    }),
  );
}
export async function loadDataset(file: string, question = "") {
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
  const namedObservations: Record<string, (number | null)[][]> = {};
  if (question) {
    const places = [...new Set(rows.map((row) => row.Entity))];
    const names = places
      .sort((a, b) => b.length - a.length)
      .map((place) => place.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"));
    const pattern = new RegExp(
      "(?<![\\p{L}\\p{N}])(?:" + names.join("|") + ")(?![\\p{L}\\p{N}])",
      "giu",
    );
    const matches = new Set(
      (question.match(pattern) ?? []).map((name) => name.toLowerCase()),
    );
    for (const name of [...matches].slice(0, 3)) {
      const place = places.find((p) => p.toLowerCase() === name)!;
      namedObservations[place] = rows
        .filter((row) => row.Entity === place)
        .map((row) => [
          Number(row.Year),
          ...columns.slice(3).map((col) => number(row[col])),
        ]);
    }
  }
  return {
    file,
    columns,
    rows: rows.length,
    sample: rows.slice(0, 8),
    stats,
    namedObservations,
  };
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
