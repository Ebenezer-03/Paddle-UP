"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { HallBackdrop } from "@/components/ui/HallBackdrop";
import { toast } from "@/components/ui/Toaster";
import { leader, seatOf } from "@/lib/auction/rules";
import { sfx, soundPrefs } from "@/lib/audio";
import type { GameClient, TeamId } from "@/lib/types";
import { HallStage } from "./HallStage";
import { LotActions } from "./LotDetails";
import { LotPanel } from "./LotPanel";
import { Talk } from "./Talk";
import { TeamsDialog } from "./TeamsDialog";
import { TopBar, toggleSound } from "./TopBar";
import { useAuctionFx } from "./useAuctionFx";

/** The auction itself: the hall across the top, the lot below it, everybody's purse in between. */
export default function AuctionRoom({ client }: { client: GameClient }) {
  const [openTeam, setOpenTeam] = useState<TeamId | null>(null);
  const [talkOpen, setTalkOpen] = useState(false);
  const [readTo, setReadTo] = useState(() => client.state?.talk.at(-1)?.id ?? 0);
  useAuctionFx(client);

  const state = client.state!;
  const auction = state.auction!;
  const lastTalk = state.talk.at(-1)?.id ?? 0;
  const unread = talkOpen ? 0 : state.talk.filter((t) => t.id > readTo && t.from !== client.me?.name).length;

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    const el = e.target as HTMLElement;
    if (el.closest("input, textarea, select, [contenteditable]")) return;
    const key = e.key.toLowerCase();
    if (key === "t") setOpenTeam((t) => (t ? null : (client.team ?? state.seats[0].team)));
    else if (key === "m") toggleSound(soundPrefs().fx || soundPrefs().voice);
    else if (key === " " || key === "p") {
      if (key === " " && el.closest("button, a, summary")) return; // Space already presses the focused control
      e.preventDefault();
      if (e.repeat) return;
      // One way to bid: the key presses the button. The phone's copy is in the page too, but hidden here.
      if (key === " ") return [...document.querySelectorAll<HTMLButtonElement>("[data-raise]")].find((button) => button.checkVisibility())?.click();
      const { lot } = auction;
      const team = client.team;
      if (!lot || !team || !seatOf(state, team) || auction.phase !== "bidding" || leader(lot)?.team === team) return;
      sfx.pass();
      void client.send({ type: "pass", lot: lot.n }).then((r) => {
        if (!r.ok) {
          sfx.denied();
          toast(r.message, "bad");
        }
      });
    }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <div className="hall relative isolate flex min-h-dvh flex-col lg:h-dvh lg:min-h-[44rem]">
      <HallBackdrop />
      <TopBar
        client={client}
        unread={unread}
        onTeams={() => setOpenTeam(client.team ?? state.seats[0].team)}
        onTalk={() => {
          setReadTo(lastTalk);
          setTalkOpen(true);
        }}
      />
      <main className="flex min-h-0 flex-1 flex-col">
        <div className="flex h-[17rem] min-h-0 flex-col sm:h-[20rem] lg:h-auto lg:flex-1 [&>*]:flex-1">
          <HallStage client={client} onOpenTeam={setOpenTeam} />
        </div>
        <div className="px-3 pb-44 pt-2 lg:px-4 lg:pb-4">
          <LotPanel client={client} />
        </div>
      </main>
      {/* On phones the paddle stays under the thumb. */}
      {auction.lot && auction.phase !== "set-intro" && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden">
          <LotActions client={client} />
        </div>
      )}
      <TeamsDialog client={client} team={openTeam} onSelect={setOpenTeam} onClose={() => setOpenTeam(null)} />
      <Dialog
        open={talkOpen}
        onClose={() => {
          setReadTo(lastTalk);
          setTalkOpen(false);
        }}
        title="Table talk"
        side
      >
        <Talk client={client} className="h-full" />
      </Dialog>
    </div>
  );
}
