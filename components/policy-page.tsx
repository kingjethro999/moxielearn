import Link from "next/link";
import { Brand } from "./brand";
export function PolicyPage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="public-page">
      <header className="site-head">
        <Brand />
        <Link className="small-action" href="/auth">
          Open notebook
        </Link>
      </header>
      <main className="policy-page">
        <h1>{title}</h1>
        {children}
      </main>
      <footer className="site-foot">
        <Brand />
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms of use</Link>
      </footer>
    </div>
  );
}
