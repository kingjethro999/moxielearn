export function projectSourceId(reference?: string | null) {
  return reference?.match(
    /^source:([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i,
  )?.[1];
}

export type SavedDataset = {
  id: string;
  title: string;
  provider: string;
  file: string | null;
  sourceType: string;
};

export type ProjectDatasetList = { saved: SavedDataset[]; available: string[] };
