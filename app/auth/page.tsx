import { ListSkeleton } from "@/components/skeletons";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Brand, Plate } from "@/components/brand";
import { AccountForm } from "@/components/account-form";
import { GuestEntry } from "@/components/entry";
import { authServer } from "@/lib/auth";
import { guestOwner, identity } from "@/lib/session";
import { collectionFor } from "@/lib/collections";

type AccessQuery = Promise<{ mode?: string; collection?: string }>;

async function Access({ query }: { query: AccessQuery }) {
  const { mode, collection } = await query;
  const dataset = collectionFor(collection);
  const nextPath = dataset
    ? "/dashboard?new=" + encodeURIComponent(dataset.file)
    : "/dashboard";
  if (!authServer()) {
    return (
      <div className="access-form">
        <h1>Start a guest notebook.</h1>
        <p>
          Account sign-in is unavailable on this instance. Your guest projects
          stay accessible in this browser.
        </p>
        <GuestEntry href={nextPath} primary />
      </div>
    );
  }
  const viewer = await identity();
  if (viewer?.kind === "account") {
    if (!(await guestOwner())) redirect(nextPath);
    return (
      <div className="access-form">
        <h1>Keep your guest projects.</h1>
        <p>
          You’re signed in as {viewer.name}. Move the projects from this browser
          to your account and open your desk.
        </p>
        <GuestEntry
          action="claim"
          label="Keep projects and continue"
          href={nextPath}
          primary
        />
      </div>
    );
  }
  return <AccountForm nextPath={nextPath} signup={mode === "signup"} />;
}

export const metadata = { title: "Notebook access" };
export default function AuthPage({
  searchParams,
}: {
  searchParams: AccessQuery;
}) {
  return (
    <div className="access-page">
      <header className="site-head">
        <Brand />
      </header>
      <main className="access-grid">
        <div className="form-page">
          <Suspense fallback={<ListSkeleton label="Opening account access…" />}>
            <Access query={searchParams} />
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
