"use client";

import { useMemo } from "react";
import { Crest } from "@/components/ui/Crest";
import { Price } from "@/components/ui/Price";
import { cx } from "@/components/ui/cx";
import { leader } from "@/lib/auction/rules";
import { valuations } from "@/lib/auction/value";
import { money } from "@/lib/format";
import { player, ratings } from "@/lib/players";
import { TEAMS, franchise } from "@/lib/teams";
import type { AuctionState, GameClient, GameState } from "@/lib/types";
import { BidControls } from "./BidControls";
import { RtmControls } from "./RtmControls";
import { age, describe } from "./lotText";

export const isRtm = (a: AuctionState) => a.phase === "rtm-offer" || a.phase === "rtm-raise" || a.phase === "rtm-match";
export const isSettled = (a: AuctionState) => a.phase === "sold" || a.phase === "unsold";

/** Market value of the player on the block, worked out once per lot. */
function useMarket(state: GameState): number | null {
  const { lot, results } = state.auction!;
  const id = lot?.player;
  const sold = results.length;
  // Bids change the state many times a lot; the market only moves when a player leaves it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (id && !state.config.blind ? (valuations(state)[id] ?? null) : null), [id, sold]);
}

export function LotDetails({ client, still }: { client: GameClient; still?: boolean }) {
  const state = client.state!;
  const auction = state.auction!;
  const lot = auction.lot!;
  const p = player(lot.player);
  const top = leader(lot);
  const years = age(p);
  const market = useMarket(state);
  const result = isSettled(auction) ? auction.results.at(-1) : undefined;
  const club = p.lastTeam ?? p.teams.at(-1)!;
  const fee = p.prices.at(-1);

  return (
    <div className="min-w-0">
      <h1 key={lot.n} className="animate-rise text-[2rem] sm:text-[2.6rem]">
        {p.name}
      </h1>
      <p className="mt-1.5 text-haze">
        {describe(p)}
        {years !== null && `, ${years}`}
        {!p.capped && ", uncapped"}
      </p>

      <dl className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-y border-line py-3">
        <div className="flex items-center gap-3">
          <Crest team={club} size={34} title={false} />
          <div>
            <dt className="text-sm leading-tight text-haze">Last with</dt>
            <dd className="font-display font-semibold leading-tight">{franchise(club).name}</dd>
          </div>
        </div>
        <div className="text-right">
          <dt className="text-sm leading-tight text-haze">Base price</dt>
          <dd className="font-display font-semibold leading-tight">{money(lot.base)}</dd>
        </div>
      </dl>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-stretch gap-4">
        <div aria-live="polite" aria-atomic="true">
          <p className="text-sm text-haze">{result ? (result.team ? "Hammer price" : "No sale") : top ? "Current bid" : "Opening bid"}</p>
          <p key={top?.amount ?? 0} className={cx("mt-1 font-display text-[2.9rem] font-bold leading-none sm:text-[3.4rem]", top ? "animate-pop text-gold" : "text-chalk")}>
            <Price lakh={result?.team ? result.price : (top?.amount ?? lot.base)} />
          </p>
          <p className="mt-2 flex min-h-7 items-center gap-2 font-display font-semibold" style={{ color: top ? TEAMS[top.team].glow : undefined }}>
            {top ? (
              <>
                <Crest team={top.team} size={24} title={false} />
                {TEAMS[top.team].name}
              </>
            ) : (
              <span className="text-haze">Waiting for a paddle</span>
            )}
          </p>
        </div>
        <div className="edge flex min-w-32 flex-col justify-center px-4 py-3 cut-tr-12 cut-bl-12">
          <p className="text-sm text-haze">{market ? "Expected" : fee ? `Fee in ${fee.season}` : "Rating"}</p>
          <p className="mt-1 whitespace-nowrap font-display text-xl font-semibold">{market ? range(market) : fee ? money(fee.price) : state.config.blind ? "Hidden" : ratings(p, state.config.era).ovr}</p>
          {market && fee && <p className="mt-1 whitespace-nowrap text-sm text-haze">{`${money(fee.price)} in ${fee.season}`}</p>}
        </div>
      </div>

      {!still && (
        <div className="mt-4 hidden lg:block">
          <LotActions client={client} />
        </div>
      )}
    </div>
  );
}

/** The right controls for the moment. Desktop shows them in the panel, phones in a bar at the bottom. */
export function LotActions({ client }: { client: GameClient }) {
  const auction = client.state!.auction!;
  if (isSettled(auction)) return <Verdict state={client.state!} />;
  if (isRtm(auction)) return <RtmControls client={client} />;
  return <BidControls client={client} />;
}

/** ₹11-14 Cr: an honest range rather than false precision. */
function range(lakh: number): string {
  const lo = lakh * 0.85;
  const hi = lakh * 1.15;
  if (hi < 100) return `₹${Math.round(lo / 5) * 5}-${Math.round(hi / 5) * 5} L`;
  const f = (n: number) => (n >= 1000 ? Math.round(n / 100).toString() : (Math.round(n / 50) / 2).toString());
  return f(lo) === f(hi) ? `₹${f(hi)} Cr` : `₹${f(lo)}-${f(hi)} Cr`;
}

function Verdict({ state }: { state: GameState }) {
  const auction = state.auction!;
  const r = auction.results.at(-1)!;
  const name = player(r.player).name;
  if (!r.team)
    return (
      <p className="animate-rise bg-raised p-4 text-lg cut-tr-14 cut-bl-14">
        No paddle for {name}. {auction.lot?.accelerated ? "He goes home unsold." : "He may come back in the accelerated round."}
      </p>
    );
  const t = TEAMS[r.team];
  return (
    <div className="flex animate-rise items-center gap-4 p-4 cut-tr-14 cut-bl-14" style={{ background: t.color, color: t.ink }}>
      <Crest team={r.team} size={56} title={false} className="shrink-0" />
      <p className="text-lg leading-snug">
        <strong className="font-display text-xl">
          {r.via === "rtm" ? "Matched and signed by" : "Sold to"} {t.name}
        </strong>
        <br />
        {r.under ? `${TEAMS[r.under].name} dropped out after ${r.bids} ${r.bids === 1 ? "bid" : "bids"}.` : "Nobody else came in."}
      </p>
    </div>
  );
}
