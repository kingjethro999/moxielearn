import { DeskSkeleton } from "@/components/skeletons";
import { Suspense } from "react";
import { Dashboard } from "@/components/dashboard";
export const metadata = { title: "My research desk" };
export default function Page() {
  return (
    <Suspense fallback={<DeskSkeleton label="Opening your desk…" />}>
      <Dashboard />
    </Suspense>
  );
}
