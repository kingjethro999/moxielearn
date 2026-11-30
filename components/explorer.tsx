"use client";
import { useEffect, useId, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  SlidersHorizontal,
} from "lucide-react";
import {
  collections,
  collectionFor,
  collectionUrl,
  type ObservationSelection,
} from "@/lib/collections";
import { message, request } from "@/lib/client";
import { SearchSelect } from "./search-select";
import { ObservationChart, measurement } from "./observation-chart";
import { notify } from "./feedback";
import { GuestEntry } from "./entry";
import { BenchmarkExplorer } from "./benchmark-explorer";

type Slice = {
  file: string;
  entities: string[];
  entity: string;
  metrics: string[];
  hasObservationStatus?: boolean;
  rows: {
    year: number;
    values: (number | null)[];
    rawValues?: (string | null)[];
    status?: string;
  }[];
  total: number;
  sourceUrl: string;
  dataUrl: string;
  publisher: string;
  unit: string;
  definition: string;
  retrievedAt: string | null;
  license: string | null;
  licenseUrl: string | null;
  sourceOrganization: string | null;
  firstYear: number;
  lastYear: number;
};
const exact = new Intl.NumberFormat("en", { maximumSignificantDigits: 18 });

type ExplorerProps = {
  file?: string;
  workspaceId?: string;
  onStart?: (file: string, observation?: ObservationSelection) => void;
  initialYear?: number;
  publicView?: boolean;
};

export function Explorer({ file: fixed, ...props }: ExplorerProps) {
  const [selected, setSelected] = useState(collections[0].file);
  const item = collectionFor(fixed ?? selected)!;
  return (
    <section className="explorer">
      {!fixed && (
        <SearchSelect
          className="collection-picker"
          label="Choose a dataset"
          value={item.file}
          options={collections.map((c) => ({
            value: c.file,
            label: c.title,
            detail: c.category + " · " + c.publisher,
          }))}
          onChange={setSelected}
        />
      )}
      {item.format === "table" ? (
        <BenchmarkExplorer key={item.file} file={item.file} {...props} />
      ) : (
        <IndicatorExplorer key={item.file} file={item.file} {...props} />
      )}
    </section>
  );
}

function IndicatorExplorer({
  file,
  workspaceId,
  onStart,
  initialYear,
  publicView = false,
}: ExplorerProps & { file: string }) {
  const [entity, setEntity] = useState("Nigeria");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const [metric, setMetric] = useState(0);
  const [year, setYear] = useState<number | null>(initialYear ?? null);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ query: string; data: Slice } | null>(
    null,
  );
  const [failure, setFailure] = useState({ query: "", text: "" });
  const [save, setSave] = useState<"idle" | "busy" | "saved">("idle");
  const [saveError, setSaveError] = useState("");
  const query = new URLSearchParams({ file, entity }).toString();
  const item = collectionFor(file)!;
  useEffect(() => {
    let current = true;
    request<Slice>("/api/datasets?" + query)
      .then((data) => {
        if (current) setResult({ query, data });
      })
      .catch((e) => {
        if (current) setFailure({ query, text: message(e) });
      });
    return () => {
      current = false;
    };
  }, [query, refresh]);
  const data = result?.query === query ? result.data : null;
  const controls = result?.data.file === file ? result.data : null;
  const error = failure.query === query ? failure.text : "";
  const points = (data?.rows ?? []).flatMap((row) => {
    const value = row.values[metric];
    return value == null
      ? []
      : [
          {
            year: row.year,
            value,
            raw: row.rawValues?.[metric] ?? undefined,
            status: row.status,
          },
        ];
  });
  const selected = points.find((p) => p.year === year) ?? points.at(-1);
  const selectedIndex = selected ? points.indexOf(selected) : -1;
  const label = data?.metrics[metric] ?? "";
  const selection =
    selected && data
      ? { file, entity: data.entity, indicator: label, year: selected.year }
      : undefined;
  const Heading = publicView ? "h1" : "h2";
  function reset() {
    setSave("idle");
    setSaveError("");
    setFailure({ query: "", text: "" });
  }
  function selectYear(y: number) {
    if (save === "busy") return;
    setYear(y);
    reset();
  }
  return (
    <>
      <div className="section-head">
        <div>
          <Heading>{item.title}</Heading>
          <p>{item.description}</p>
          {data && (
            <div className="source-meta">
              <a href={data.sourceUrl} target="_blank" rel="noreferrer">
                {data.publisher}
                <ArrowUpRight size={13} />
              </a>
              <span>
                {item.geography === "region"
                  ? data.entities.length === 1
                    ? "Global series"
                    : data.entities.length + " regions"
                  : data.entities.length +
                    (item.geography === "country"
                      ? " countries"
                      : " economies")}{" "}
                · {data.firstYear}-{data.lastYear}
              </span>
              {data.retrievedAt && (
                <span>
                  Retrieved{" "}
                  {new Intl.DateTimeFormat("en", {
                    dateStyle: "medium",
                    timeZone: "UTC",
                  }).format(new Date(data.retrievedAt))}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      {controls && (
        <div className="chart-filters">
          <button
            type="button"
            className="chart-filter-toggle"
            aria-expanded={filtersOpen}
            aria-controls={filtersId}
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            <SlidersHorizontal size={16} aria-hidden /> Chart filters{" "}
            <ChevronDown size={16} aria-hidden />
          </button>
          <div className="form-pair" id={filtersId} data-open={filtersOpen}>
            <SearchSelect
              label={
                item.geography === "region"
                  ? "Observing region"
                  : "Country or region"
              }
              value={data?.entity ?? entity}
              disabled={save === "busy"}
              options={controls.entities.map((name) => ({
                value: name,
                label: name,
              }))}
              onChange={(v) => {
                setEntity(v);
                setYear(null);
                reset();
              }}
            />
            <SearchSelect
              label="Indicator"
              value={String(metric)}
              disabled={save === "busy"}
              options={controls.metrics.map((name, i) => ({
                value: String(i),
                label: name,
              }))}
              onChange={(v) => {
                setMetric(Number(v));
                setYear(null);
                reset();
              }}
            />
          </div>
        </div>
      )}
      {error ? (
        <div className="quiet-block error" role="alert">
          {error}{" "}
          <button
            className="link"
            onClick={() => {
              reset();
              setRefresh((v) => v + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : !data ? (
        <div className="chart-placeholder" role="status">
          <span className="sr-only">Reading observations…</span>
        </div>
      ) : (
        <>
          <figure className="data-figure">
            <figcaption>
              <strong>{data.entity}</strong>
              <span className="mono">
                {points.length
                  ? points[0].year +
                    "-" +
                    points.at(-1)!.year +
                    " · " +
                    item.unit
                  : "No observations"}
              </span>
            </figcaption>
            {selected ? (
              <>
                <ObservationChart
                  key={query + metric}
                  points={points}
                  entity={data.entity}
                  metric={label}
                  unit={item.unit}
                  selectedYear={selected.year}
                  onSelect={selectYear}
                />
                <div className="observation-reading">
                  <div className="year-controls">
                    <SearchSelect
                      label="Observation year"
                      value={String(selected.year)}
                      disabled={save === "busy"}
                      options={points.map((p) => ({
                        value: String(p.year),
                        label: String(p.year),
                      }))}
                      onChange={(v) => selectYear(Number(v))}
                    />
                    <div
                      className="year-stepper"
                      role="group"
                      aria-label="Step through observations"
                    >
                      <button
                        className="icon-button"
                        type="button"
                        aria-label="Previous observation"
                        disabled={save === "busy" || selectedIndex === 0}
                        onClick={() =>
                          selectYear(points[selectedIndex - 1].year)
                        }
                      >
                        <ChevronLeft size={17} aria-hidden />
                      </button>
                      <button
                        className="icon-button"
                        type="button"
                        aria-label="Next observation"
                        disabled={
                          save === "busy" || selectedIndex === points.length - 1
                        }
                        onClick={() =>
                          selectYear(points[selectedIndex + 1].year)
                        }
                      >
                        <ChevronRight size={17} aria-hidden />
                      </button>
                    </div>
                  </div>
                  <p aria-live="polite">
                    {data.entity}
                    {item.geography === "region" ? " · " : " reported "}
                    <strong>
                      {measurement(selected.value, item.unit)}
                    </strong> in {selected.year} for “{label}”.
                    {selected.status &&
                      " Publisher status: " + selected.status + "."}
                  </p>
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
                    {data.hasObservationStatus && <th>Publisher status</th>}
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
                        {row.values[metric] == null
                          ? "Not reported"
                          : (row.rawValues?.[metric] ??
                            exact.format(row.values[metric]))}
                      </td>
                      {data.hasObservationStatus && <td>{row.status ?? ""}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          {data.definition && (
            <details className="table-detail definition-detail">
              <summary>How this indicator is measured</summary>
              <p>{data.definition}</p>
              {data.sourceOrganization && (
                <p>Reported by {data.sourceOrganization}</p>
              )}
              {data.dataUrl && (
                <p>
                  <a
                    className="link"
                    href={data.dataUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Publisher data file
                  </a>
                </p>
              )}
              {data.licenseUrl && (
                <p>
                  <a
                    className="link"
                    href={data.licenseUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {data.license || "Dataset license"}
                  </a>
                </p>
              )}
            </details>
          )}
          <div className="evidence-actions">
            <a
              href={collectionUrl(file)}
              download
              className="small-action"
              onClick={() => notify("CSV download requested.", "info")}
            >
              <Download size={15} /> Source CSV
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
                    notify("Observation saved to field notes.");
                  } catch (e) {
                    setSaveError(message(e));
                    setSave("idle");
                    notify(message(e), "error");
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
            {publicView && (
              <GuestEntry
                primary
                label="Start a project"
                href={
                  "/dashboard?" +
                  new URLSearchParams({
                    new: file,
                    ...(selection && {
                      entity: selection.entity,
                      indicator: selection.indicator,
                      year: String(selection.year),
                    }),
                  })
                }
              />
            )}
          </div>
          {saveError && (
            <p role="alert" className="error">
              {saveError}
            </p>
          )}
          <p className="data-foot">
            {data.total.toLocaleString()} rows in this dataset. Gaps mark years
            without a reported value.
          </p>
        </>
      )}
    </>
  );
}
