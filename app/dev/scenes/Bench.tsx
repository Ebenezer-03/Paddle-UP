"use client";

import dynamic from "next/dynamic";
import { useCallback, useState, type ReactNode } from "react";
import type { AuctionHallProps } from "@/components/three/AuctionHall";
import type { ManagerMood } from "@/components/three/Manager";
import { TEAM_IDS, TEAMS } from "@/lib/teams";
import type { TeamId } from "@/lib/types";

const AuctionHall = dynamic(() => import("@/components/three/AuctionHall"), { ssr: false });
const HeroScene = dynamic(() => import("@/components/three/HeroScene"), { ssr: false });
const Manager = dynamic(() => import("@/components/three/Manager"), { ssr: false });
const TrophyScene = dynamic(() => import("@/components/three/TrophyScene"), { ssr: false });

const SCENES = ["hall", "hero", "manager", "trophy", "none"] as const;
const SIZES = { hall: ["100%x360", "390x260", "900x420"], hero: ["100%x760", "390x620"], manager: ["400x608", "240x432", "176x224"], trophy: ["100%x640", "390x560"], none: ["100%x100"] } as const;
const MOODS = ["idle", "intro", "bidding", "once", "twice", "sold", "unsold"] as const;
const FACES: ManagerMood[] = ["idle", "bidding", "leading", "won", "lost"];

function Choice<T extends string>({ of, value, set }: { of: readonly T[]; value: T; set: (v: T) => void }) {
  return (
    <span className="flex flex-wrap gap-1">
      {of.map((o) => (
        <button key={o} type="button" aria-pressed={o === value} onClick={() => set(o)} className="rounded border border-black/20 px-2 py-1 aria-pressed:bg-black aria-pressed:text-white">
          {o}
        </button>
      ))}
    </span>
  );
}

export function Bench() {
  const [scene, setScene] = useState<(typeof SCENES)[number]>("hall");
  const [size, setSize] = useState<string>(SIZES.hall[0]);
  const [team, setTeam] = useState<TeamId>("MI");
  const [count, setCount] = useState("10");
  const [mood, setMood] = useState<AuctionHallProps["mood"]>("idle");
  const [leader, setLeader] = useState<TeamId | null>(null);
  const [raise, setRaise] = useState<AuctionHallProps["raise"]>(null);
  const [out, setOut] = useState<TeamId[]>([]);
  const [anchors, setAnchors] = useState<Parameters<NonNullable<AuctionHallProps["onLayout"]>>[0]>({});
  const [face, setFace] = useState<ManagerMood>("idle");
  const [key, setKey] = useState(0);

  const n = Number(count);
  const [w, h] = size.split("x");
  const t = TEAMS[team];
  const onLayout = useCallback((a: typeof anchors) => setAnchors(a), []);
  const bid = (): void => {
    const k = key + 1;
    setKey(k);
    setMood("bidding");
    setLeader(team);
    setOut((o) => o.filter((x) => x !== team));
    setRaise({ team, key: k, label: (10 + k * 0.25).toFixed(2) });
  };

  let stage: ReactNode = null;
  if (scene === "hall") {
    const teams = TEAM_IDS.slice(0, n).map((id, i) => ({ id, color: TEAMS[id].color, ink: TEAMS[id].ink, accent: TEAMS[id].accent, glow: TEAMS[id].glow, mine: id === "MI", human: i % 3 === 0 }));
    const lit = leader && mood !== "unsold" ? TEAMS[leader].glow : null;
    stage = <AuctionHall teams={teams} leader={leader} raise={raise} out={out} mood={mood} soldTo={mood === "sold" ? leader : null} screen={{ title: "Virat Kohli", sub: mood === "unsold" ? "Unsold" : raise ? `₹${raise.label} cr` : "Base ₹2.00 cr", color: lit }} onLayout={onLayout} className="absolute inset-0" />;
  } else if (scene === "hero") stage = <HeroScene className="size-full" />;
  else if (scene === "manager") stage = <Manager color={t.color} ink={t.ink} accent={t.accent} code={team} raiseKey={key} mood={face} className="size-full" />;
  else if (scene === "trophy") stage = <TrophyScene color={t.color} ink={t.ink} accent={t.accent} code={team} className="size-full" />;

  return (
    <main className="flex flex-col gap-3 bg-white p-4 text-sm text-black">
      <Choice of={SCENES} value={scene} set={(s) => (setScene(s), setSize(SIZES[s][0]))} />
      <Choice of={SIZES[scene]} value={size} set={setSize} />
      <Choice of={TEAM_IDS} value={team} set={setTeam} />
      {scene === "hall" && (
        <>
          <Choice of={["2", "3", "4", "6", "8", "10"]} value={count} set={setCount} />
          <Choice of={MOODS} value={mood} set={setMood} />
          <span className="flex gap-1">
            <button type="button" onClick={bid} className="rounded bg-black px-3 py-1 text-white">Bid</button>
            <button type="button" onClick={() => setOut((o) => (o.includes(team) ? o.filter((x) => x !== team) : [...o, team]))} className="rounded border border-black/20 px-3 py-1">Toggle out</button>
          </span>
        </>
      )}
      {scene === "manager" && (
        <>
          <Choice of={FACES} value={face} set={setFace} />
          <button type="button" onClick={() => setKey((k) => k + 1)} className="self-start rounded bg-black px-3 py-1 text-white">Raise</button>
        </>
      )}
      <div className="relative overflow-hidden" style={{ width: w.endsWith("%") ? w : `${w}px`, height: `${h}px`, background: scene === "manager" ? t.color : undefined }}>{stage}</div>
      {scene === "hall" && (
        <div className="relative h-10 text-xs">
          {Object.entries(anchors).map(([id, a]) => (
            <span key={id} className="absolute -translate-x-1/2 truncate bg-black text-center text-white" style={{ left: a.x, width: a.w }}>
              {id} {a.y}
            </span>
          ))}
        </div>
      )}
    </main>
  );
}
