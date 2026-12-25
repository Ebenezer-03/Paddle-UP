"use client";

import { PlayerPhoto } from "@/components/ui/PlayerPhoto";
import { Rating } from "@/components/ui/Rating";
import { cx } from "@/components/ui/cx";
import { player, ratings } from "@/lib/players";
import { TEAMS } from "@/lib/teams";
import type { GameState } from "@/lib/types";

/** The player under the hammer, with the verdict stamped across him when it falls. */
export function LotPortrait({ state, className }: { state: GameState; className?: string }) {
  const auction = state.auction!;
  const lot = auction.lot!;
  const p = player(lot.player);
  const r = ratings(p, state.config.era);
  const result = auction.phase === "sold" || auction.phase === "unsold" ? auction.results.at(-1) : undefined;
  const buyer = result?.team ? TEAMS[result.team] : null;
  return (
    <div className={cx("relative", className)}>
      <div key={lot.n} className="relative aspect-4/5 animate-[walk-in_520ms_var(--ease-out-quint)_both] overflow-hidden bg-raised cut-tl-24 cut-br-24">
        <PlayerPhoto player={p} alt={`Portrait of ${p.name}`} eager />
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-t from-[#0c0a1d]/85 to-transparent" />
        <span className="absolute bottom-2.5 left-3 font-display text-sm font-semibold text-white">{p.country}</span>
        {auction.phase === "unsold" && <span aria-hidden className="absolute inset-0 bg-[#0c0a1d]/60" />}
      </div>
      <Rating value={state.config.blind ? null : r.ovr} size="lg" className="absolute! -right-2 -top-2" />
      {(buyer || auction.phase === "unsold") && (
        <p aria-hidden className="absolute inset-x-[-14px] bottom-[16%] animate-stamp text-center font-stencil text-[2.9rem] uppercase leading-none" style={{ color: buyer?.ink ?? "var(--color-ink)" }}>
          <span className="inline-block px-4 pb-1.5 pt-2 cut-tr-12 cut-bl-12" style={{ background: buyer?.color ?? "var(--color-chalk)" }}>
            {buyer ? "Sold" : "Unsold"}
          </span>
        </p>
      )}
    </div>
  );
}
