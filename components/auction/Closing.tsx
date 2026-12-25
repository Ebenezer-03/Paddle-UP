"use client";

import { Crest } from "@/components/ui/Crest";
import { PlayerPhoto } from "@/components/ui/PlayerPhoto";
import { money } from "@/lib/format";
import { player } from "@/lib/players";
import type { GameState } from "@/lib/types";

/** The last hammer has fallen: the day's biggest signings before everybody goes to pick a side. */
export function Closing({ state }: { state: GameState }) {
  const { results } = state.auction!;
  const sold = results.filter((r) => r.team);
  const top = [...sold].sort((a, b) => b.price - a.price).slice(0, 8);
  const spent = sold.reduce((n, r) => n + r.price, 0);
  return (
    <div className="min-h-72 lg:min-h-[25.5rem]">
      <h1 className="animate-rise font-stencil text-5xl font-normal uppercase sm:text-7xl">That is the auction</h1>
      <p className="mt-2 text-lg text-haze">
        {sold.length} players sold for {money(spent)}. Next, name your XI.
      </p>
      <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3 lg:grid-cols-8">
        {top.map((r, i) => {
          const p = player(r.player);
          return (
            <li key={r.n} className="animate-rise" style={{ animationDelay: `${120 + i * 60}ms` }}>
              <div className="aspect-4/5 overflow-hidden bg-raised cut-tl-16 cut-br-16">
                <PlayerPhoto player={p} eager />
              </div>
              <p className="mt-2 truncate font-display text-[0.95rem] font-semibold leading-tight">{p.name}</p>
              <p className="font-narrow flex items-center gap-1.5 font-semibold text-gold">
                <Crest team={r.team!} size={18} /> {money(r.price)}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
