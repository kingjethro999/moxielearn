import type { Metadata } from "next";
import { Suspense } from "react";
import { Feedback } from "@/components/feedback";
import { PageProgress } from "@/components/page-progress";
import "./globals.css";
import "./learn.css";
import "./interactions.css";
export const metadata: Metadata = {
  title: {
    default: "Moxie Learn | A research notebook for students",
    template: "%s | Moxie Learn",
  },
  description:
    "Investigate education data, keep track of evidence and study from your own research notebook.",
  icons: { icon: "/icon.png" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Suspense>
          <PageProgress />
        </Suspense>
        {children}
        <Feedback />
      </body>
    </html>
  );
}
