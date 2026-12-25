import { ageOn } from "@/lib/format";
import { ROLE_NAME } from "@/lib/players";
import type { Player } from "@/lib/types";

const TODAY = new Date();

/** "Right-arm fast bowler", "Left-hand batter, bowls leg break" */
export function describe(p: Player): string {
  const hand = p.bat === "L" ? "Left-hand" : "Right-hand";
  const style = p.bowl ? p.bowl.charAt(0).toUpperCase() + p.bowl.slice(1) : null;
  if (p.role === "BOWL") return style ?? "Bowler";
  if (p.role === "AR") return `${ROLE_NAME.AR} · ${hand} bat · ${style ?? "bowls a bit"}`;
  return `${hand} ${p.role === "WK" ? "wicketkeeper-batter" : "batter"}`;
}

export function age(p: Player): number | null {
  return p.dob ? ageOn(p.dob, TODAY) : null;
}

/** The two or three numbers that sell him, in the order an auctioneer would read them. */
export function headline(p: Player): { label: string; value: string }[] {
  const c = p.career;
  const bat = [
    { label: "Runs", value: c.runs.toLocaleString("en-IN") },
    { label: "Average", value: c.avg?.toFixed(1) ?? "–" },
    { label: "Strike rate", value: c.sr?.toFixed(1) ?? "–" },
    { label: "Best", value: `${c.hs}${c.hsNo ? "*" : ""}` },
  ];
  const bowl = [
    { label: "Wickets", value: String(c.wkts) },
    { label: "Economy", value: c.econ?.toFixed(2) ?? "–" },
    { label: "Average", value: c.bAvg?.toFixed(1) ?? "–" },
    { label: "Best", value: c.best ?? "–" },
  ];
  if (p.role === "BOWL") return bowl;
  if (p.role === "AR") return [bat[0], bat[2], bowl[0], bowl[1]];
  return bat;
}
