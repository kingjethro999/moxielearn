import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Brand } from "@/components/brand";
import { DatasetDirectory } from "@/components/dataset-directory";
import { Explorer } from "@/components/explorer";
import { ListSkeleton } from "@/components/skeletons";
import { collectionFor } from "@/lib/collections";
import { listDatasets } from "@/lib/datasets";
import "./library.css";

export const metadata = {
  title: "Public datasets",
  description:
    "Explore country-year observations, inspect the published values and download data for your research.",
};

type Query = Promise<{ file?: string | string[] }>;

async function Collection({ query }: { query: Query }) {
  const { file } = await query;
  const item = typeof file === "string" ? collectionFor(file) : undefined;
  if (item) {
    return (
      <>
        <Link className="library-back" href="/datasets">
          <ArrowLeft size={15} /> All datasets
        </Link>
        <Explorer key={item.file} file={item.file} publicView />
      </>
    );
  }
  const { datasets, warning } = await listDatasets();
  return (
    <>
      <h1>
        Public <em>datasets.</em>
      </h1>
      <p className="library-intro">
        Explore the four Education Track files and the World Bank collection.
        Open a series to read its definition, check a country and year, or take
        an observation into a project.
      </p>
      {file && (
        <p role="status">
          That dataset is unavailable. Browse the collection below.
        </p>
      )}
      {warning && <p role="status">{warning}</p>}
      <DatasetDirectory
        items={datasets.map((d) => ({
          file: d.file,
          title: d.title,
          category: d.category,
          publisher: d.publisher,
          organization: d.sourceOrganization ?? "",
          firstYear: d.firstYear,
          lastYear: d.lastYear,
          rows: d.rows,
        }))}
      />
    </>
  );
}

export default function DatasetsPage({
  searchParams,
}: {
  searchParams: Query;
}) {
  return (
    <div className="public-page">
      <a className="skip" href="#library">
        Skip to datasets
      </a>
      <header className="site-head">
        <Brand />
        <Link className="small-action" href="/auth">
          Open notebook <ArrowRight size={14} />
        </Link>
      </header>
      <main id="library" className="public-library">
        <Suspense
          fallback={
            <ListSkeleton label="Opening the data collection…" rows={6} />
          }
        >
          <Collection query={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
