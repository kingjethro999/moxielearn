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
import { measurementType } from "@/lib/dataset-directory";
import "./library.css";

export const metadata = {
  title: "Public datasets for research and learning",
  description:
    "Browse free public datasets for students, learners and researchers: World Bank education and development indicators, SDG 12 data, AI and machine learning benchmarks, cybersecurity datasets and more. Inspect rows, cite sources and download CSV.",
  keywords: [
    "public datasets",
    "free datasets",
    "research datasets",
    "SDG 12",
    "education data",
    "World Bank indicators",
    "machine learning benchmarks",
    "download CSV",
  ],
  alternates: { canonical: "/datasets" },
};

type Query = Promise<Record<string, string | string[] | undefined>>;

async function Collection({ query }: { query: Query }) {
  const { file, ...filters } = await query;
  const item = typeof file === "string" ? collectionFor(file) : undefined;
  if (file !== undefined && !item) notFound();
  if (item) {
    return (
      <>
        <Link
          className="library-back"
          href={{ pathname: "/datasets", query: filters }}
        >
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
        Explore public indicators,{" "}
        <Link
          className="link"
          href={{ pathname: "/datasets", query: { subject: "AI, ML & LLMs" } }}
        >
          AI and machine learning benchmarks
        </Link>
        , and{" "}
        <Link
          className="link"
          href={{ pathname: "/datasets", query: { subject: "Cybersecurity" } }}
        >
          cybersecurity datasets
        </Link>
        . Inspect the rows, download a CSV or start a project.
      </p>
      {warning && <p role="status">{warning}</p>}
      <DatasetDirectory
        items={datasets.map((d) => ({
          file: d.file,
          title: d.title,
          category: d.category,
          type: d.task ?? measurementType(d.unit),
          coverage: d.coverage,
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
