import { Suspense } from "react";
import { Notebook } from "@/components/notebook";
export const metadata = { title: "Project notebook" };
export default function NotebookPage() {
  return (
    <Suspense fallback={<p className="loading">Opening project…</p>}>
      <Notebook />
    </Suspense>
  );
}
