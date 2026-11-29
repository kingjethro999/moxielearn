import { Suspense } from "react";
import { Brand, Plate } from "@/components/brand";
import { AccountForm } from "@/components/account-form";
export const metadata = { title: "Notebook access" };
export default function AuthPage() {
  return (
    <div className="access-page">
      <header className="site-head">
        <Brand />
      </header>
      <main className="access-grid">
        <div className="form-page">
          <Suspense fallback={<p>Opening account access…</p>}>
            <AccountForm />
          </Suspense>
        </div>
        <aside className="auth-art">
          <Plate variant="rhodomenia" />
          <p>From the field collection · The Metropolitan Museum of Art</p>
        </aside>
      </main>
    </div>
  );
}
