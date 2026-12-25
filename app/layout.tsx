import type { Metadata, Viewport } from "next";
import { fontVariables } from "./fonts";
import "./globals.css";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Paddle Up: the IPL auction game", template: "%s | Paddle Up" },
  description:
    "Run a franchise in a live IPL-style auction. Bid for real players against friends or AI managers, name your XI, then watch a ball-by-ball season decide who bought best.",
  applicationName: "Paddle Up",
  openGraph: { siteName: "Paddle Up", type: "website", locale: "en_IN", images: [{ url: "/art/og.png", width: 1200, height: 630, alt: "Franchise tables raising their paddles in a low-poly auction hall" }] },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0a1d" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" data-scroll-behavior="smooth" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
