import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { datasetSlice } from "@/lib/datasets";

export async function Challenge() {
  "use cache";
  const data = await datasetSlice("learning_adjusted_years.csv", "Nigeria");
  return (
    <section id="challenge" className="challenge">
      <div className="story-copy">
        <h2>
          Who gets the next
          <br />
          <em>classroom set?</em>
        </h2>
        <dl>
          <dt>Our inspiration</dt>
          <dd>
            The 10alytics Education Track asks where reusable learning materials
            could make a difference. A student with a laptop and a good question
            should be able to investigate that decision.
          </dd>
          <dt>The problem</dt>
          <dd>
            Enrolment tells us who entered school. It leaves open how much they
            learned and who stopped attending. Buying more materials without
            that context can leave books unused or send them to the wrong
            classrooms.
          </dd>
          <dt>Our solution</dt>
          <dd>
            Moxie puts the four supplied datasets, source readings and project
            notes on one desk. A learner can check a number, record its limits
            and use that evidence to propose an SDG 12 resource-reuse pilot.
          </dd>
        </dl>
      </div>
      <figure className="evidence-plate">
        <figcaption>
          Learning-adjusted years of school{" "}
          <span>Nigeria · Education Track</span>
        </figcaption>
        <div className="reading-chart" aria-label="Nigeria observations">
          {data.rows
            .filter((r) => r.values[0] !== null)
            .map((row) => (
              <div key={row.year}>
                <span>{row.year}</span>
                <i
                  aria-hidden
                  style={{ width: (row.values[0]! / 6) * 100 + "%" }}
                />
                <strong>{row.values[0]!.toFixed(2)}</strong>
              </div>
            ))}
        </div>
        <p>
          The file reports the same value in 2018 and 2020. These figures alone
          cannot tell us whether sharing books improved learning.
        </p>
        <a
          href="/datasets/Education%20Track-20261129T001924Z-1-001/Education%20Track/learning_adjusted_years.csv"
          download
        >
          Inspect the source CSV <ArrowUpRight size={13} />
        </a>
      </figure>
    </section>
  );
}
export function Comparison() {
  return (
    <section id="comparison" className="comparison">
      <div>
        <h2>
          Where Moxie <em>fits.</em>
        </h2>
        <p>
          Different tools answer different parts of a research question. Here’s
          where our MVP earns its place.
        </p>
      </div>
      <div className="compare-rows">
        <article>
          <h3>
            <a
              href="https://notebooklm.google/"
              target="_blank"
              rel="noreferrer"
            >
              NotebookLM <ArrowUpRight size={14} />
            </a>
          </h3>
          <p>
            Useful for asking questions across your own sources and making study
            aids. In Moxie, a student can also inspect the supplied country-year
            data and save a measured observation beside the discussion.
          </p>
        </article>
        <article>
          <h3>
            <a
              href="https://research.google.com/colaboratory/faq.html"
              target="_blank"
              rel="noreferrer"
            >
              Google Colab <ArrowUpRight size={14} />
            </a>
          </h3>
          <p>
            Runs Python notebooks on hosted compute and offers accelerator
            runtimes. Our MVP lets a learner explore the education CSVs without
            writing code. Running a student’s own analysis jobs is on our
            roadmap.
          </p>
        </article>
        <article>
          <h3>
            <a href="https://www.zotero.org/" target="_blank" rel="noreferrer">
              Zotero <ArrowUpRight size={14} />
            </a>
          </h3>
          <p>
            Collects references and creates bibliographies. Moxie’s focus is the
            step after collecting a source: use it in a project conversation,
            keep the finding and test your understanding.
          </p>
        </article>
      </div>
    </section>
  );
}
export function Roadmap() {
  return (
    <section id="roadmap" className="roadmap">
      <div className="road-intro">
        <h2>
          Where the notebook
          <br />
          <em>goes next.</em>
        </h2>
        <p>
          Today’s MVP supports real sources, dataset exploration and saved study
          work. We want a student to be able to carry that same project all the
          way to a reproducible thesis.
        </p>
        <Link href="/model">
          Meet the research model <ArrowUpRight size={15} />
        </Link>
      </div>
      <dl className="road-steps">
        <div>
          <dt>
            <small>In development</small>Moxie 0.2 · 14B
          </dt>
          <dd>
            We’re developing the Qwen3-14B research model and evaluating its
            responses. The app currently uses hosted providers. Our earlier
            Moxie 0.1 weights are available on Hugging Face.
          </dd>
        </div>
        <div>
          <dt>
            <small>Planned</small>Compute from the browser
          </dt>
          <dd>
            Launch a private CPU or GPU session from a project, run Python or R
            against its data and keep the code, charts and results together. The
            design calls for visible quotas and a stop control for every job.
          </dd>
        </div>
        <div>
          <dt>
            <small>Planned</small>Long-running thesis research
          </dt>
          <dd>
            Queue deeper literature reviews and multi-dataset studies, check
            progress between classes and revisit exactly which sources and
            analysis produced a finding.
          </dd>
        </div>
      </dl>
    </section>
  );
}
