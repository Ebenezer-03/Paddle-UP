import type { DefunctTeamId, TeamId } from "./types";

/**
 * Franchise identities. Names are used to identify the sides; the crests drawn in
 * components/ui/Crest are original artwork, not franchise logos.
 */
export interface Team {
  id: TeamId;
  name: string;
  city: string;
  /** Main colour: paddles, crests, shirts. */
  color: string;
  /** Text and marks on top of `color`. */
  ink: string;
  accent: string;
  /** Brighter version for lines, text and light on the dark auction-room surfaces (≥ 4.5:1 on #0c0a1d). */
  glow: string;
  /** Darker version for text on white (≥ 4.5:1). */
  deep: string;
  /** How the AI runs this table. Shown in the team picker. */
  creed: string;
}

export const TEAMS: Record<TeamId, Team> = {
  CSK: { id: "CSK", name: "Chennai Super Kings", city: "Chennai", color: "#ffc91f", ink: "#16244f", accent: "#1f4fa3", glow: "#ffd34d", deep: "#8a6500", creed: "Pays for calm heads and a spin attack for Chepauk." },
  DC: { id: "DC", name: "Delhi Capitals", city: "Delhi", color: "#2a48c8", ink: "#ffffff", accent: "#e4222f", glow: "#8b9fff", deep: "#2a48c8", creed: "Backs young batters early and fills in around them." },
  GT: { id: "GT", name: "Gujarat Titans", city: "Ahmedabad", color: "#2b4468", ink: "#f4d9a0", accent: "#d6b370", glow: "#e3c589", deep: "#2b4468", creed: "Never chases a price. Always has money late." },
  KKR: { id: "KKR", name: "Kolkata Knight Riders", city: "Kolkata", color: "#5a32a3", ink: "#f9d976", accent: "#f2c230", glow: "#c3a6ff", deep: "#5a32a3", creed: "Mystery spin, power hitters, and one enormous cheque." },
  LSG: { id: "LSG", name: "Lucknow Super Giants", city: "Lucknow", color: "#12b5cb", ink: "#06222a", accent: "#f26b2a", glow: "#4fdcec", deep: "#0a7080", creed: "Goes all in on fast bowling and left-handers." },
  MI: { id: "MI", name: "Mumbai Indians", city: "Mumbai", color: "#1287e6", ink: "#ffffff", accent: "#d8b35a", glow: "#6fbcff", deep: "#0a62ab", creed: "Hunts stars. Will outbid anyone for a new-ball quick." },
  PBKS: { id: "PBKS", name: "Punjab Kings", city: "New Chandigarh", color: "#ee2b36", ink: "#ffffff", accent: "#c9cdd4", glow: "#ff8088", deep: "#c4141f", creed: "Biggest purse in the room and not shy about it." },
  RCB: { id: "RCB", name: "Royal Challengers Bengaluru", city: "Bengaluru", color: "#8e1024", ink: "#f6cb62", accent: "#e6b54a", glow: "#ff8597", deep: "#8e1024", creed: "Top order first, bowling when somebody remembers." },
  RR: { id: "RR", name: "Rajasthan Royals", city: "Jaipur", color: "#ec2c8c", ink: "#ffffff", accent: "#1e3fa8", glow: "#ff86bf", deep: "#c01268", creed: "Runs the numbers and buys the uncapped names you missed." },
  SRH: { id: "SRH", name: "Sunrisers Hyderabad", city: "Hyderabad", color: "#ff7a1f", ink: "#1c1005", accent: "#15110d", glow: "#ffa45f", deep: "#b04600", creed: "Overseas hitters at the top, two hundred on the board." },
};

export const TEAM_IDS = Object.keys(TEAMS) as TeamId[];

export const DEFUNCT: Record<DefunctTeamId, { id: DefunctTeamId; name: string; color: string; ink: string; deep: string }> = {
  DCH: { id: "DCH", name: "Deccan Chargers", color: "#5b7c99", ink: "#ffffff", deep: "#46627b" },
  PWI: { id: "PWI", name: "Pune Warriors India", color: "#3b93b8", ink: "#ffffff", deep: "#266f8d" },
  KTK: { id: "KTK", name: "Kochi Tuskers Kerala", color: "#e07b1a", ink: "#1c1005", deep: "#9a4f08" },
  RPS: { id: "RPS", name: "Rising Pune Supergiant", color: "#7a3fa0", ink: "#ffffff", deep: "#7a3fa0" },
  GL: { id: "GL", name: "Gujarat Lions", color: "#df5a26", ink: "#ffffff", deep: "#b03e10" },
};

/** Any franchise that ever played, for the archive. */
export function franchise(id: TeamId | DefunctTeamId): { id: string; name: string; color: string; ink: string; deep: string } {
  return id in TEAMS ? TEAMS[id as TeamId] : DEFUNCT[id as DefunctTeamId];
}

/** Every name the archive uses, mapped to a code. A franchise that renamed itself keeps one code. */
export const ARCHIVE_NAMES: Record<string, TeamId | DefunctTeamId> = {
  "Chennai Super Kings": "CSK",
  "Delhi Capitals": "DC",
  "Delhi Daredevils": "DC",
  "Gujarat Titans": "GT",
  "Kolkata Knight Riders": "KKR",
  "Lucknow Super Giants": "LSG",
  "Mumbai Indians": "MI",
  "Punjab Kings": "PBKS",
  "Kings XI Punjab": "PBKS",
  "Rajasthan Royals": "RR",
  "Royal Challengers Bangalore": "RCB",
  "Royal Challengers Bengaluru": "RCB",
  "Sunrisers Hyderabad": "SRH",
  "Deccan Chargers": "DCH",
  "Pune Warriors": "PWI",
  "Kochi Tuskers Kerala": "KTK",
  "Rising Pune Supergiant": "RPS",
  "Rising Pune Supergiants": "RPS",
  "Gujarat Lions": "GL",
};
