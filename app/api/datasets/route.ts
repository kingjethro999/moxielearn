import {
  listDatasets,
  loadDataset,
  datasetSlice,
  datasetCsv,
} from "@/lib/datasets";
import { collectionFor } from "@/lib/collections";

const missing = () =>
  Response.json({ error: "Dataset not found." }, { status: 404 });
const unavailable = () =>
  Response.json(
    { error: "This dataset is currently unavailable. Please try again later." },
    { status: 503 },
  );

export async function GET(req: Request) {
  const search = new URL(req.url).searchParams;
  const file = search.get("file");
  if (!file) return Response.json(await listDatasets());
  const item = collectionFor(file);
  if (!item) return missing();
  try {
    if (search.get("format") === "csv") {
      const csv = await datasetCsv(item);
      return csv === null
        ? unavailable()
        : new Response(csv, {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": 'attachment; filename="' + item.file + '"',
            },
          });
    }
    const data = await datasetSlice(file, search.get("entity") ?? undefined);
    return Response.json(data);
  } catch {
    return unavailable();
  }
}

export async function POST(req: Request) {
  const input = await req.json().catch(() => null);
  if (!input || typeof input.file !== "string")
    return Response.json({ error: "Select a dataset." }, { status: 400 });
  if (!collectionFor(input.file)) return missing();
  try {
    const dataset = await loadDataset(input.file);
    return dataset ? Response.json({ dataset }) : unavailable();
  } catch {
    return unavailable();
  }
}
