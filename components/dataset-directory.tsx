"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, Search } from "lucide-react";
import { collectionUrl } from "@/lib/collections";
import { notify } from "./feedback";
import { SearchSelect } from "./search-select";

type DatasetEntry = {
  file: string;
  title: string;
  category: string;
  publisher: string;
  organization: string;
  indicator: string;
  firstYear: number;
  lastYear: number;
  rows: number;
};
const count = new Intl.NumberFormat("en");

export function DatasetDirectory({ items }: { items: DatasetEntry[] }) {
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const subjects = [...new Set(items.map((item) => item.category))].sort();
  const terms = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const visible = items.filter((d) => {
    if (subject && d.category !== subject) return false;
    const fields = [
      d.title,
      d.category,
      d.publisher,
      d.organization,
      d.indicator,
    ]
      .join(" ")
      .toLocaleLowerCase();
    return terms.every((term) => fields.includes(term));
  });
  return (
    <section className="dataset-directory" aria-label="Dataset catalog">
      <div className="library-tools">
        <label className="library-search">
          <Search size={17} aria-hidden />
          <input
            type="search"
            aria-label="Search datasets"
            placeholder="Search datasets, publishers or codes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <SearchSelect
          className="library-subject"
          label="Subject"
          value={subject}
          options={[
            { value: "", label: "All subjects" },
            ...subjects.map((name) => ({ value: name, label: name })),
          ]}
          onChange={setSubject}
        />
        <output aria-live="polite">
          {terms.length || subject
            ? visible.length + " of " + items.length
            : items.length}{" "}
          datasets
        </output>
      </div>
      {visible.length ? (
        <table>
          <caption className="sr-only">
            Available datasets, coverage and CSV downloads
          </caption>
          <thead>
            <tr>
              <th scope="col">Dataset</th>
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
            {visible.map((d) => (
              <tr key={d.file}>
                <th scope="row">
                  <Link
                    href={{ pathname: "/datasets", query: { file: d.file } }}
                  >
                    {d.title}
                  </Link>
                  <small>
                    {d.category} · {d.publisher}
                  </small>
                </th>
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
            ))}
          </tbody>
        </table>
      ) : (
        <p className="library-empty">
          No datasets match your search.{" "}
          <button
            type="button"
            className="link"
            onClick={() => {
              setQuery("");
              setSubject("");
            }}
          >
            {subject ? "Clear filters" : "Clear search"}
          </button>
        </p>
      )}
    </section>
  );
}
