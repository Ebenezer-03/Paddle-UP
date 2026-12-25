"use client";

import { useEffect, useRef, useState } from "react";
import type { TeamId } from "@/lib/types";
import { openStage, type Stage } from "./kit/stage";
import { hallView, type HallView } from "./scenes/hall";

export interface HallTeam {
  id: TeamId;
  color: string;
  ink: string;
  accent: string;
  glow: string;
  mine: boolean;
  human: boolean;
}

export interface AuctionHallProps {
  /** 2-10, in seating order. */
  teams: HallTeam[];
  /** Holds the top bid: spotlight, paddle stays half-raised. */
  leader: TeamId | null;
  /** A new key makes that table shoot its paddle up, with the label ("12.25") on a tag above it. */
  raise: { team: TeamId; key: number; label: string } | null;
  /** Paddles down, sitting back. */
  out: TeamId[];
  mood: "idle" | "intro" | "bidding" | "once" | "twice" | "sold" | "unsold";
  /** That table celebrates, the others clap or slump. */
  soldTo: TeamId | null;
  /** Text on the LED wall. */
  screen: { title: string; sub: string; color: string | null };
  /** Bottom centre of each desk in px, so HTML nameplates can sit under it. Called on resize and reseating only. */
  onLayout?: (anchors: Partial<Record<TeamId, { x: number; y: number; w: number }>>) => void;
  className?: string;
}

/** The auction room, seen from beside the auctioneer: every franchise at its table. */
export default function AuctionHall(props: AuctionHallProps) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const view = useRef<HallView | null>(null);
  const latest = useRef(props);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    latest.current = props;
    view.current?.set(props);
    stage.current?.wake(1.5);
  });

  useEffect(() => {
    if (!host.current) return;
    const s = openStage(host.current, {
      exposure: 1.05,
      build: (ctx) => (view.current = hallView(ctx, latest.current, (a) => latest.current.onLayout?.(a))),
      onReady: () => setGone(false),
      onGone: () => {
        view.current = null;
        setGone(true);
      },
    });
    stage.current = s;
    return () => {
      stage.current = null;
      view.current = null;
      s.close();
    };
  }, []);

  return (
    <div className={props.className}>
      <div ref={host} data-scene="hall" style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", background: gone ? "#0c0a1d url(/art/hall.webp) center/cover" : "radial-gradient(120% 90% at 50% 20%, #2a1c7a, #0c0a1d 70%)" }} />
    </div>
  );
}
