"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toaster";
import { cx } from "@/components/ui/cx";
import { checkBid, leader, maxBid, nextBid, seatOf } from "@/lib/auction/rules";
import { sfx } from "@/lib/audio";
import { money } from "@/lib/format";
import { player } from "@/lib/players";
import type { GameAction, GameClient } from "@/lib/types";
import { useRaise } from "./useRaise";

/** Sends an action and says why if it was refused. */
export function useAct(client: GameClient) {
  const [busy, setBusy] = useState(false);
  const act = async (action: GameAction): Promise<boolean> => {
    setBusy(true);
    const r = await client.send(action);
    setBusy(false);
    if (!r.ok) {
      sfx.denied();
      toast(r.message, "bad");
    }
    return r.ok;
  };
  return { act, busy };
}

const Key = ({ children }: { children: string }) => <kbd className="ml-1 hidden bg-black/20 px-1.5 py-0.5 font-sans text-xs font-medium opacity-80 cut-4 xl:inline-block">{children}</kbd>;

/** One button: raise to the next price. The line under it always says where you stand. */
export function BidControls({ client }: { client: GameClient }) {
  const { act, busy } = useAct(client);
  const raise = useRaise(client);
  /** The price on the button when the finger went down, which is the price they mean to pay. */
  const aimed = useRef<number | null>(null);
  const state = client.state!;
  const auction = state.auction!;
  const lot = auction.lot!;
  const team = client.team;
  const seat = seatOf(state, team);
  const top = leader(lot);

  if (!team || !seat)
    return (
      <p className="flex min-h-14 items-center gap-2 text-haze">
        <Icon name="eye" /> You are watching from the gallery.
      </p>
    );
  if (seat.autopilot)
    return (
      <Standing icon="robot" text="Autopilot is running your table.">
        <Button variant="violet" onClick={() => act({ type: "autopilot", on: false })} disabled={busy}>
          Take the paddle back
        </Button>
      </Standing>
    );
  if (seat.done)
    return (
      <Standing icon="check" text="You are done buying. Your table sits out every lot.">
        <Button variant="violet" onClick={() => act({ type: "done", on: false })} disabled={busy}>
          Start buying again
        </Button>
      </Standing>
    );

  const next = nextBid(lot);
  const leading = top?.team === team;
  const check = checkBid(state, team, next);
  const open = auction.phase === "bidding";
  const out = lot.out.includes(team);
  const { beatenBy, waiting } = raise;

  const line = !open
    ? { tone: "text-haze", text: `Bidding opens at ${money(lot.base)}.` }
    : leading
      ? { tone: "text-go", text: "You hold the top bid." }
      : !check.ok
        ? { tone: "text-stop", text: check.message }
        : beatenBy
          ? { tone: "text-gold", text: `${beatenBy.team} got to ${money(beatenBy.amount)} first.` }
          : out
            ? { tone: "text-haze", text: "Your paddle is down. You can still come back in." }
            : { tone: "text-haze", text: `You can go to ${money(maxBid(state, team))} for ${lastName(player(lot.player).name)}.` };

  return (
    <div>
      <Button
        size="lg"
        icon="paddle"
        data-raise
        disabled={!check.ok}
        aria-busy={waiting}
        onPointerDown={() => {
          aimed.current = next;
        }}
        // A click that came from the keyboard has no pointer behind it, and `detail` 0.
        onClick={(e) => raise.press((e.detail && aimed.current) || next)}
        className={cx("w-full touch-manipulation text-xl", leading && "bg-go! text-ink! opacity-100!", waiting && "bg-violet-hot!")}
      >
        {leading ? `Your bid · ${money(top.amount)}` : waiting ? `Bidding ${money(next)}` : `Raise for ${money(next)}`}
        {!leading && !waiting && <Key>Space</Key>}
      </Button>
      <div className="mt-2.5 flex min-h-9 items-center justify-between gap-3">
        <p className={cx("min-w-0 text-[0.95rem] leading-snug", line.tone)}>{line.text}</p>
        {open && !leading && !out && (
          <Button size="sm" variant="quiet" icon="close" disabled={busy} onClick={() => act({ type: "pass", lot: lot.n })} title="Paddle down (P)" className="text-haze">
            Paddle down
          </Button>
        )}
      </div>
    </div>
  );
}

const lastName = (name: string) => name.split(" ").slice(-1)[0];

function Standing({ icon, text, children }: { icon: "robot" | "check"; text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 bg-raised p-4 cut-tr-14 cut-bl-14">
      <Icon name={icon} size={24} className="text-lilac" />
      <p className="min-w-0 flex-1 basis-48">{text}</p>
      {children}
    </div>
  );
}
