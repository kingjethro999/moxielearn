import { listDatasets, loadDataset, datasetSlice } from "@/lib/datasets";
import { collectionFor } from "@/lib/collections";
export async function GET(req: Request) {
  const search = new URL(req.url).searchParams;
  const file = search.get("file");
  if (!file) return Response.json({ datasets: await listDatasets() });
  if (!collectionFor(file))
    return Response.json({ error: "Dataset not found." }, { status: 404 });
  return Response.json(
    await datasetSlice(file, search.get("entity") ?? undefined),
  );
}
export async function POST(req: Request) {
  const { file } = await req.json();
  const dataset = await loadDataset(file);
  return dataset
    ? Response.json({ dataset })
    : Response.json({ error: "Dataset not found." }, { status: 404 });
}
