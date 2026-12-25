import type { ReactNode } from "react";
import { TEAMS, TEAM_IDS } from "../../lib/teams";
import type { TeamId } from "../../lib/types";
import HeroScene from "../../components/three/HeroScene";
import TrophyScene from "../../components/three/TrophyScene";
import Manager, { type ManagerMood } from "../../components/three/Manager";
import AuctionHall, { type AuctionHallProps } from "../../components/three/AuctionHall";

const teams = (n: number, mine: TeamId | null): AuctionHallProps["teams"] => TEAM_IDS.slice(0, n).map((id, i) => {
  const { color, ink, accent, glow } = TEAMS[id];
  return { id, color, ink, accent, glow, mine: id === mine, human: i % 3 === 0 };
});
const hallBase = { leader: null, raise: null, out: [], soldTo: null, mood: "idle", screen: { title: "Marquee set", sub: "8 players", color: null } } satisfies Partial<AuctionHallProps>;
const full = { position: "absolute", inset: 0 } as const;

const hallStates: Record<string, Partial<AuctionHallProps>> = {
  idle: {},
  bid: { mood: "bidding", leader: "RCB", raise: { team: "RCB", key: 2, label: "12.25" }, out: ["DC", "GT"], screen: { title: "Virat Kohli", sub: "₹12.25 cr", color: TEAMS.RCB.glow } },
  bid2: { mood: "bidding", leader: "LSG", raise: { team: "LSG", key: 3, label: "12.50" }, out: ["DC", "GT"], screen: { title: "Virat Kohli", sub: "₹12.50 cr", color: TEAMS.LSG.glow } },
  bidc: { mood: "bidding", leader: "CSK", raise: { team: "CSK", key: 4, label: "9.75" }, screen: { title: "Ravindra Jadeja", sub: "₹9.75 cr", color: TEAMS.CSK.glow } },
  twice: { mood: "twice", leader: "LSG", raise: { team: "LSG", key: 3, label: "12.50" }, out: ["DC", "GT", "CSK", "MI"], screen: { title: "Virat Kohli", sub: "₹12.50 cr", color: TEAMS.LSG.glow } },
  sold: { mood: "sold", leader: "LSG", soldTo: "LSG", raise: { team: "LSG", key: 3, label: "12.50" }, screen: { title: "Virat Kohli", sub: "₹12.50 cr", color: TEAMS.LSG.glow } },
  unsold: { mood: "unsold", screen: { title: "Virat Kohli", sub: "Unsold", color: null } },
  intro: { mood: "intro" },
  poster: { mood: "bidding", leader: "RCB", raise: { team: "RCB", key: 5, label: "12.25" }, screen: { title: "Marquee set", sub: "₹12.25 cr", color: TEAMS.RCB.glow } },
  og: { mood: "bidding", leader: "CSK", raise: { team: "CSK", key: 6, label: "14.50" }, screen: { title: "", sub: "", color: TEAMS.CSK.glow } },
};

/** Real components in chosen states: "hall~10~bid". */
export const shots: Record<string, (arg: string) => ReactNode> = {
  hero: () => (
    <div style={full}>
      <HeroScene className="hall" />
      <style>{".hall{position:absolute;inset:0}"}</style>
    </div>
  ),
  trophy: (id = "CSK") => {
    const t = TEAMS[id as TeamId];
    return (
      <div style={full}>
        <TrophyScene color={t.color} ink={t.ink} accent={t.accent} code={id} className="hall" />
        <style>{".hall{position:absolute;inset:0}"}</style>
      </div>
    );
  },
  /** "manager~idle~0~CSK~MI": a strip of them, one box each. */
  manager: (arg) => {
    const [mood = "idle", key = "0", ...ids] = arg.split("~");
    return (
      <div style={{ ...full, display: "flex", background: key === "9" ? "#15122c" : undefined }}>
        <style>{".one{width:100%;height:100%}"}</style>
        {(ids.length ? ids : ["MI"]).map((id) => {
          const t = TEAMS[id as TeamId];
          return (
            <div key={id} style={{ flex: 1, background: key === "9" ? undefined : t.color }}>
              <Manager color={t.color} ink={t.ink} accent={t.accent} code={id} raiseKey={Number(key)} mood={mood as ManagerMood} className="one" />
            </div>
          );
        })}
      </div>
    );
  },
  hall: (arg) => {
    const [n = "10", state = "idle"] = arg.split("~");
    return (
      <div style={full}>
        <AuctionHall {...hallBase} teams={teams(Number(n), "MI")} {...hallStates[state]} className="hall" />
        <style>{".hall{position:absolute;inset:0}"}</style>
      </div>
    );
  },
};
