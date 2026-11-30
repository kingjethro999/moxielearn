export type DirectoryEntry = {
  file: string;
  title: string;
  category: string;
  type: string;
  publisher: string;
  organization: string;
  indicator: string;
  firstYear: number | null;
  lastYear: number | null;
  coverage?: string;
  rows: number;
};

export const pageSize = 15;
export const sortOptions = [
  { value: "name-asc", label: "Name (A-Z)" },
  { value: "name-desc", label: "Name (Z-A)" },
  { value: "type", label: "Measurement type" },
  { value: "subject", label: "Subject" },
  { value: "publisher", label: "Publisher" },
  { value: "newest", label: "Latest year of coverage" },
  { value: "oldest", label: "Earliest year of coverage" },
  { value: "most-rows", label: "Most observations" },
  { value: "fewest-rows", label: "Fewest observations" },
];

// Every public download is a CSV. The unit distinguishes what its numbers mean.
export function measurementType(unit: string) {
  if (unit.startsWith("%")) return "Percentage";
  if (unit.startsWith("index")) return "Index";
  if (
    [
      "passengers",
      "departures",
      "arrivals",
      "people",
      "articles",
      "applications",
    ].includes(unit)
  )
    return "Count";
  if (unit === "Years") return "Duration";
  if (
    unit === "constant 2015 US dollars" ||
    unit === "constant 2021 international dollars per worker"
  )
    return "Monetary value";
  if (
    /^(?:researchers|subscriptions|deaths|physicians|beds|births|people|ATMs|dependants|registrations|branches|pupils) per |^per 1,000 people$/.test(
      unit,
    )
  )
    return "Rate or ratio";
  if (
    /^(?:kg|µg\/m³|m³|MJ|km²|route-km|tonnes|TEU|°C|ppm|ppb|ppt)(?:\s|$)/u.test(
      unit,
    )
  )
    return "Physical measurement";
  return "Other measure";
}

const byText = new Intl.Collator("en", { sensitivity: "base", numeric: true })
  .compare;

function searchText(text: string) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

export function directoryPage(
  items: DirectoryEntry[],
  params: Pick<URLSearchParams, "get">,
) {
  const query = params.get("q") ?? "";
  const terms = searchText(query).trim().split(/\s+/).filter(Boolean);
  const choices = (field: "category" | "type" | "publisher") =>
    [...new Set(items.map((item) => item[field]))].sort(byText);
  const subjects = choices("category"),
    types = choices("type"),
    publishers = choices("publisher");
  const selected = (key: string, values: string[]) => {
    const value = params.get(key) ?? "";
    return values.includes(value) ? value : "";
  };
  const subject = selected("subject", subjects),
    type = selected("type", types),
    publisher = selected("publisher", publishers);
  const sort =
    selected(
      "sort",
      sortOptions.map((option) => option.value),
    ) || "name-asc";
  const matched = items.filter((d) => {
    if (
      (subject && d.category !== subject) ||
      (type && d.type !== type) ||
      (publisher && d.publisher !== publisher)
    )
      return false;
    const fields = searchText(
      [
        d.title,
        d.category,
        d.type,
        d.publisher,
        d.organization,
        d.indicator,
        d.category === "AI, ML & LLMs"
          ? "artificial intelligence machine learning AI/ML"
          : "",
        d.publisher === "Hugging Face"
          ? "large language models natural language processing NLP"
          : "",
      ].join(" "),
    );
    return terms.every((term) => fields.includes(term));
  });
  matched.sort((a, b) => {
    let order = 0;
    switch (sort) {
      case "name-desc":
        order = byText(b.title, a.title);
        break;
      case "type":
        order = byText(a.type, b.type);
        break;
      case "subject":
        order = byText(a.category, b.category);
        break;
      case "publisher":
        order = byText(a.publisher, b.publisher);
        break;
      case "newest":
        order = (b.lastYear ?? -1) - (a.lastYear ?? -1);
        break;
      case "oldest":
        order = (a.firstYear ?? Infinity) - (b.firstYear ?? Infinity);
        break;
      case "most-rows":
        order = b.rows - a.rows;
        break;
      case "fewest-rows":
        order = a.rows - b.rows;
        break;
    }
    return order || byText(a.title, b.title) || byText(a.file, b.file);
  });
  const pages = Math.max(1, Math.ceil(matched.length / pageSize));
  const rawPage = params.get("page") ?? "";
  const page = /^\d+$/.test(rawPage)
    ? Math.max(1, Math.min(pages, Number(rawPage)))
    : 1;
  const offset = (page - 1) * pageSize;
  return {
    query,
    subject,
    type,
    publisher,
    sort,
    subjects,
    types,
    publishers,
    page,
    pages,
    offset,
    total: matched.length,
    rows: matched.slice(offset, offset + pageSize),
  };
}
