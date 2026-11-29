import indicators from "./public-indicators.json";
import atmosphere from "./atmosphere-datasets.json";
import eurostat from "./eurostat-datasets.json";
import security from "./security-indicators.json";
import benchmarks from "./benchmark-datasets.json";
import protocols from "./protocol-datasets.json";

export interface Collection {
  file: string;
  title: string;
  unit: string;
  category: string;
  field: string;
  question: string;
  description: string;
  indicator: string;
  kind: "public";
  publisher: string;
  sourceUrl: string;
  geography?: "economy" | "country" | "region";
  format?: "table";
  task?: string;
}

export const collections: Collection[] = [
  ...indicators.map((entry) => ({
    ...entry,
    kind: "public" as const,
    geography: "economy" as const,
    field: entry.category,
    publisher: "World Bank Group",
    sourceUrl:
      "https://databank.worldbank.org/metadataglossary/world-development-indicators/series/" +
      entry.indicator,
  })),
  ...atmosphere.map((entry) => ({
    ...entry,
    kind: "public" as const,
    geography: "region" as const,
    field: entry.category,
  })),
  ...[...eurostat, ...security].map((entry) => ({
    ...entry,
    kind: "public" as const,
    geography: "country" as const,
    field: entry.category,
    publisher: "Eurostat",
    sourceUrl:
      "https://ec.europa.eu/eurostat/databrowser/view/" +
      ("table" in entry ? entry.table : entry.indicator) +
      "/default/table?lang=en",
  })),
  ...benchmarks.map((entry) => ({
    ...entry,
    kind: "public" as const,
    format: "table" as const,
    unit: "examples",
    field: entry.title,
    question: entry.description,
    publisher: entry.uciId ? "UCI Machine Learning Repository" : "Hugging Face",
    sourceUrl: entry.uciId
      ? "https://archive.ics.uci.edu/dataset/" + entry.uciId
      : "https://huggingface.co/datasets/" + entry.repository,
  })),
  ...protocols.map((entry) => ({
    ...entry,
    kind: "public" as const,
    format: "table" as const,
    publisher: "IANA",
    unit: "entries",
    field: entry.title,
    question: entry.description,
  })),
];
export const categories = [
  "Research project",
  "Assignment",
  "Thesis",
  "Personal learning",
  "Data analysis",
  "Team project",
];
export function collectionFor(file?: string | null) {
  return collections.find((item) => item.file === file);
}

export function collectionUrl(file: string) {
  return "/api/datasets?" + new URLSearchParams({ file, format: "csv" });
}

export interface ObservationSelection {
  file: string;
  entity: string;
  indicator: string;
  year: number;
}
