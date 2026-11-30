"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { collections } from "@/lib/collections";
import { SearchSelect } from "./search-select";

const subjects = [
  ...new Set(collections.map((c) => c.category || c.field)),
].sort();

export function DatasetPicker({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (files: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const picked = useMemo(() => new Set(selected), [selected]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return collections.filter((c) => {
      if (subject && (c.category || c.field) !== subject) return false;
      if (!needle) return true;
      return [c.title, c.category, c.field, c.publisher, c.indicator, c.file]
        .join(" ")
        .toLocaleLowerCase()
        .includes(needle);
    });
  }, [query, subject]);
  const allShown =
    filtered.length > 0 && filtered.every((c) => picked.has(c.file));
  function toggle(file: string) {
    onChange(
      picked.has(file)
        ? selected.filter((f) => f !== file)
        : [...selected, file],
    );
  }
  function toggleShown() {
    onChange(
      allShown
        ? selected.filter((f) => !filtered.some((c) => c.file === f))
        : [...new Set([...selected, ...filtered.map((c) => c.file)])],
    );
  }
  return (
    <div className="dataset-picker">
      <div className="dataset-picker-tools">
        <div className="dataset-picker-search-field">
          <span className="dataset-picker-search-label">Search</span>
          <label className="dataset-picker-search">
            <Search size={15} aria-hidden />
            <input
              type="search"
              aria-label="Search public datasets"
              placeholder="Name, topic or publisher"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        <SearchSelect
          label="Subject"
          value={subject}
          onChange={setSubject}
          options={[
            { value: "", label: "All subjects" },
            ...subjects.map((s) => ({ value: s, label: s })),
          ]}
        />
      </div>
      <div className="dataset-picker-bar">
        <output aria-live="polite">
          {filtered.length} of {collections.length} datasets
        </output>
        <span>
          <button type="button" className="link" onClick={toggleShown}>
            {allShown ? "Clear shown" : "Select all shown"}
          </button>
          {selected.length > 0 && (
            <button type="button" className="link" onClick={() => onChange([])}>
              Clear all
            </button>
          )}
        </span>
      </div>
      <ul className="dataset-picker-list">
        {filtered.map((c) => (
          <li key={c.file}>
            <label>
              <input
                type="checkbox"
                checked={picked.has(c.file)}
                onChange={() => toggle(c.file)}
              />
              <span>
                {c.title}
                <small>{(c.category || c.field) + " · " + c.publisher}</small>
              </span>
            </label>
          </li>
        ))}
        {!filtered.length && (
          <li className="dataset-picker-empty">
            No datasets match. Try a different search or subject.
          </li>
        )}
      </ul>
    </div>
  );
}
