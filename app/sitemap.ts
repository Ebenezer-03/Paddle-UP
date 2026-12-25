import type { MetadataRoute } from "next";
import { SEASONS } from "@/components/site/data";
import { SITE } from "@/components/site/seo";
import { PLAYERS } from "@/lib/players";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/play", "/players", "/seasons", "/how-to-play", "/credits", ...SEASONS.map((s) => `/seasons/${s.year}`), ...PLAYERS.map((p) => `/players/${p.slug}`)];
  return pages.map((path) => ({ url: `${SITE}${path}` }));
}
