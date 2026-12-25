"use client";

import { useEffect, useRef } from "react";
import { leader } from "@/lib/auction/rules";
import { hush, say, sfx, startMurmur, stopMurmur } from "@/lib/audio";
import { spokenMoney } from "@/lib/format";
import { player } from "@/lib/players";
import { TEAMS } from "@/lib/teams";
import type { AuctionPhase, GameClient } from "@/lib/types";
import { useHammerCall } from "./useHammerCall";

/** Base price, in lakh, that earns the bigger fanfare. */
const MARQUEE = 200;

interface Seen {
  lot: number;
  bids: number;
  phase: AuctionPhase | null;
  results: number;
}

/**
 * The room's sound: paddles, gavel, applause, and an auctioneer who names the price whenever the
 * bidding pauses for breath. Works from state changes, so it is the same solo and in rooms.
 */
export function useAuctionFx(client: GameClient) {
  const seen = useRef<Seen>({ lot: 0, bids: 0, phase: null, results: 0 });
  const priceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const state = client.state;
  const auction = state?.auction ?? null;
  const fast = (client.solo?.speed ?? 1) > 1;
  const call = useHammerCall(client);

  useEffect(() => {
    startMurmur();
    return () => {
      stopMurmur();
      hush();
      clearTimeout(priceTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!state || !auction) return;
    const was = seen.current;
    const lot = auction.lot;
    const now: Seen = { lot: lot?.n ?? was.lot, bids: lot?.bids.length ?? 0, phase: auction.phase, results: auction.results.length };
    seen.current = now;
    if (was.phase === null) return; // joined mid-way: start quietly

    // A skip settles many lots at once; one gavel is enough.
    if (now.results - was.results > 1) {
      clearTimeout(priceTimer.current);
      hush();
      sfx.gavel();
      return;
    }

    if (auction.phase !== was.phase || now.lot !== was.lot) {
      if (auction.phase === "set-intro") {
        const set = auction.sets[auction.cursor.set];
        if (set) say(`Next set. ${set.name}.`);
      } else if (auction.phase === "reveal" && lot) {
        const p = player(lot.player);
        sfx.reveal(lot.base >= MARQUEE);
        if (!fast) say(`${p.name}. Base price, ${spokenMoney(lot.base)}.`);
      } else if (auction.phase === "sold") {
        clearTimeout(priceTimer.current);
        const r = auction.results.at(-1)!;
        sfx.gavel();
        sfx.applause(Math.min(1, r.price / 1200));
        say(`Sold! ${TEAMS[r.team!].name}. ${spokenMoney(r.price)}.`);
      } else if (auction.phase === "unsold") {
        clearTimeout(priceTimer.current);
        sfx.gavel();
        sfx.unsold();
        say("Unsold.");
      } else if (auction.phase === "rtm-offer") {
        clearTimeout(priceTimer.current);
        sfx.gavel();
        if (auction.rtm) say(`${TEAMS[auction.rtm.team].name}, do you want to use your right to match?`);
      } else if (auction.phase === "rtm-raise") {
        sfx.card();
        if (auction.rtm) say(`They will match. ${TEAMS[auction.rtm.bidder].name}, your final price?`);
      } else if (auction.phase === "rtm-match") {
        sfx.card();
        if (auction.rtm) say(`${spokenMoney(auction.rtm.amount)}. Do you match?`);
      }
    }

    const top = leader(lot);
    if (top && lot && (now.lot !== was.lot || now.bids > was.bids) && auction.phase === "bidding") {
      const mine = top.team === client.team;
      sfx.paddle(mine, top.amount);
      clearTimeout(priceTimer.current);
      if (!fast) priceTimer.current = setTimeout(() => say(`${spokenMoney(top.amount)}, ${mine ? "with you" : TEAMS[top.team].city}.`), 520);
    }
  }, [state, auction, client.team, fast]);

  useEffect(() => {
    if (call !== "once" && call !== "twice") return;
    clearTimeout(priceTimer.current);
    sfx.call(call === "twice");
    say(call === "once" ? "Going once." : "Going twice.");
  }, [call]);
}
