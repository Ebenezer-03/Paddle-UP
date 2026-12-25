import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Bench } from "./Bench";

export const metadata: Metadata = { title: "Scenes", robots: { index: false, follow: false } };

/** Private workbench for the 3D scenes. Not part of the site. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Bench />;
}
