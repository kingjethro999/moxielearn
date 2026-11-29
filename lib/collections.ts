import indicators from "./public-indicators.json";

export interface Collection {
  file: string;
  title: string;
  unit: string;
  category: string;
  field: string;
  question: string;
  description: string;
  kind: "education" | "public";
  publisher: string;
  sourceUrl: string;
}

export const collectionDirectory =
  "datasets/Education Track-20261129T001924Z-1-001/Education Track";

function educationUrl(file: string) {
  return (
    "/" +
    [...collectionDirectory.split("/"), file].map(encodeURIComponent).join("/")
  );
}

const educationFiles = [
  {
    file: "learning_adjusted_years.csv",
    title: "Learning-adjusted schooling",
    unit: "Years",
    field: "Learning quality",
    question: "Where does time in school translate into learning?",
    description:
      "Compare learning-adjusted years of schooling before deciding where learning materials might help.",
  },
  {
    file: "out_of_school_children.csv",
    title: "Children out of school",
    unit: "Children",
    field: "School access",
    question:
      "Where could shared learning materials reach out-of-school children?",
    description:
      "Study reported counts by year and sex. Identify what further evidence a resource decision would need.",
  },
  {
    file: "gender_edu_gap.csv",
    title: "Gender and enrolment",
    unit: "%",
    field: "Gender parity",
    question:
      "Where does the enrolment gap widen between primary and secondary school?",
    description:
      "Compare female and male enrolment indicators at the same level, in the same country and year.",
  },
  {
    file: "basic_edu_share.csv",
    title: "Access to formal education",
    unit: "%",
    field: "Education access",
    question: "How has access to formal education changed across generations?",
    description:
      "Trace the share of people with some formal education and consider how reusable curricula could reach learners.",
  },
];

export const collections: Collection[] = [
  ...educationFiles.map((entry) => ({
    ...entry,
    kind: "education" as const,
    category: "Education",
    publisher: "10alytics Education Track",
    sourceUrl: educationUrl(entry.file),
  })),
  ...indicators.map((entry) => ({
    ...entry,
    kind: "public" as const,
    field: entry.category,
    publisher: "World Bank Group",
    sourceUrl:
      "https://databank.worldbank.org/metadataglossary/world-development-indicators/series/" +
      entry.indicator,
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
  return collectionFor(file)?.kind === "public"
    ? "/api/datasets?" + new URLSearchParams({ file, format: "csv" })
    : educationUrl(file);
}

export interface ObservationSelection {
  file: string;
  entity: string;
  indicator: string;
  year: number;
}
