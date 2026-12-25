"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { toast } from "@/components/ui/Toaster";
import { cx } from "@/components/ui/cx";
import { checkBid, climb, jumpBids, leader, maxBid, nextBid, onLadder, seatOf } from "@/lib/auction/rules";
import { sfx } from "@/lib/audio";
import { money } from "@/lib/format";
import { player } from "@/lib/players";
import type { GameAction, GameClient } from "@/lib/types";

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

/** Raise, jump, leave a limit, put the paddle down. One line always says where you stand. */
export function BidControls({ client }: { client: GameClient }) {
  const { act, busy } = useAct(client);
  const [limitOpen, setLimitOpen] = useState(false);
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
      <Standing icon="robot" text={auction.myProxy ? `Bidding for you up to ${money(auction.myProxy)}.` : "Autopilot is running your table."}>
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
  const most = maxBid(state, team);
  const open = auction.phase === "bidding";
  const out = lot.out.includes(team);
  const jumps = jumpBids(lot).filter((a) => a <= most);
  const proxy = auction.myProxy;

  const line = !open
    ? { tone: "text-haze", text: `Bidding opens at ${money(lot.base)}.` }
    : leading
      ? { tone: "text-go", text: `You hold the top bid${proxy && proxy > top!.amount ? `. Limit with the auctioneer: ${money(proxy)}` : ""}.` }
      : !check.ok
        ? { tone: "text-stop", text: check.message }
        : out
          ? { tone: "text-haze", text: "Your paddle is down. You can still come back in." }
          : proxy && proxy >= next
            ? { tone: "text-lilac", text: `The auctioneer bids for you up to ${money(proxy)}.` }
            : { tone: "text-haze", text: `You can go to ${money(most)} for ${lastName(player(lot.player).name)}.` };

  return (
    <div className="@container">
      {limitOpen && open && check.ok ? (
        <LimitPicker
          from={next}
          most={most}
          current={proxy}
          onClose={() => setLimitOpen(false)}
          onSet={async (max) => {
            if (await act({ type: "proxy", lot: lot.n, max })) setLimitOpen(false);
          }}
        />
      ) : (
        <>
          <Button size="lg" icon="paddle" disabled={!check.ok || busy} onClick={() => act({ type: "bid", lot: lot.n, amount: next })} className={cx("w-full text-xl", leading && "bg-go! text-ink! opacity-100!")}>
            {leading ? `Your bid · ${money(top.amount)}` : `Raise for ${money(next)}`}
            {!leading && <Key>Space</Key>}
          </Button>
          <div className="mt-2 grid grid-cols-2 gap-2 @lg:grid-cols-4">
            {[0, 1].map((i) => (
              <Button key={i} size="sm" variant="line" icon="bolt" disabled={!check.ok || busy || !jumps[i]} onClick={() => jumps[i] && act({ type: "bid", lot: lot.n, amount: jumps[i] })} title={i === 0 ? "Jump bid (J)" : "Jump bid"}>
                {jumps[i] ? money(jumps[i]) : "Jump"}
              </Button>
            ))}
            <Button size="sm" variant="line" icon="clock" disabled={!open || !check.ok || busy} onClick={() => setLimitOpen(true)}>
              {proxy ? "Change limit" : "Leave a limit"}
            </Button>
            <Button size="sm" variant="line" icon="close" disabled={!open || leading || out || busy} onClick={() => act({ type: "pass", lot: lot.n })} title="Paddle down (P)">
              {out ? "Paddle is down" : "Paddle down"}
            </Button>
          </div>
        </>
      )}
      <p className={cx("mt-2.5 min-h-6 text-[0.95rem]", line.tone)}>{line.text}</p>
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

/** Pick a ceiling on the ladder; the auctioneer then raises for you one step at a time. */
function LimitPicker({ from, most, current, onSet, onClose }: { from: number; most: number; current: number | null; onSet: (max: number | null) => void; onClose: () => void }) {
  const rungs = [from];
  while (rungs.length < 160 && onLadder(rungs.at(-1)!, climb(rungs.at(-1)!, 1)) && climb(rungs.at(-1)!, 1) <= most) rungs.push(climb(rungs.at(-1)!, 1));
  const start = current ? rungs.findLastIndex((r) => r <= current) : Math.min(rungs.length - 1, 8);
  const [at, setAt] = useState(Math.max(0, start));
  const value = rungs[Math.min(at, rungs.length - 1)];
  return (
    <div className="bg-raised p-4 cut-tr-14 cut-bl-14">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor="limit" className="font-display font-semibold">
          Bid for me up to
        </label>
        <output htmlFor="limit" className="font-display text-2xl font-bold text-gold">
          {money(value)}
        </output>
      </div>
      <input id="limit" type="range" min={0} max={rungs.length - 1} value={at} onChange={(e) => setAt(+e.target.value)} aria-valuetext={money(value)} className="mt-3 h-6 w-full accent-violet-hot" />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => onSet(value)}>
          Leave this limit
        </Button>
        {current !== null && (
          <Button size="sm" variant="line" onClick={() => onSet(null)}>
            Remove limit
          </Button>
        )}
        <Button size="sm" variant="quiet" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

