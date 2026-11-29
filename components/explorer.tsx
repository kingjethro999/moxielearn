"use client";
import { useEffect, useState } from "react";
import { ArrowRight, BookmarkPlus, Check, Download } from "lucide-react";
import {
  collections,
  collectionFor,
  collectionUrl,
  type ObservationSelection,
} from "@/lib/collections";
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
const fullValue = new Intl.NumberFormat("en", { maximumSignificantDigits: 18 });
export function Explorer({
  file: fixed,
  workspaceId,
  onStart,
}: {
  file?: string;
  workspaceId?: string;
  onStart?: (file: string, observation?: ObservationSelection) => void;
}) {
  const [file, setFile] = useState<string>(fixed || collections[0].file),
    [entity, setEntity] = useState("Nigeria"),
    [metric, setMetric] = useState(0),
    [year, setYear] = useState<number | null>(null);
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
    max = Math.max(...points.map((x) => x.value), 1),
    selected = points.find((p) => p.year === year) ?? last;
  const label = data?.metrics[metric] ?? "";
  const timeGrid =
    first && last
      ? {
          gridTemplateColumns:
            "repeat(" + (last.year - first.year + 1) + ", minmax(0, 1fr))",
        }
      : undefined;
  const selection =
    selected && data
      ? { file, entity: data.entity, indicator: label, year: selected.year }
      : undefined;
  const observation =
    selected && data
      ? data.entity +
        " reported " +
        fmt.format(selected.value) +
        (item.unit === "%" ? "%" : " " + item.unit.toLowerCase()) +
        " in " +
        selected.year +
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
                setYear(null);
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
                disabled={save === "busy"}
                onChange={(e) => {
                  if (e.target.value === data.entity) return;
                  setEntity(e.target.value);
                  setData(null);
                  setYear(null);
                  setError("");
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
                disabled={save === "busy"}
                onChange={(e) => {
                  setMetric(Number(e.target.value));
                  setYear(null);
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
                {first
                  ? "0 to " +
                    fmt.format(max) +
                    (item.unit === "%" ? "%" : " " + item.unit.toLowerCase())
                  : "No observations"}
              </span>
            </figcaption>
            {selected && first && last ? (
              <>
                <div className="data-bars" aria-hidden style={timeGrid}>
                  {points.map((p) => (
                    <div
                      key={p.year}
                      data-selected={selected.year === p.year}
                      title={p.year + " · " + fmt.format(p.value)}
                      style={{
                        gridColumn: p.year - first.year + 1,
                        gridRow: 1,
                        height: (p.value / max) * 100 + "%",
                      }}
                    />
                  ))}
                </div>
                <div
                  className="chart-years"
                  data-dense={last.year - first.year > 7}
                  aria-hidden
                  style={timeGrid}
                >
                  {points
                    .filter(
                      (point) =>
                        last.year - first.year <= 7 ||
                        point === first ||
                        point === last,
                    )
                    .map((point) => (
                      <span
                        key={point.year}
                        style={{ gridColumn: point.year - first.year + 1 }}
                      >
                        {point.year}
                      </span>
                    ))}
                </div>
                <div className="observation-reading">
                  <label>
                    Observation year
                    <select
                      aria-label="Observation year"
                      value={selected.year}
                      disabled={save === "busy"}
                      onChange={(e) => {
                        setYear(Number(e.target.value));
                        reset();
                      }}
                    >
                      {points.map((p) => (
                        <option key={p.year}>{p.year}</option>
                      ))}
                    </select>
                  </label>
                  <p aria-live="polite">{observation}</p>
                </div>
              </>
            ) : (
              <p>
                This indicator has no reported values for this place. Choose
                another indicator or country.
              </p>
            )}
          </figure>
          <details className="table-detail">
            <summary>View source rows ({data.rows.length})</summary>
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
                  {data.rows.map((row) => (
                    <tr
                      key={row.year}
                      aria-current={
                        row.year === selected?.year ? "true" : undefined
                      }
                    >
                      <th scope="row">{row.year}</th>
                      <td>
                        {row.values[metric] === null
                          ? "Not reported"
                          : fullValue.format(row.values[metric]!)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <div className="evidence-actions">
            <a href={collectionUrl(file)} download className="small-action">
              <Download size={15} />
              Source CSV
            </a>
            {workspaceId && selection && (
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
                      { observation: selection },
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
              <button
                className="action primary"
                onClick={() => onStart(file, selection)}
              >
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
            the source file. Gaps in the chart mark years without a reported
            value.
          </p>
        </>
      )}
    </section>
  );
}
