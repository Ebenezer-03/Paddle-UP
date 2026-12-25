"use client";

import { useEffect, useRef, useState } from "react";
import { act, advance, createGame, redact } from "@/lib/auction/engine";
import { defaultConfig } from "@/lib/auction/config";
import type { GameClient, GameState } from "@/lib/types";
import { BidTable } from "./BidTable";
import { HammerBar, HammerClock } from "./HammerClock";
import { LotDetails } from "./LotDetails";
import { LotPortrait } from "./LotPortrait";
import { TeamPlates } from "./TeamPlates";

const HOST = "demo";
const STEP = 100;

function open(seed: number): GameState {
  const fresh = createGame({ code: null, seed, now: 0, host: { id: HOST, name: "Demo" }, config: { ...defaultConfig("solo"), tables: 10 } });
  const started = act(fresh, HOST, { type: "start" }, 0).state;
  // Skip the set introduction: the first thing a visitor sees is a player on the block.
  return advance(started, started.auction!.phaseEndsAt);
}

const watch = (state: GameState, now: () => number): GameClient => ({
  mode: "solo",
  status: "live",
  state: redact(state, null),
  me: null,
  team: null,
  isHost: false,
  now,
  send: async () => ({ ok: false, error: "not-allowed", message: "This table is only for show." }),
  solo: null,
});

/** Ten AI managers bidding against each other with the real engine. Stands still while off screen. */
export default function DemoRoom() {
  const root = useRef<HTMLDivElement>(null);
  const [client, setClient] = useState<GameClient | null>(null);

  useEffect(() => {
    let state: GameState | null = null;
    let clock = 0;
    let timer: ReturnType<typeof setInterval> | undefined;
    const tick = () => {
      if (!state || state.stage !== "auction") {
        state = open(Math.floor(Math.random() * 2 ** 31));
        clock = state.auction!.phaseStartedAt;
      }
      clock += STEP;
      state = advance(state, clock);
      setClient(watch(state, () => clock));
    };
    const seen = new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (entry.isIntersecting) timer = setInterval(tick, STEP);
    });
    if (root.current) seen.observe(root.current);
    return () => {
      seen.disconnect();
      clearInterval(timer);
    };
  }, []);

  const lot = client?.state?.auction?.lot;

  return (
    <div ref={root} className="hall min-h-[34rem] bg-transparent!">
      {client && lot && (
        <>
          <TeamPlates client={client} anchors={{}} onOpen={() => {}} still />
          <div className="edge relative mt-3 p-4 pt-6 cut-24 [--edge-w:3px] [--edge:linear-gradient(115deg,#a996ff,#3b3275_38%,#2c2558_62%,#6a47f2)] sm:p-6 sm:pt-7">
            <HammerBar client={client} />
            <div className="grid items-start gap-6 lg:grid-cols-[14rem_minmax(0,1fr)_minmax(18rem,22rem)]">
              <div className="grid grid-cols-[7.5rem_1fr] items-end gap-5 lg:block">
                <LotPortrait state={client.state!} />
                <HammerClock client={client} className="lg:mt-4" />
              </div>
              <LotDetails client={client} still />
              <div className="scroll-quiet h-64 overflow-y-auto lg:h-96">
                <BidTable client={client} lot={lot} />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
