"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import type { AuctionHallProps } from "@/components/three/AuctionHall";
import { leader, maxBid, nextBid } from "@/lib/auction/rules";
import { moneyParts } from "@/lib/format";
import { player } from "@/lib/players";
import { TEAMS } from "@/lib/teams";
import type { GameClient, TeamId } from "@/lib/types";
import { TeamPlates } from "./TeamPlates";
import { useHammerCall } from "./useHammerCall";

const AuctionHall = dynamic(() => import("@/components/three/AuctionHall"), {
  ssr: false,
  loading: () => <div className="size-full bg-[url(/art/hall.webp)] bg-cover bg-center opacity-60" />,
});

type Anchors = Parameters<NonNullable<AuctionHallProps["onLayout"]>>[0];

/** The room: ten tables in 3D with a live plate under each one. */
export function HallStage({ client, onOpenTeam }: { client: GameClient; onOpenTeam: (team: TeamId) => void }) {
  const [anchors, setAnchors] = useState<Anchors>({});
  const call = useHammerCall(client);
  const state = client.state!;
  const auction = state.auction!;
  const { lot, phase, rtm } = auction;
  const top = leader(lot);

  const teams = useMemo(
    () =>
      state.seats.map((s) => {
        const t = TEAMS[s.team];
        return { id: t.id, color: t.color, ink: t.ink, accent: t.accent, glow: t.glow, mine: s.team === client.team, human: s.kind === "human" };
      }),
    [state.seats, client.team],
  );

  const bidding = phase === "bidding";
  const result = phase === "sold" ? auction.results.at(-1) : undefined;
  const out = useMemo(() => {
    if (!lot || !bidding) return [];
    const next = nextBid(lot);
    return state.seats.map((s) => s.team).filter((t) => t !== top?.team && (lot.out.includes(t) || maxBid(state, t) < next));
  }, [state, lot, bidding, top?.team]);

  const raise = useMemo(() => {
    if (phase === "rtm-raise" || phase === "rtm-match") return rtm ? { team: rtm.team, key: (lot?.n ?? 0) * 1000 + 999, label: "RTM" } : null;
    return top && lot ? { team: top.team, key: lot.n * 1000 + lot.bids.length, label: moneyParts(top.amount).value } : null;
  }, [phase, rtm, top, lot]);

  const mood: AuctionHallProps["mood"] = phase === "set-intro" ? "intro" : phase === "sold" ? "sold" : phase === "unsold" ? "unsold" : bidding ? (call === "once" || call === "twice" ? call : "bidding") : "idle";

  const price = top?.amount ?? lot?.base ?? 0;
  const set = auction.sets[auction.cursor.set];
  const parts = moneyParts(price);
  const screenTitle = phase === "set-intro" || !lot ? (set?.name ?? "") : player(lot.player).name;
  const screenSub = phase === "set-intro" || !lot ? `${set?.players.length ?? 0} players` : phase === "unsold" ? "Unsold" : `${top ? "" : "Base "}₹${parts.value} ${parts.unit}`;
  const color = top ? TEAMS[top.team].glow : null;
  const screen = useMemo(() => ({ title: screenTitle, sub: screenSub, color }), [screenTitle, screenSub, color]);

  const onLayout = useCallback((a: Anchors) => setAnchors(a), []);

  return (
    <div className="relative flex min-h-0 flex-col">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AuctionHall teams={teams} leader={top?.team ?? null} raise={raise} out={out} mood={mood} soldTo={result?.team ?? null} screen={screen} onLayout={onLayout} className="absolute inset-0" />
      </div>
      <TeamPlates client={client} anchors={anchors} onOpen={onOpenTeam} />
    </div>
  );
}
