"use client";
import { useEffect, useState } from "react";
import { ArrowRight, BookmarkPlus, Check, Download } from "lucide-react";
import { collections, collectionFor } from "@/lib/collections";
import { message, request } from "@/lib/client";

type Slice = {
  file: string;
  entities: string[];
  entity: string;
  metrics: string[];
  rows: { year: number; values: (number | null)[] }[];
  total: number;
};
const fmt = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
export function Explorer({
  file: fixed,
  workspaceId,
  onStart,
}: {
  file?: string;
  workspaceId?: string;
  onStart?: (file: string) => void;
}) {
  const [file, setFile] = useState<string>(fixed || collections[0].file),
    [entity, setEntity] = useState("Nigeria"),
    [metric, setMetric] = useState(0);
  const [data, setData] = useState<Slice | null>(null),
    [error, setError] = useState(""),
    [refresh, setRefresh] = useState(0),
    [save, setSave] = useState<"idle" | "busy" | "saved">("idle"),
    [saveError, setSaveError] = useState("");
  const item = collectionFor(file)!;
  useEffect(() => {
    let active = true;
    request<Slice>("/api/datasets?" + new URLSearchParams({ file, entity }))
      .then((d) => {
        if (active) {
          setData(d);
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [file, entity, refresh]);
  const points = (data?.rows ?? [])
    .map((row) => ({ year: row.year, value: row.values[metric] }))
    .filter(
      (v): v is { year: number; value: number } => typeof v.value === "number",
    );
  const last = points.at(-1),
    first = points[0],
    max = Math.max(...points.map((x) => x.value), 1);
  const label = data?.metrics[metric] ?? "";
  const observation =
    last && data
      ? data.entity +
        " reported " +
        fmt.format(last.value) +
        " " +
        item.unit.toLowerCase() +
        " in " +
        last.year +
        " for “" +
        label +
        "”."
      : "";
  function reset() {
    setSave("idle");
    setSaveError("");
  }
  return (
    <section className="explorer">
      {!fixed && (
        <div className="collection-tabs" aria-label="Choose dataset">
          {collections.map((c) => (
            <button
              key={c.file}
              aria-pressed={file === c.file}
              onClick={() => {
                if (file === c.file) return;
                setFile(c.file);
                setEntity("Nigeria");
                setMetric(0);
                setData(null);
                setError("");
                reset();
              }}
            >
              {c.field}
            </button>
          ))}
        </div>
      )}
      <div className="section-head">
        <div>
          <h2>{item.title}</h2>
          <p>{item.description}</p>
        </div>
      </div>
      {error ? (
        <p role="alert" className="error">
          {error}{" "}
          <button className="link" onClick={() => setRefresh(refresh + 1)}>
            Retry
          </button>
        </p>
      ) : !data ? (
        <p role="status">Reading the dataset…</p>
      ) : (
        <>
          <div className="form-pair">
            <label>
              Country or region
              <select
                aria-label="Country or region"
                value={data.entity}
                onChange={(e) => {
                  setEntity(e.target.value);
                  reset();
                }}
              >
                {data.entities.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Indicator
              <select
                aria-label="Indicator"
                value={metric}
                onChange={(e) => {
                  setMetric(Number(e.target.value));
                  reset();
                }}
              >
                {data.metrics.map((x, i) => (
                  <option key={x} value={i}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <figure className="data-figure">
            <figcaption>
              <strong>{data.entity}</strong>
              <span className="mono">
                {first ? first.year + " – " + last!.year : "No observations"}
              </span>
            </figcaption>
            {last ? (
              <>
                <div className="data-bars" aria-hidden>
                  {points.map((p) => (
                    <div
                      key={p.year}
                      title={p.year + " · " + fmt.format(p.value)}
                      style={{
                        height: Math.max((p.value / max) * 100, 1) + "%",
                      }}
                    />
                  ))}
                </div>
                <p>{observation}</p>
              </>
            ) : (
              <p>
                This indicator has no reported values for this place. Choose
                another indicator or country.
              </p>
            )}
          </figure>
          <details className="table-detail">
            <summary>View reported values ({points.length})</summary>
            <div>
              <table>
                <caption>
                  {data.entity} · {label}
                </caption>
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>{item.unit}</th>
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => (
                    <tr key={p.year}>
                      <td>{p.year}</td>
                      <td>{fmt.format(p.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <div className="evidence-actions">
            <a
              href={
                "/datasets/Education%20Track-20261129T001924Z-1-001/Education%20Track/" +
                file
              }
              download
              className="small-action"
            >
              <Download size={15} />
              Source CSV
            </a>
            {workspaceId && last && (
              <button
                disabled={save !== "idle"}
                className="small-action"
                onClick={async () => {
                  setSave("busy");
                  setSaveError("");
                  try {
                    await request(
                      "/api/workspaces/" + workspaceId + "/notes",
                      "POST",
                      {
                        title: data.entity + " · " + item.field,
                        content:
                          observation +
                          "\n\nSource: 10alytics Education Track, " +
                          file +
                          ". Blanks are missing observations.",
                        tags: ["dataset"],
                      },
                    );
                    setSave("saved");
                  } catch (e) {
                    setSaveError(message(e));
                    setSave("idle");
                  }
                }}
              >
                {save === "saved" ? (
                  <Check size={15} />
                ) : (
                  <BookmarkPlus size={15} />
                )}{" "}
                {save === "saved"
                  ? "Saved to notes"
                  : save === "busy"
                    ? "Saving…"
                    : "Save observation"}
              </button>
            )}
            {onStart && (
              <button className="action primary" onClick={() => onStart(file)}>
                Start a project <ArrowRight size={15} />
              </button>
            )}
          </div>
          {saveError && (
            <p role="alert" className="error">
              {saveError}
            </p>
          )}
          <p className="data-foot">
            10alytics Education Track · {data.total.toLocaleString()} rows in
            the source file. Blank cells are omitted.
          </p>
        </>
      )}
    </section>
  );
}
