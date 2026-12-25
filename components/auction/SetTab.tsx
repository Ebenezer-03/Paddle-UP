"use client";

import { Crest } from "@/components/ui/Crest";
import { PlayerPhoto } from "@/components/ui/PlayerPhoto";
import { cx } from "@/components/ui/cx";
import { money } from "@/lib/format";
import { basePrice, player } from "@/lib/players";
import type { GameState } from "@/lib/types";

/** Everyone in the current set: gone, on the block, still to come. */
export function SetTab({ state }: { state: GameState }) {
  const a = state.auction!;
  const set = a.sets[a.cursor.set];
  if (!set) return null;
  const done = new Map(a.results.filter((r) => r.set === a.cursor.set).map((r) => [r.player, r]));
  const later = a.sets.slice(a.cursor.set + 1, a.cursor.set + 5);
  const names = [...set.players].sort((x, y) => player(x).name.localeCompare(player(y).name));
  return (
    <div className="pt-3">
      <ul className="font-narrow text-[0.95rem]">
        {names.map((id) => {
          const p = player(id);
          const r = done.get(id);
          const on = a.lot?.player === id && !r;
          return (
            <li key={id} className={cx("flex items-center gap-2.5 border-b border-line/60 py-1.5", r && "text-haze", on && "bg-raised")}>
              <span className={cx("block h-9 w-7 shrink-0 overflow-hidden cut-tl-6 cut-br-6", r && "opacity-50")}>
                <PlayerPhoto player={p} thumb />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
              {r ? (
                r.team ? (
                  <span className="flex items-center gap-2">
                    <Crest team={r.team} size={18} /> {money(r.price)}
                  </span>
                ) : (
                  <span>Unsold</span>
                )
              ) : on ? (
                <span className="pr-2 font-semibold text-gold">On the block</span>
              ) : (
                <span className="text-haze">Base {money(basePrice(p, state.config.era))}</span>
              )}
            </li>
          );
        })}
      </ul>
      {later.length > 0 && <p className="mt-3 text-sm text-haze">Then: {later.map((s) => s.name).join(", ")}.</p>}
    </div>
  );
}
