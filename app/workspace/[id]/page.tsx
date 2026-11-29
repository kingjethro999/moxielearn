import { DeskSkeleton } from "@/components/skeletons";
import { Suspense } from "react";
import { Notebook } from "@/components/notebook";
export const metadata = { title: "Project notebook" };
export default function NotebookPage() {
  return (
    <Suspense fallback={<DeskSkeleton label="Opening project…" />}>
      <Notebook />
    </Suspense>
  );
}
