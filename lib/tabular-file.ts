import Papa from "papaparse";
import { MAX_SOURCE_TEXT } from "./source-files";

export interface TablePreview {
  columns: string[];
  rows: string[][];
  totalRows: number;
  totalColumns: number;
}

export function summarizeTable(text: string, tsv: boolean) {
  let headers: string[] | undefined;
  const preview: TablePreview = {
    columns: [],
    rows: [],
    totalRows: 0,
    totalColumns: 0,
  };
  const sample: string[] = [];
  let size = 0;
  let invalid = false;
  Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    delimiter: tsv ? "\t" : "",
    skipEmptyLines: "greedy",
    step(row, parser) {
      if (row.errors.some((error) => error.type === "Quotes")) {
        invalid = true;
        parser.abort();
        return;
      }
      if (!headers) {
        headers = row.data
          .slice(0, 48)
          .map((name, i) => name.trim().slice(0, 160) || "Column " + (i + 1));
        preview.totalColumns = row.data.length;
        preview.columns = headers.slice(0, 12);
        return;
      }
      preview.totalRows++;
      if (preview.rows.length < 8)
        preview.rows.push(
          preview.columns.map((_, i) => (row.data[i] ?? "").slice(0, 180)),
        );
      if (sample.length >= 200 || size >= MAX_SOURCE_TEXT - 10000) return;
      const line = JSON.stringify(
        row.data.slice(0, headers.length).map((v) => v.slice(0, 500)),
      );
      if (size + line.length <= MAX_SOURCE_TEXT - 10000) {
        sample.push(line);
        size += line.length + 1;
      }
    },
  });
  if (invalid || !headers || !preview.totalRows)
    throw Error(
      "Choose a CSV or TSV with a header and at least one well-formed data row.",
    );
  const content = [
    preview.totalRows + " data rows, " + preview.totalColumns + " columns.",
    "Columns in preview: " + JSON.stringify(headers),
    "Sample of " + sample.length + " rows, in column order:",
    ...sample,
  ].join("\n");
  return { preview, content };
}
