"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { collectionUrl } from "@/lib/collections";
import {
  directoryPage,
  sortOptions,
  type DirectoryEntry,
} from "@/lib/dataset-directory";
import { notify } from "./feedback";
import { SearchSelect } from "./search-select";

const count = new Intl.NumberFormat("en");
function facetOptions(label: string, names: string[]) {
  return [
    { value: "", label },
    ...names.map((name) => ({ value: name, label: name })),
  ];
}
function directoryUrl(params: URLSearchParams) {
  const query = params.toString();
  return query ? "/datasets?" + query : "/datasets";
}

export function DatasetDirectory({ items }: { items: DirectoryEntry[] }) {
  const params = useSearchParams();
  const view = directoryPage(items, params);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const activeFacets = [view.subject, view.type, view.publisher].filter(
    Boolean,
  ).length;
  const input = useRef<HTMLInputElement>(null);
  const resultHeader = useRef<HTMLDivElement>(null);
  const filtered = Boolean(
    view.query.trim() || view.subject || view.type || view.publisher,
  );
  const rawPage = params.get("page");
  const canonicalPage = view.page === 1 ? null : String(view.page);

  useEffect(() => {
    // Back, Forward and clearing a filter also update the search field.
    const current = new URLSearchParams(window.location.search);
    if (input.current) input.current.value = current.get("q") ?? "";
  }, [view.query]);

  useEffect(() => {
    if (rawPage === null || rawPage === canonicalPage) return;
    const current = new URLSearchParams(window.location.search);
    if (current.toString() !== params.toString()) return;
    if (canonicalPage) current.set("page", canonicalPage);
    else current.delete("page");
    window.history.replaceState(null, "", directoryUrl(current));
  }, [rawPage, canonicalPage, params]);

  function update(changes: Record<string, string>, replace = false) {
    const current = new URLSearchParams(window.location.search);
    current.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (
        value &&
        !(key === "sort" && value === "name-asc") &&
        !(key === "page" && value === "1")
      ) {
        current.set(key, value);
      } else current.delete(key);
    }
    const url = directoryUrl(current);
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }
  function goToPage(page: number) {
    if (page === view.page) return;
    update({ page: String(page) });
    resultHeader.current?.focus({ preventScroll: true });
    resultHeader.current?.scrollIntoView({ block: "start" });
  }
  function clearFilters() {
    update({ q: "", subject: "", type: "", publisher: "" });
    input.current?.focus();
  }

  return (
    <section className="dataset-directory" aria-label="Dataset catalog">
      <div className="library-tools">
        <label className="library-search-field">
          <span>Search datasets</span>
          <span className="library-search">
            <Search size={17} aria-hidden />
            <input
              ref={input}
              type="search"
              aria-label="Search datasets"
              placeholder="Name, topic or indicator code"
              defaultValue={view.query}
              onChange={(event) => update({ q: event.target.value }, true)}
            />
          </span>
        </label>
        <button
          className="small-action library-filter-toggle"
          type="button"
          aria-expanded={filtersOpen}
          aria-controls={filtersId}
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <SlidersHorizontal size={16} aria-hidden /> Filters
          {activeFacets > 0 && " (" + activeFacets + ")"}
        </button>
        <div className="library-facets" id={filtersId} data-open={filtersOpen}>
          <SearchSelect
            label="Subject"
            value={view.subject}
            options={facetOptions("All subjects", view.subjects)}
            onChange={(subject) => update({ subject })}
          />
          <SearchSelect
            label="Type"
            value={view.type}
            options={facetOptions("All types", view.types)}
            onChange={(type) => update({ type })}
          />
          <SearchSelect
            label="Publisher"
            value={view.publisher}
            options={facetOptions("All publishers", view.publishers)}
            onChange={(publisher) => update({ publisher })}
          />
        </div>
      </div>
      <div className="library-result-header" ref={resultHeader} tabIndex={-1}>
        <div className="library-count">
          <output aria-live="polite" aria-atomic="true">
            {view.total
              ? `${view.offset + 1}–${view.offset + view.rows.length} of ${count.format(view.total)} ${view.total === 1 ? "dataset" : "datasets"}`
              : "0 datasets"}
          </output>
          {filtered && (
            <button type="button" className="link" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
        <SearchSelect
          className="library-sort"
          label="Sort by"
          value={view.sort}
          options={sortOptions}
          onChange={(sort) => update({ sort })}
        />
      </div>
      {view.total ? (
        <table>
          <caption className="sr-only">
            Public datasets, measurement types, coverage and CSV downloads
          </caption>
          <thead>
            <tr>
              <th scope="col">Dataset</th>
              <th scope="col" className="library-type">
                Type
              </th>
              <th scope="col">Coverage</th>
              <th scope="col" className="library-rows">
                Rows
              </th>
              <th scope="col">
                <span className="sr-only">Download</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((d) => {
              const detail = new URLSearchParams(params);
              detail.set("file", d.file);
              return (
                <tr key={d.file}>
                  <th scope="row">
                    <Link
                      className="library-record"
                      href={directoryUrl(detail)}
                      aria-label={d.title}
                    >
                      <span>{d.title}</span>
                      <small>
                        {d.category} · {d.publisher}
                      </small>
                    </Link>
                  </th>
                  <td className="library-type">{d.type}</td>
                  <td>
                    {d.firstYear}–{d.lastYear}
                  </td>
                  <td className="library-rows">{count.format(d.rows)}</td>
                  <td>
                    <a
                      className="library-download"
                      href={collectionUrl(d.file)}
                      download
                      aria-label={"Download " + d.title + " CSV"}
                      onClick={() => notify("CSV download requested.", "info")}
                    >
                      <Download size={15} aria-hidden />
                      <span>CSV</span>
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="library-empty">
          {items.length
            ? "No datasets match these filters. Try a broader search or clear the filters."
            : "The public catalog is currently unavailable."}
        </p>
      )}
      {view.pages > 1 && (
        <nav className="library-pagination" aria-label="Dataset pages">
          <button
            type="button"
            className="small-action"
            aria-label="Previous page"
            disabled={view.page === 1}
            onClick={() => goToPage(view.page - 1)}
          >
            <ChevronLeft size={16} aria-hidden /> Previous
          </button>
          <SearchSelect
            className="library-page-jump"
            label="Page"
            value={String(view.page)}
            options={Array.from({ length: view.pages }, (_, i) => ({
              value: String(i + 1),
              label: `Page ${i + 1} of ${view.pages}`,
            }))}
            onChange={(value) => goToPage(Number(value))}
          />
          <button
            type="button"
            className="small-action"
            aria-label="Next page"
            disabled={view.page === view.pages}
            onClick={() => goToPage(view.page + 1)}
          >
            Next <ChevronRight size={16} aria-hidden />
          </button>
        </nav>
      )}
    </section>
  );
}
