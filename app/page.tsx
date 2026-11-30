import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  FileSpreadsheet,
  Layers3,
  MessagesSquare,
} from "lucide-react";
import { LandingNav } from "@/components/landing-nav";
import { Brand, Plate } from "@/components/brand";
import { GuestEntry } from "@/components/entry";
import { Challenge, Comparison, Roadmap } from "@/components/landing-story";
import { Faq, faqs } from "@/components/faq";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import { UseCases } from "@/components/use-cases";
import { Team } from "@/components/team";
import { Funding } from "@/components/funding";
import { collections } from "@/lib/collections";

export default function Landing() {
  return (
    <div className="public-page">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="site-head">
        <Brand />
        <LandingNav />
      </header>
      <main id="main">
        <section className="hero">
          <div className="hero-copy">
            <h1>
              A field notebook
              <br />
              for <em>curious minds.</em>
            </h1>
            <p>
              A research notebook for students, independent learners and
              researchers. Bring a question, a paper or a public dataset. Work
              through it with Moxie and keep the evidence beside your thinking.
            </p>
            <div className="actions">
              <Link href="/auth?mode=signup" className="action primary">
                Start a notebook <ArrowRight size={17} />
              </Link>
              <GuestEntry />
            </div>
          </div>
          <div className="hero-art">
            <Plate preload />
            <div className="plate-credit">
              <span>From the field collection</span>
              <a
                href="https://www.metmuseum.org/art/collection/search/285421"
                target="_blank"
                rel="noreferrer"
              >
                The Met Open Access <ArrowUpRight size={12} />
              </a>
            </div>
          </div>
        </section>
        <section id="notebook" className="workflow">
          <h2>
            Inside your <em>notebook</em>
          </h2>
          <div className="workflow-entries">
            {[
              {
                Icon: MessagesSquare,
                title: "Follow a question",
                text: "Ask a question, see which pages Moxie read and follow their citations into your notebook.",
              },
              {
                Icon: Bookmark,
                title: "Keep the evidence",
                text: "Read a source, inspect the numbers and save the passage or observation you need.",
              },
              {
                Icon: Layers3,
                title: "Study what you found",
                text: "Turn your own material into flashcards, a practice quiz or a study guide.",
              },
            ].map(({ Icon, title, text }) => (
              <article key={title}>
                <Icon size={24} strokeWidth={1.5} />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <Challenge />
        <section id="collection" className="collection-section">
          <div>
            <h2>
              The public data
              <br />
              <em>collection.</em>
            </h2>
            <p>
              Free public datasets for research and learning — including SDG 12
              education indicators. Trace school completion, compare access to
              safe water or follow global temperatures. Each series links to the
              publisher and comes with a CSV you can use in your own work.
            </p>
            <Link className="action text-action" href="/datasets">
              Browse public datasets <ArrowRight size={16} />
            </Link>
          </div>
          <div className="collection-index">
            {collections
              .filter((item) =>
                [
                  "wb-lower-secondary-completion.csv",
                  "wb-safe-drinking-water.csv",
                  "wb-research-spending.csv",
                  "nasa-surface-temperature.csv",
                ].includes(item.file),
              )
              .map((c) => (
                <Link
                  key={c.file}
                  href={{ pathname: "/datasets", query: { file: c.file } }}
                >
                  <FileSpreadsheet size={20} />
                  <span>
                    {c.title}
                    <small>{c.field} · CSV</small>
                  </span>
                  <ArrowUpRight size={17} />
                </Link>
              ))}
          </div>
        </section>
        <UseCases />
        <Comparison />
        <Faq />
        <Roadmap />
        <Team />
        <Funding />
      </main>
      <footer className="site-foot">
        <Brand />
        <span>An academic workspace</span>
        <Link href="/model">
          Our research model <ArrowUpRight size={14} />
        </Link>
        <Link href="/pitch-deck">Pitch deck</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <a href="#challenge">Our approach</a>
        <a href="#comparison">Compare tools</a>
        <a href="#faq">FAQ</a>
        <a href="#roadmap">Roadmap</a>
        <a href="#team">Team</a>
        <a href="#fund">Fund the project</a>
        <a href="#main" aria-label="Back to top">
          <ArrowDown size={15} style={{ transform: "rotate(180deg)" }} />
        </a>
      </footer>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                "@id": `${SITE_URL}/#website`,
                url: SITE_URL,
                name: SITE_NAME,
                description: SITE_DESCRIPTION,
                inLanguage: "en",
              },
              {
                "@type": "Organization",
                "@id": `${SITE_URL}/#organization`,
                name: SITE_NAME,
                url: SITE_URL,
                logo: `${SITE_URL}/icon.png`,
              },
              {
                "@type": "FAQPage",
                "@id": `${SITE_URL}/#faq`,
                mainEntity: faqs.map(({ q, a }) => ({
                  "@type": "Question",
                  name: q,
                  acceptedAnswer: { "@type": "Answer", text: a },
                })),
              },
            ],
          }),
        }}
      />
    </div>
  );
}
