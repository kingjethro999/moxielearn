import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import {
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_URL,
} from "@/lib/site";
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
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Moxie Learn | A research notebook for students and learners",
    template: "%s | Moxie Learn",
  },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: "Moxie Learn | A research notebook for students and learners",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    images: [{ url: "/banner.jpeg", width: 2752, height: 1536 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Moxie Learn | A research notebook for students and learners",
    description: SITE_DESCRIPTION,
    images: ["/banner.jpeg"],
  },
  verification: { google: "lPK13chagDv8i5bMS5lDIzUcGerNFMeaPLkS1DXWn7U" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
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
