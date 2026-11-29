import indicators from "./public-indicators.json";
import atmosphere from "./atmosphere-datasets.json";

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
  geography: "economy" | "region";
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
