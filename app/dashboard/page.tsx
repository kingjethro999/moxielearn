import { Suspense } from "react";
import { Dashboard } from "@/components/dashboard";
export const metadata = { title: "My research desk" };
export default function Page() {
  return (
    <Suspense fallback={<p className="loading">Opening your desk…</p>}>
      <Dashboard />
    </Suspense>
  );
}
