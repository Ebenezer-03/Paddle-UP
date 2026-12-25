import type { ReactNode } from "react";
import { Crest } from "@/components/ui/Crest";
import { PlayerPhoto } from "@/components/ui/PlayerPhoto";
import { cx } from "@/components/ui/cx";
import { player } from "@/lib/players";
import type { TeamId } from "@/lib/types";

/**
 * The big panel with the violet edge light. The frame is a layer of its own behind the contents,
 * so a portrait or a scorebug can step over its border instead of being clipped by it.
 */
export function Frame({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <section aria-label={label} className={cx("relative", className)}>
      <div aria-hidden className="edge absolute inset-0 -z-10 cut-16 [--edge-w:2px] [--edge:linear-gradient(120deg,#9d86ff,#302a5c_42%,#5b35e8)] sm:cut-24 sm:[--edge-w:3px]" />
      {children}
    </section>
  );
}

const FACE = {
  xs: "h-[35px] w-7 cut-tl-6 cut-br-6",
  sm: "h-10 w-8 cut-tl-6 cut-br-6",
  md: "h-15 w-12 cut-tl-8 cut-br-8",
  lg: "h-25 w-20 cut-tl-12 cut-br-12",
  xl: "h-40 w-32 cut-tl-16 cut-br-16",
} as const;

/** A player's face in the chamfered crop used everywhere. The name is always printed beside it. */
export function Face({ id, size = "sm", className }: { id: string; size?: keyof typeof FACE; className?: string }) {
  return (
    <span className={cx("block shrink-0 overflow-hidden bg-raised", FACE[size], className)}>
      <PlayerPhoto player={player(id)} thumb={size !== "lg" && size !== "xl"} />
    </span>
  );
}

/** Crest and code: the smallest way to name a side. */
export function Side({ team, size = 22, className }: { team: TeamId; size?: number; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 font-display font-semibold", className)}>
      <Crest team={team} size={size} title={false} />
      {team}
    </span>
  );
}
