"use client";
import { useState } from "react";
import { paths, type ProjectPath } from "@/lib/paths";
import { GuestEntry } from "./entry";
export function UseCases() {
  const [selected, select] = useState<ProjectPath>("study");
  const path = paths[selected];
  return (
    <section className="use-cases" id="paths">
      <div>
        <h2>
          One notebook,
          <br />
          <em>different pursuits.</em>
        </h2>
        <p>
          Pick the way you want to work. Each path opens a project you can make
          your own.
        </p>
      </div>
      <div className="path-picker">
        <div className="switch-path" aria-label="Choose your use case">
          {(Object.keys(paths) as ProjectPath[]).map((k) => (
            <button
              key={k}
              aria-pressed={k === selected}
              onClick={() => select(k)}
            >
              {paths[k].name}
            </button>
          ))}
        </div>
        <div key={selected} className="path-text">
          <h3>{path.task}</h3>
          <p>{path.body}</p>
          <GuestEntry
            label={path.action}
            href={"/dashboard?path=" + selected}
          />
        </div>
      </div>
    </section>
  );
}
