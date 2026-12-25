import "server-only";
import type { Metadata } from "next";

export const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

/** Next replaces `openGraph` whole when a page sets it, so every page builds the full set here. */
export function pageMeta({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName: "Paddle Up",
      type: "website",
      locale: "en_IN",
      images: [{ url: "/art/og.png", width: 1200, height: 630, alt: "Franchise tables raising their paddles in a low-poly auction hall" }],
    },
  };
}
