import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Brand, Plate } from "@/components/brand";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="public-page">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="site-head">
        <Brand />
      </header>
      <main id="main">
        <section className="hero">
          <div className="hero-copy">
            <h1>
              This page isn’t
              <br />
              <em>in the notebook.</em>
            </h1>
            <p>
              The address may be mistyped, or the page may have moved. Your
              guest projects are still here in this browser.
            </p>
            <div className="actions">
              <Link href="/" className="action primary">
                Back to the desk <ArrowRight size={17} />
              </Link>
              <Link href="/datasets" className="action">
                Browse public datasets
              </Link>
            </div>
          </div>
          <div className="hero-art">
            <Plate variant="sargassum" />
            <div className="plate-credit">
              <span>Specimen not found · field collection</span>
            </div>
          </div>
        </section>
      </main>
      <footer className="site-foot">
        <Brand />
        <span>An academic workspace</span>
      </footer>
    </div>
  );
}
