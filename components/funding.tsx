import { ArrowUpRight } from "lucide-react";

export function Funding() {
  return (
    <section className="funding" id="fund" aria-labelledby="fund-title">
      <h2 id="fund-title">
        Fund the <em>project.</em>
      </h2>
      <p>
        Help maintain the public dataset collection and cover the cost of
        running the research notebook for students and independent researchers.
      </p>
      <div className="actions">
        <a
          className="action primary"
          href="https://github.com/sponsors/kingjethro999"
          target="_blank"
          rel="noreferrer"
        >
          Sponsor on GitHub <ArrowUpRight size={16} aria-hidden />
        </a>
        <a
          className="action outline"
          href="https://thanks.dev/u/gh/kingjethro999"
          target="_blank"
          rel="noreferrer"
        >
          Support on Thanks.dev <ArrowUpRight size={16} aria-hidden />
        </a>
      </div>
    </section>
  );
}
