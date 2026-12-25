"use client";

import { Button } from "@/components/ui/Button";
import { Crest } from "@/components/ui/Crest";
import { climb, maxBid } from "@/lib/auction/rules";
import { money } from "@/lib/format";
import { player } from "@/lib/players";
import { TEAMS } from "@/lib/teams";
import type { GameClient } from "@/lib/types";
import { useAct } from "./BidControls";
import { useClock } from "./useClock";

/** Right to match, played out in up to three steps between the old franchise and the buyer. */
export function RtmControls({ client }: { client: GameClient }) {
  const { act, busy } = useAct(client);
  const now = useClock(client, 250);
  const state = client.state!;
  const auction = state.auction!;
  const lot = auction.lot!;
  const { team: old, bidder, amount } = auction.rtm!;
  const name = player(lot.player).name;
  const secs = Math.max(0, Math.ceil((auction.phaseEndsAt - (auction.pausedAt ?? now)) / 1000));
  const seat = (t: string) => state.seats.find((s) => s.team === t);
  const iAct = (t: string) => client.team === t && !seat(t)?.autopilot;

  let title: string;
  let body: string;
  let buttons: React.ReactNode = null;
  if (auction.phase === "rtm-offer") {
    title = `${TEAMS[old].name} can match`;
    body = `${name} played for them last. They hold a right-to-match card and have ${secs} s to use it at ${money(amount)}.`;
    if (iAct(old)) {
      title = "Bring him home?";
      body = `${name} was yours. Play a right-to-match card and ${TEAMS[bidder].name} get one chance to raise the price before you sign him. ${secs} s left.`;
      buttons = (
        <>
          <Button icon="paddle" disabled={busy} onClick={() => act({ type: "rtm-offer", lot: lot.n, use: true })}>
            Use the card
          </Button>
          <Button variant="line" disabled={busy} onClick={() => act({ type: "rtm-offer", lot: lot.n, use: false })}>
            Let him go
          </Button>
        </>
      );
    }
  } else if (auction.phase === "rtm-raise") {
    title = `${TEAMS[bidder].name} get one last word`;
    body = `${TEAMS[old].name} played the card. The buyer may name a final price above ${money(amount)}. ${secs} s left.`;
    if (iAct(bidder)) {
      title = "Name your final price";
      body = `${TEAMS[old].name} played a right-to-match card. Go high enough and they may let him go. Stand pat and he is theirs at ${money(amount)}. ${secs} s left.`;
      const most = maxBid(state, bidder);
      const offers = [2, 6, 12].map((n) => climb(amount, n)).filter((a) => a <= most);
      buttons = (
        <>
          {offers.map((a) => (
            <Button key={a} size="sm" disabled={busy} onClick={() => act({ type: "rtm-raise", lot: lot.n, amount: a })}>
              {money(a)}
            </Button>
          ))}
          <Button size="sm" variant="line" disabled={busy} onClick={() => act({ type: "rtm-raise", lot: lot.n, amount: null })}>
            Stand pat
          </Button>
        </>
      );
    }
  } else {
    title = `Will ${TEAMS[old].name} match ${money(amount)}?`;
    body = `The price went up. They match it or ${name} goes to ${TEAMS[bidder].name}. ${secs} s left.`;
    if (iAct(old))
      buttons = (
        <>
          <Button disabled={busy} onClick={() => act({ type: "rtm-match", lot: lot.n, match: true })}>
            Match {money(amount)}
          </Button>
          <Button variant="line" disabled={busy} onClick={() => act({ type: "rtm-match", lot: lot.n, match: false })}>
            Let him go
          </Button>
        </>
      );
  }

  return (
    <div className="animate-rise bg-raised p-4 cut-tr-14 cut-bl-14" role="group" aria-label="Right to match">
      <div className="flex gap-4">
        <Crest team={auction.phase === "rtm-raise" ? bidder : old} size={52} title={false} className="shrink-0" />
        <div className="min-w-0">
          <h3 className="text-xl">{title}</h3>
          <p className="mt-1 text-[0.95rem] text-haze">{body}</p>
        </div>
      </div>
      {buttons && <div className="mt-3 flex flex-wrap gap-2">{buttons}</div>}
    </div>
  );
}
