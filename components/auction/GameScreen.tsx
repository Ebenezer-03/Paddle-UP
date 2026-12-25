"use client";

import dynamic from "next/dynamic";
import { Icon } from "@/components/ui/Icon";
import { Toaster } from "@/components/ui/Toaster";
import type { GameClient } from "@/lib/types";
import { HallNotice } from "./HallNotice";
import { Lobby } from "./Lobby";

const AuctionRoom = dynamic(() => import("./AuctionRoom"), { ssr: false, loading: () => <HallNotice busy title="Opening the hall" /> });
const LineupScreen = dynamic(() => import("@/components/season/LineupScreen"), { ssr: false, loading: () => <HallNotice busy title="Fetching your team sheet" /> });
const SeasonScreen = dynamic(() => import("@/components/season/SeasonScreen"), { ssr: false, loading: () => <HallNotice busy title="Playing the season" /> });

/** The whole game after the front door. Solo play and rooms both end up here. */
export function GameScreen({ client }: { client: GameClient }) {
  const stage = client.state?.stage;
  if (!stage) return <HallNotice busy title="Opening the hall" />;
  return (
    <>
      {stage === "lobby" && <Lobby client={client} />}
      {stage === "auction" && <AuctionRoom client={client} />}
      {stage === "lineups" && <LineupScreen client={client} />}
      {stage === "season" && <SeasonScreen client={client} />}
      {client.status === "reconnecting" && (
        <div role="status" className="fixed inset-x-0 top-0 z-50 flex justify-center">
          <p className="flex items-center gap-2 bg-gold px-5 py-2 font-display font-semibold text-ink cut-bl-10 cut-br-10">
            <Icon name="refresh" size={18} className="motion-safe:animate-spin" /> Lost the line to the hall. Getting it back.
          </p>
        </div>
      )}
      <Toaster />
    </>
  );
}
