import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ObservationChart } from "./observation-chart";
import { datasetSlice } from "@/lib/datasets";
import { collectionUrl } from "@/lib/collections";

export async function Challenge() {
  "use cache";
  const file = "wb-lower-secondary-completion.csv";
  const data = await datasetSlice(file, "Nigeria").catch(() => null);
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
            A district planner deciding where to send a shared set of books
            needs to know where pupils struggle to finish school. A student with
            a national completion figure can start asking which classrooms need
            a closer look.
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
            A student can check a country-year figure, trace a cited explanation
            back to its source and hand a planner the same evidence. For an SDG
            12 textbook pilot, the team could count books reused and compare
            learning outcomes before and after distribution.
          </dd>
        </dl>
      </div>
      <figure className="evidence-plate">
        <figcaption>
          Lower secondary school completion
          <span>Nigeria · World Bank</span>
        </figcaption>
        {data && data.rows.length > 0 ? (
          <ObservationChart
            horizontal
            points={data.rows.slice(-5).map((row) => ({
              year: row.year,
              value: row.values[0],
              raw: row.rawValues[0],
            }))}
            entity={data.entity}
            metric={data.metrics[0]}
            unit={data.unit}
          />
        ) : (
          <p>The chart is temporarily unavailable.</p>
        )}
        <p>
          These national figures can guide a closer look at school retention. A
          district still needs local attendance and book-use records to plan a
          lending programme.
        </p>
        <div className="evidence-plate-actions">
          <Link
            className="action text-action"
            href={{ pathname: "/datasets", query: { file } }}
          >
            Explore the completion data <ArrowUpRight size={14} />
          </Link>
          <a href={collectionUrl(file)} download>
            Inspect the source CSV <ArrowUpRight size={13} />
          </a>
        </div>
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
            aids. In Moxie, a student can also inspect public country-year data
            and save a measured observation beside the discussion.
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
            runtimes. Our MVP lets a learner explore public datasets without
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
            step after collecting a source. Discuss the evidence, keep the
            finding and test your understanding in the same project.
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
            We’re training Moxie 0.2 on Qwen3-14B. Evaluation and hosting come
            next. The app currently uses hosted providers. Our earlier Moxie 0.1
            weights are available on Hugging Face.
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
