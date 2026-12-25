import type { Metadata } from "next";
import { PlaySetup } from "@/components/auction/PlaySetup";
import { TEAMS } from "@/lib/teams";
import type { TeamId } from "@/lib/types";

export const metadata: Metadata = {
  title: "Take a table",
  description: "Pick a franchise and a format, then bid for real IPL players against AI managers or your friends.",
  alternates: { canonical: "/play" },
};

export default async function PlayPage({ searchParams }: PageProps<"/play">) {
  const { mode, team } = await searchParams;
  const code = typeof team === "string" ? team.toUpperCase() : "";
  return <PlaySetup initialMode={mode === "room" ? "room" : "solo"} initialTeam={Object.hasOwn(TEAMS, code) ? (code as TeamId) : null} />;
}
