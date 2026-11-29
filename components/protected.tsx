import { Suspense } from "react";
import { redirect } from "next/navigation";
import { identity } from "@/lib/session";
import { DeskHeader } from "./desk-header";
async function Access({ children }: { children: React.ReactNode }) {
  const viewer = await identity();
  if (!viewer) redirect("/auth");
  return (
    <div className="desk">
      <a className="skip" href="#main">
        Skip to notebook
      </a>
      <DeskHeader kind={viewer.kind} name={viewer.name} />
      {children}
    </div>
  );
}
export function Protected({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <p className="loading" role="status">
          Opening your notebook…
        </p>
      }
    >
      <Access>{children}</Access>
    </Suspense>
  );
}
