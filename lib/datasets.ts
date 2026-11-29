import "server-only";
import Papa from "papaparse";
import { z } from "zod";
import {
  collectionFor,
  collectionUrl,
  collections,
  type Collection,
} from "./collections";
import type { CountrySeries, PublicDatasetProfile } from "./db/public-datasets";

type Row = Record<string, string>;

type SnapshotMetadata = {
  profile: PublicDatasetProfile;
  retrievedAt: Date;
  sourceUpdatedAt: Date;
};

function number(value?: string) {
  return value?.trim() && Number.isFinite(Number(value)) ? Number(value) : null;
}

function publicMetadata(
  file: string,
  { profile, retrievedAt, sourceUpdatedAt }: SnapshotMetadata,
) {
  return {
    file,
    kind: "public" as const,
    indicator: profile.indicator,
    title: profile.title,
    category: profile.category,
    publisher: profile.publisher,
    sourceUrl: profile.sourceUrl,
    dataUrl: profile.dataUrl,
    definition: profile.definition,
    sourceOrganization: profile.sourceOrganization,
    retrievedAt: retrievedAt.toISOString(),
    sourceUpdatedAt: sourceUpdatedAt.toISOString(),
    license: profile.license,
    licenseUrl: profile.licenseUrl,
    ...(profile.format === "table"
      ? {
          unit: profile.task === "Standards registry" ? "entries" : "examples",
          firstYear: null,
          lastYear: null,
          entityCount: undefined,
        }
      : {
          unit: profile.unit,
          sourceUnit: profile.sourceUnit,
          entityCount: profile.entities.length,
          firstYear: profile.firstYear,
          lastYear: profile.lastYear,
        }),
  };
}

function chooseEntity(entities: string[], requested?: string) {
  if (requested && entities.includes(requested)) return requested;
  if (entities.includes("Nigeria")) return "Nigeria";
  return entities.includes("World") ? "World" : entities[0];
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
    ...(series.statusByYear && {
      "Observation status": series.statusByYear[year] ?? "",
    }),
  }));
}

function columnsFor(profile: PublicDatasetProfile) {
  if (profile.format === "table") return profile.columns;
  return [
    "Entity",
    "Code",
    "Year",
    profile.metric,
    ...(profile.hasObservationStatus ? ["Observation status"] : []),
  ];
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
  if (!item || item.format === "table") return null;
  const data = await datasetSlice(file, entity);
  if (data.entity !== entity) return null;
  const metric = data.metrics.indexOf(indicator);
  const row = data.rows.find((row) => row.year === year);
  const value = row?.rawValues[metric];
  if (!value || number(value) === null) return null;
  const unit =
    data.unit === "Years" || data.unit === "Children"
      ? data.unit.toLowerCase()
      : data.unit;
  const measured = value + (unit.startsWith("%") ? "" : " ") + unit;
  const citation = data.publisher + " · " + indicator;
  const retrieved = data.retrievedAt
    ? " · Retrieved " + data.retrievedAt.slice(0, 10)
    : "";
  return {
    title: entity + " · " + item.title + " · " + year,
    content:
      entity +
      (item.geography === "region" ? " · " : " reported ") +
      measured +
      " in " +
      year +
      " for “" +
      indicator +
      "”." +
      (row?.status ? " Publisher status: " + row.status + "." : "") +
      "\n\nSource: [" +
      citation +
      "](" +
      data.sourceUrl +
      ")" +
      retrieved +
      "\n\n[Download the dataset CSV](" +
      collectionUrl(file) +
      ")",
    tags: ["dataset"],
  };
}

export async function listDatasets() {
  const imported = await import("./public-datasets")
    .then((store) => store.publicMetadata())
    .catch(() => []);
  const available = new Map(imported.map((row) => [row.file, row]));
  const published = collections.flatMap(({ file }) => {
    const row = available.get(file);
    return row
      ? [
          {
            ...publicMetadata(file, row),
            rows: row.profile.observationCount,
            columns: columnsFor(row.profile),
            ...(row.profile.format === "table" && {
              format: row.profile.format,
              task: row.profile.task,
              coverage: row.profile.coverage,
            }),
          },
        ]
      : [];
  });
  return {
    datasets: published,
    ...(published.length < collections.length
      ? { warning: "Some public datasets are currently unavailable." }
      : {}),
  };
}

export async function loadDataset(file: string, question = "") {
  const item = collectionFor(file);
  if (!item) return null;
  if (item.format === "table") {
    const table = await datasetTable(file, 0);
    if (!table) return null;
    return {
      ...table,
      format: "table" as const,
      rows: table.total,
      sample: table.rows.map((row) =>
        Object.fromEntries(table.columns.map((name, i) => [name, row[i]])),
      ),
    };
  }
  const namedObservations: Record<string, (number | string)[][]> = {};
  const { publicSnapshot } = await import("./public-datasets");
  const data = await publicSnapshot(file);
  if (!data) return null;
  const { metric, entities, stats, observationCount } = data.profile;
  const places = namedEntities(question, entities);
  if (
    item.geography === "region" &&
    data.series.World &&
    (!places.length || /\bglobal(?:ly)?\b/i.test(question)) &&
    !places.includes("World")
  ) {
    places.push("World");
  }
  for (const entity of places) {
    const { points, statusByYear } = data.series[entity];
    namedObservations[entity] = points.map(([year, value]) => [
      year,
      Number(value),
      ...(statusByYear ? [statusByYear[year] ?? ""] : []),
    ]);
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
    format: "series" as const,
    columns: columnsFor(data.profile),
    rows: observationCount,
    sample,
    stats: { [metric]: stats },
    namedObservations,
  };
}

export async function datasetTable(file: string, offset: number) {
  const { benchmarkRows } = await import("./public-datasets");
  const data = await benchmarkRows(file, offset);
  if (!data) return null;
  const {
    coverage,
    task,
    columns,
    targetColumns,
    classLabels,
    observationCount,
  } = data.profile;
  return {
    ...publicMetadata(file, data),
    format: "table" as const,
    coverage,
    task,
    columns,
    targetColumns,
    classLabels,
    rows: data.rows,
    offset,
    total: observationCount,
  };
}

export async function datasetSlice(file: string, requestedEntity?: string) {
  const item = collectionFor(file);
  if (!item) throw new Error("Unknown dataset.");
  const { publicCountry } = await import("./public-datasets");
  const data = await publicCountry(file, requestedEntity || "Nigeria");
  if (!data) throw new Error("This dataset has not been imported.");
  const { entities, metric, observationCount } = data.profile;
  const entity = chooseEntity(entities, requestedEntity);
  return {
    ...publicMetadata(file, data),
    entities,
    entity,
    dataUrl: data.profile.entityDataUrls?.[entity] ?? data.profile.dataUrl,
    metrics: [metric],
    hasObservationStatus: data.profile.hasObservationStatus ?? false,
    total: observationCount,
    rows: data.series.points.map(([year, value]) => ({
      year,
      values: [Number(value)],
      rawValues: [value],
      status: data.series.statusByYear?.[year],
    })),
  };
}

export async function datasetCsv(item: Collection) {
  if (item.format === "table") {
    const { benchmarkRows } = await import("./public-datasets");
    const data = await benchmarkRows(item.file, "all");
    return data
      ? Papa.unparse({ fields: data.profile.columns, data: data.rows })
      : null;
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
