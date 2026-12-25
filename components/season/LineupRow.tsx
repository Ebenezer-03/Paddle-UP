"use client";

import { memo } from "react";
import { describe } from "@/components/auction/lotText";
import { Icon } from "@/components/ui/Icon";
import { Rating } from "@/components/ui/Rating";
import { cx } from "@/components/ui/cx";
import { money } from "@/lib/format";
import { player, ratings } from "@/lib/players";
import type { Era } from "@/lib/types";
import { Face } from "./bits";

export interface RowProps {
  id: string;
  /** 1-11 in the order, or null for the bench and the impact spot. */
  spot: number | null;
  era: Era;
  blind: boolean;
  /** His record in the job he is down for, in place of what he is. */
  note?: string;
  price: number;
  captain?: boolean;
  keeper?: boolean;
  picked: boolean;
  /** Somebody else is picked up: this row is a place to put him. */
  inviting: boolean;
  /** How a dragged player would land here. */
  landing: "above" | "below" | "swap" | null;
  lifted: boolean;
  /** Part of what the selectors object to. */
  flagged?: boolean;
}

export const LineupRow = memo(function LineupRow({ id, spot, era, blind, note, price, captain, keeper, picked, inviting, landing, lifted, flagged }: RowProps) {
  const p = player(id);
  return (
    <li
      data-row={id}
      data-flip={id}
      className={cx("group relative flex h-13 items-center transition-colors sm:h-12", picked ? "bg-violet" : landing === "swap" ? "bg-line" : "hover:bg-raised", lifted && "opacity-35")}
    >
      {(landing === "above" || landing === "below") && <span aria-hidden className={cx("absolute inset-x-0 z-10 h-[3px] bg-lilac", landing === "above" ? "-top-0.5" : "-bottom-0.5")} />}
      <span data-grip className={cx("grid h-full w-8 shrink-0 cursor-grab touch-none place-items-center", picked ? "text-white" : "text-haze group-hover:text-chalk")}>
        <Icon name="drag" size={18} strokeWidth={3} />
      </span>
      <button
        type="button"
        data-pick={id}
        aria-pressed={picked}
        aria-label={`${spot ? `${spot}, ` : ""}${p.name}, ${describe(p)}${note ? `, ${note}` : ""}${p.overseas ? ", overseas" : ""}${captain ? ", captain" : ""}${keeper ? ", keeper" : ""}${blind ? "" : `, rated ${ratings(p, era).ovr}`}, ${money(price)}`}
        className="flex h-full min-w-0 flex-1 select-none items-center gap-2.5 pr-2 text-left focus-visible:outline-offset-[-3px]"
      >
        {spot !== null && <span className={cx("w-5 text-center font-display text-lg font-bold", picked ? "text-white" : "text-haze")}>{spot}</span>}
        <Face id={id} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-medium leading-tight">{p.name}</span>
            {captain && <Badge title="Captain">C</Badge>}
            {keeper && <Badge title="Keeper">WK</Badge>}
            {p.overseas && <Icon name="plane" size={14} className={cx("shrink-0", flagged ? "text-stop" : picked ? "text-white" : "text-haze")} />}
          </span>
          <span className={cx("block truncate text-[0.8125rem] leading-tight", picked ? "text-white" : "text-haze")}>{inviting ? "Tap to swap here" : (note ?? describe(p))}</span>
        </span>
        <span className={cx("font-narrow shrink-0 text-[0.9rem] font-semibold", picked ? "text-white" : "text-gold")}>{money(price)}</span>
        <Rating size="sm" value={blind ? null : ratings(p, era).ovr} />
      </button>
    </li>
  );
});

function Badge({ children, title }: { children: string; title: string }) {
  return (
    <span title={title} className="shrink-0 bg-chalk px-1.5 font-display text-xs font-bold leading-[1.15rem] text-ink cut-tr-4 cut-bl-4">
      {children}
    </span>
  );
}
