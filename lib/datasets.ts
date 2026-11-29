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
  type Collection,
} from "./collections";
import type { CountrySeries, PublicDatasetProfile } from "./db/public-datasets";

type Row = Record<string, string>;
type Statistics = { min: number; max: number; mean: number; observed: number };
type SnapshotMetadata = {
  profile: PublicDatasetProfile;
  retrievedAt: Date;
  sourceUpdatedAt: Date;
};

function number(value?: string) {
  return value?.trim() && Number.isFinite(Number(value)) ? Number(value) : null;
}

async function parseEducation(file: string) {
  const raw = await readFile(
    path.join(process.cwd(), "public", collectionDirectory, file),
    "utf8",
  );
  const parsed = Papa.parse<Row>(raw, {
    header: true,
    skipEmptyLines: "greedy",
  });
  const rows = parsed.data;
  const years = rows.map((row) => Number(row.Year));
  return {
    columns: parsed.meta.fields ?? [],
    rows,
    entities: [...new Set(rows.map((row) => row.Entity))].sort(),
    firstYear: Math.min(...years),
    lastYear: Math.max(...years),
  };
}

const educationCache = new Map<string, ReturnType<typeof parseEducation>>();
function readEducation(file: string) {
  let pending = educationCache.get(file);
  if (!pending) {
    pending = parseEducation(file).catch((error) => {
      educationCache.delete(file);
      throw error;
    });
    educationCache.set(file, pending);
  }
  return pending;
}

function educationMetadata(
  item: Collection,
  data: Awaited<ReturnType<typeof readEducation>>,
) {
  return {
    file: item.file,
    kind: item.kind,
    title: item.title,
    category: item.category,
    unit: item.unit,
    publisher: item.publisher,
    sourceUrl: item.sourceUrl,
    dataUrl: item.sourceUrl,
    definition: item.description,
    sourceOrganization: null,
    retrievedAt: null,
    sourceUpdatedAt: null,
    sourceUnit: item.unit,
    license: null,
    licenseUrl: null,
    entityCount: data.entities.length,
    firstYear: data.firstYear,
    lastYear: data.lastYear,
  };
}

function publicMetadata(
  file: string,
  { profile, retrievedAt, sourceUpdatedAt }: SnapshotMetadata,
) {
  return {
    file,
    kind: "public" as const,
    title: profile.title,
    category: profile.category,
    unit: profile.unit,
    publisher: profile.publisher,
    sourceUrl: profile.sourceUrl,
    dataUrl: profile.dataUrl,
    definition: profile.definition,
    sourceOrganization: profile.sourceOrganization,
    retrievedAt: retrievedAt.toISOString(),
    sourceUpdatedAt: sourceUpdatedAt.toISOString(),
    sourceUnit: profile.sourceUnit,
    license: profile.license,
    licenseUrl: profile.licenseUrl,
    entityCount: profile.entities.length,
    firstYear: profile.firstYear,
    lastYear: profile.lastYear,
  };
}

function chooseEntity(entities: string[], requested?: string) {
  if (requested && entities.includes(requested)) return requested;
  return entities.includes("Nigeria") ? "Nigeria" : entities[0];
}

function namedEntities(question: string, places: string[]) {
  if (!question) return [];
  const names = [...places]
    .sort((a, b) => b.length - a.length)
    .map((place) => place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(
    "(?<![\\p{L}\\p{N}])(?:" + names.join("|") + ")(?![\\p{L}\\p{N}])",
    "giu",
  );
  const actual = new Map(places.map((place) => [place.toLowerCase(), place]));
  return [
    ...new Set(
      (question.match(pattern) ?? []).map((name) =>
        actual.get(name.toLowerCase())!,
      ),
    ),
  ].slice(0, 3);
}

function publicRows(
  entity: string,
  series: CountrySeries,
  metric: string,
  limit?: number,
): Row[] {
  return series.points.slice(0, limit).map(([year, value]) => ({
    Entity: entity,
    Code: series.code,
    Year: String(year),
    [metric]: value,
  }));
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
  const item = collectionFor(file);
  if (!item) return null;
  const data = await datasetSlice(file, entity);
  if (data.entity !== entity) return null;
  const metric = data.metrics.indexOf(indicator);
  const value = data.rows.find((row) => row.year === year)?.rawValues[metric];
  if (!value || number(value) === null) return null;
  const unit =
    data.unit === "Years" || data.unit === "Children"
      ? data.unit.toLowerCase()
      : data.unit;
  const measured = value + (unit.startsWith("%") ? "" : " ") + unit;
  const citation =
    item.kind === "education"
      ? data.publisher + " · " + file
      : data.publisher + " · " + indicator;
  const retrieved = data.retrievedAt
    ? " · Retrieved " + data.retrievedAt.slice(0, 10)
    : "";
  return {
    title: entity + " · " + item.field + " · " + year,
    content:
      entity +
      " reported " +
      measured +
      " in " +
      year +
      " for “" +
      indicator +
      "”.\n\nSource: [" +
      citation +
      "](" +
      data.sourceUrl +
      ")" +
      retrieved +
      (item.kind === "public"
        ? "\n\n[Download the dataset CSV](" + collectionUrl(file) + ")"
        : ""),
    tags: ["dataset"],
  };
}

export async function listDatasets() {
  const [education, imported] = await Promise.all([
    Promise.all(
      collections
        .filter((item) => item.kind === "education")
        .map(async (item) => {
          const data = await readEducation(item.file);
          return {
            ...educationMetadata(item, data),
            columns: data.columns,
            rows: data.rows.length,
          };
        }),
    ),
    import("./public-datasets")
      .then((store) => store.publicMetadata())
      .catch(() => []),
  ]);
  const available = new Map(imported.map((row) => [row.file, row]));
  const external = collections.filter((item) => item.kind === "public");
  const published = external.flatMap(({ file }) => {
    const row = available.get(file);
    return row
      ? [
          {
            ...publicMetadata(file, row),
            rows: row.profile.observationCount,
            columns: ["Entity", "Code", "Year", row.profile.metric],
          },
        ]
      : [];
  });
  return {
    datasets: [...education, ...published],
    ...(published.length < external.length
      ? { warning: "Some public datasets are currently unavailable." }
      : {}),
  };
}

export async function loadDataset(file: string, question = "") {
  const item = collectionFor(file);
  if (!item) return null;
  const namedObservations: Record<string, (number | null)[][]> = {};
  if (item.kind === "public") {
    const { publicSnapshot } = await import("./public-datasets");
    const data = await publicSnapshot(file);
    if (!data) return null;
    const { metric, entities, stats, observationCount } = data.profile;
    for (const entity of namedEntities(question, entities)) {
      namedObservations[entity] = data.series[entity].points.map(
        ([year, value]) => [year, Number(value)],
      );
    }
    const sample: Row[] = [];
    for (const entity of entities) {
      sample.push(
        ...publicRows(entity, data.series[entity], metric, 8 - sample.length),
      );
      if (sample.length === 8) break;
    }
    return {
      ...publicMetadata(file, data),
      columns: ["Entity", "Code", "Year", metric],
      rows: observationCount,
      sample,
      stats: { [metric]: stats },
      namedObservations,
    };
  }
  const data = await readEducation(file);
  const { columns, rows, entities } = data;
  const stats: Record<string, Statistics> = {};
  for (const col of columns.slice(3)) {
    const nums = rows
      .map((row) => number(row[col]))
      .filter((n): n is number => n !== null);
    if (nums.length)
      stats[col] = {
        min: Math.min(...nums),
        max: Math.max(...nums),
        mean: nums.reduce((sum, n) => sum + n, 0) / nums.length,
        observed: nums.length,
      };
  }
  for (const entity of namedEntities(question, entities)) {
    namedObservations[entity] = rows
      .filter((row) => row.Entity === entity)
      .map((row) => [
        Number(row.Year),
        ...columns.slice(3).map((col) => number(row[col])),
      ]);
  }
  return {
    ...educationMetadata(item, data),
    columns,
    rows: rows.length,
    sample: rows.slice(0, 8),
    stats,
    namedObservations,
  };
}

export async function datasetSlice(file: string, requestedEntity?: string) {
  const item = collectionFor(file);
  if (!item) throw new Error("Unknown dataset.");
  if (item.kind === "public") {
    const { publicCountry } = await import("./public-datasets");
    const data = await publicCountry(file, requestedEntity || "Nigeria");
    if (!data) throw new Error("This dataset has not been imported.");
    const { entities, metric, observationCount } = data.profile;
    return {
      ...publicMetadata(file, data),
      entities,
      entity: chooseEntity(entities, requestedEntity),
      metrics: [metric],
      total: observationCount,
      rows: data.series.points.map(([year, value]) => ({
        year,
        values: [Number(value)],
        rawValues: [value],
      })),
    };
  }
  const data = await readEducation(file);
  const entity = chooseEntity(data.entities, requestedEntity);
  const metrics = data.columns.slice(3);
  return {
    ...educationMetadata(item, data),
    entities: data.entities,
    entity,
    metrics,
    total: data.rows.length,
    rows: data.rows
      .filter((row) => row.Entity === entity)
      .map((row) => ({
        year: Number(row.Year),
        values: metrics.map((col) => number(row[col])),
        rawValues: metrics.map((col) => row[col]?.trim() || null),
      }))
      .sort((a, b) => a.year - b.year),
  };
}

export async function datasetCsv(item: Collection) {
  if (item.kind === "education") {
    return readFile(
      path.join(process.cwd(), "public", collectionDirectory, item.file),
      "utf8",
    );
  }
  const { publicSnapshot } = await import("./public-datasets");
  const data = await publicSnapshot(item.file);
  if (!data) return null;
  const { entities, metric } = data.profile;
  return Papa.unparse(
    entities.flatMap((entity) =>
      publicRows(entity, data.series[entity], metric),
    ),
  );
}
