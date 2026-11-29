"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
} from "lucide-react";
import { collectionFor, collectionUrl } from "@/lib/collections";
import type { datasetTable } from "@/lib/datasets";
import { message, request } from "@/lib/client";
import { GuestEntry } from "./entry";
import { notify } from "./feedback";
import { ListSkeleton } from "./skeletons";
import "./benchmark-explorer.css";

type TablePage = NonNullable<Awaited<ReturnType<typeof datasetTable>>>;

export function BenchmarkExplorer({
  file,
  publicView,
  workspaceId,
  onStart,
}: {
  file: string;
  publicView?: boolean;
  workspaceId?: string;
  onStart?: (file: string) => void;
}) {
  const item = collectionFor(file)!;
  const [offset, setOffset] = useState(0);
  const [attempt, retry] = useState(0);
  const [data, setData] = useState<TablePage | null>(null);
  const [failure, setFailure] = useState<{
    offset: number;
    attempt: number;
    message: string;
  } | null>(null);
  useEffect(() => {
    let active = true;
    request<TablePage>(
      "/api/datasets?" + new URLSearchParams({ file, offset: String(offset) }),
    )
      .then((page) => {
        if (active) {
          setData(page);
          setFailure(null);
        }
      })
      .catch((err) => {
        if (active) setFailure({ offset, attempt, message: message(err) });
      });
    return () => {
      active = false;
    };
  }, [file, offset, attempt]);
  const error =
    failure?.offset === offset &&
    failure.attempt === attempt &&
    failure.message;
  const pending = data?.offset !== offset && !error;
  const Heading = publicView ? "h1" : "h2";
  return (
    <>
      <div className="section-head">
        <div>
          <Heading>{item.title}</Heading>
          <p>{item.description}</p>
        </div>
      </div>
      {error && (
        <p role="alert" className="quiet-block error">
          {error}{" "}
          <button className="link" onClick={() => retry(attempt + 1)}>
            Retry
          </button>
        </p>
      )}
      {!data && pending && (
        <ListSkeleton label="Loading dataset rows…" rows={4} />
      )}
      {data && (
        <>
          <div className="source-meta">
            <a href={data.sourceUrl} target="_blank" rel="noreferrer">
              {data.publisher} <ArrowUpRight size={13} />
            </a>
            <span>
              {data.task} · {data.coverage}
            </span>
          </div>
          <div
            className="benchmark-rows"
            role="region"
            aria-label="Dataset rows"
            aria-busy={pending}
            tabIndex={0}
          >
            <table>
              <caption className="sr-only">
                {item.title} · {data.coverage}
              </caption>
              <thead>
                <tr>
                  {data.columns.map((name) => (
                    <th scope="col" key={name}>
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, i) => (
                  <tr key={data.offset + i}>
                    {row.map((value, c) => (
                      <td key={c}>
                        {value.length > 220 ? (
                          <details>
                            <summary>{value.slice(0, 150)}…</summary>
                            <p>{value}</p>
                          </details>
                        ) : (
                          value || <span aria-label="Empty cell">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="benchmark-pages">
            <output aria-live="polite">
              {pending
                ? "Loading rows…"
                : `Rows ${(data.offset + 1).toLocaleString()}–${(data.offset + data.rows.length).toLocaleString()} of ${data.total.toLocaleString()}`}
            </output>
            <button
              className="icon-button"
              aria-label="Previous rows"
              disabled={pending || !data.offset}
              onClick={() => setOffset(Math.max(0, data.offset - 8))}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              className="icon-button"
              aria-label="Next rows"
              disabled={pending || data.offset + data.rows.length >= data.total}
              onClick={() => setOffset(data.offset + data.rows.length)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
          <details className="table-detail definition-detail">
            <summary>Source and license</summary>
            <p>{data.definition}</p>
            <p>
              {data.sourceOrganization} · Retrieved{" "}
              {data.retrievedAt.slice(0, 10)}
            </p>
            {!!data.targetColumns?.length && (
              <p>Target columns: {data.targetColumns.join(", ")}</p>
            )}
            {Object.entries(data.classLabels ?? {}).map(([field, labels]) => (
              <p key={field}>
                {field}:{" "}
                {labels.map((label, i) => i + " = " + label).join(", ")}
              </p>
            ))}
            <p>
              <a
                className="link"
                href={data.dataUrl}
                target="_blank"
                rel="noreferrer"
              >
                Original data file
              </a>{" "}
              ·{" "}
              <a
                className="link"
                href={data.licenseUrl}
                target="_blank"
                rel="noreferrer"
              >
                {data.license}
              </a>
            </p>
          </details>
          <div className="evidence-actions">
            <a
              className="small-action"
              href={collectionUrl(file)}
              download
              onClick={() => notify("CSV download requested.", "info")}
            >
              <Download size={15} /> Download CSV
            </a>
            {publicView && (
              <GuestEntry
                primary
                label="Start a project"
                href={"/dashboard?" + new URLSearchParams({ new: file })}
              />
            )}
            {onStart && (
              <button className="action primary" onClick={() => onStart(file)}>
                Start a project <ArrowRight size={15} />
              </button>
            )}
            {workspaceId && (
              <Link
                className="small-action"
                href={"/workspace/" + workspaceId + "?tab=chat"}
              >
                Discuss dataset <ArrowRight size={15} />
              </Link>
            )}
          </div>
        </>
      )}
    </>
  );
}
