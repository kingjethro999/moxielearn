import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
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
    "Explore published observations by place and year, read the sources and download data for your research.",
};

type Query = Promise<{ file?: string | string[] }>;

async function Collection({ query }: { query: Query }) {
  const { file } = await query;
  const item = typeof file === "string" ? collectionFor(file) : undefined;
  if (file !== undefined && !item) notFound();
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
        Follow a topic from the original measurement to your notebook. Explore
        World Bank indicators, NASA temperature records and NOAA atmospheric
        concentrations.
      </p>
      {warning && <p role="status">{warning}</p>}
      <DatasetDirectory
        items={datasets.map((d) => ({
          file: d.file,
          title: d.title,
          category: d.category,
          publisher: d.publisher,
          organization: d.sourceOrganization ?? "",
          indicator: d.indicator,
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
