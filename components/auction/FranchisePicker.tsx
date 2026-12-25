"use client";

import { useId } from "react";
import { Crest } from "@/components/ui/Crest";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { TEAMS, TEAM_IDS } from "@/lib/teams";
import type { TeamId } from "@/lib/types";

export interface Holder {
  name: string;
  you: boolean;
  ready: boolean;
  online: boolean;
}

/** Ten tables, one choice. In a room, tables somebody else has taken show who sits there. */
export function FranchisePicker({
  label,
  value,
  onPick,
  holders,
  disabled,
  className,
}: {
  label: string;
  value: TeamId | null;
  onPick: (team: TeamId) => void;
  /** Leave out for solo play. */
  holders?: Partial<Record<TeamId, Holder>>;
  disabled?: boolean;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={cx("min-w-0", className)}>
      <legend className="mb-2 font-display text-[0.95rem] font-semibold">{label}</legend>
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {TEAM_IDS.map((id) => {
          const t = TEAMS[id];
          const holder = holders?.[id];
          const taken = !!holder && !holder.you;
          const on = value === id;
          const lit = on || taken;
          return (
            <label
              key={id}
              title={t.name}
              className={cx(
                "edge flex flex-col items-center px-1 pb-2 pt-2.5 text-center transition-transform duration-150 cut-tr-12 cut-bl-12 has-focus-visible:outline-2 has-focus-visible:outline-offset-[-5px]",
                taken || disabled ? "cursor-not-allowed" : "cursor-pointer hover:[--fill:var(--color-raised)]",
                on && "-translate-y-1",
              )}
              style={
                {
                  "--edge": lit ? t.glow : "var(--color-line)",
                  "--edge-w": on ? "2px" : "1px",
                  "--fill": on ? t.color : undefined,
                  color: on ? t.ink : undefined,
                } as React.CSSProperties
              }
            >
              <input type="radio" name={name} value={id} checked={on} disabled={taken || disabled} onChange={() => onPick(id)} className="absolute inset-0 cursor-[inherit] opacity-0" aria-label={taken ? `${t.name}, taken by ${holder.name}` : t.name} />
              <Crest team={id} size={42} title={false} className={cx(taken && !holder.online && "opacity-40")} />
              <span className="mt-1.5 font-display text-[0.95rem] font-bold leading-none">{id}</span>
              {holders && (
                <span className={cx("mt-1.5 flex max-w-full items-center gap-1 text-xs leading-none", !on && (taken ? "text-chalk" : "text-haze"))}>
                  <span className="truncate">{holder ? (holder.you ? "You" : holder.name) : "Free"}</span>
                  {holder?.ready && <Icon name="check" size={12} title="Ready" className={on ? undefined : "text-go"} />}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
