"use client";

import { useRef, useState } from "react";
import { toast } from "@/components/ui/Toaster";
import { leader, nextBid } from "@/lib/auction/rules";
import { sfx } from "@/lib/audio";
import type { ActionError, Bid, GameClient } from "@/lib/types";

/** After this long without an answer the button works again. Pressing twice for one price is harmless. */
const PATIENCE = 2_500;

/** Not mistakes: somebody was quicker, or your own first press already counted. The screen shows which. */
const QUIET: ReadonlySet<ActionError> = new Set(["bid-too-low", "already-leading"] as const);

interface Press {
  lot: number;
  amount: number;
  answered: boolean;
}

export interface Raise {
  /** Raise to this amount, the one on the button when it was pressed. */
  press(amount: number): void;
  /** On its way to the auctioneer, and nobody has taken that price yet. */
  waiting: boolean;
  /** The bid that beat your last press to the same price, while it is still news. */
  beatenBy: Bid | null;
}

/**
 * The paddle. Any number of people may press for the same price at once: the auctioneer takes the first
 * and turns the rest away. As soon as the price moves the button is live again for the next one, whether
 * or not our own answer has come back.
 */
export function useRaise(client: GameClient): Raise {
  const [last, setLast] = useState<Press | null>(null);
  const count = useRef(0);
  const lot = client.state?.auction?.lot ?? null;
  const mine = lot && last?.lot === lot.n ? last : null;
  const next = lot && nextBid(lot);

  const waiting = !!mine && !mine.answered && mine.amount === next;
  const beaten = mine && leader(lot)?.team !== client.team && lot?.bids.slice(-3).find((bid) => bid.amount === mine.amount && bid.team !== client.team);

  const press = async (amount: number) => {
    if (!lot || waiting) return;
    const id = ++count.current;
    // The price moved between the finger going down and coming up. They never agreed to pay the new one.
    const late = amount !== next;
    setLast({ lot: lot.n, amount, answered: late });
    if (late) return;
    const settle = () => {
      if (id === count.current) setLast((press) => press && { ...press, answered: true });
    };
    const giveUp = setTimeout(settle, PATIENCE);
    const result = await client.send({ type: "bid", lot: lot.n, amount });
    clearTimeout(giveUp);
    settle();
    if (result.ok || QUIET.has(result.error)) return;
    sfx.denied();
    toast(result.message, "bad");
  };

  return { press: (amount) => void press(amount), waiting, beatenBy: beaten || null };
}
