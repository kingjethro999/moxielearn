import type { MetadataRoute } from "next";
import { collections } from "@/lib/collections";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    {
      url: `${SITE_URL}/datasets`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    { url: `${SITE_URL}/model`, changeFrequency: "monthly", priority: 0.6 },
    {
      url: `${SITE_URL}/pitch-deck`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.2 },
  ];
  const datasetRoutes: MetadataRoute.Sitemap = collections.map((item) => ({
    url: `${SITE_URL}/datasets?file=${encodeURIComponent(item.file)}`,
    changeFrequency: "monthly",
    priority: 0.7,
  }));
  return [...staticRoutes, ...datasetRoutes];
}
