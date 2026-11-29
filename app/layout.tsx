import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Feedback } from "@/components/feedback";
import { PageProgress } from "@/components/page-progress";
import { ViewportBounds } from "@/components/viewport-bounds";
import "./globals.css";
import "./learn.css";
import "./interactions.css";
import "./responsive.css";
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};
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
        <ViewportBounds />
        <Suspense>
          <PageProgress />
        </Suspense>
        {children}
        <Feedback />
      </body>
    </html>
  );
}
