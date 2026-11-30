import { DeskSkeleton } from "@/components/skeletons";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { identity } from "@/lib/session";
import { DeskAccess } from "./desk-shell";
async function Access({ children }: { children: React.ReactNode }) {
  const viewer = await identity();
  if (!viewer) redirect("/auth");
  return (
    <DeskAccess viewer={{ kind: viewer.kind, name: viewer.name }}>
      {children}
    </DeskAccess>
  );
}
export function Protected({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<DeskSkeleton />}>
      <Access>{children}</Access>
    </Suspense>
  );
}
