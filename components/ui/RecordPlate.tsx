import type { Player } from "@/lib/types";
import { mark } from "@/lib/record";
import { cx } from "./cx";

/** The career figure he walks in with, on a plate at the corner of his portrait. */
export function RecordPlate({ player, className }: { player: Player; className?: string }) {
  const { value, unit } = mark(player);
  return (
    <p className={cx("bg-chalk px-3 py-2 text-right font-display leading-none text-ink cut-tr-12 cut-bl-12", className)}>
      <b className="block text-2xl font-bold leading-none">{value}</b>
      <span className="mt-0.5 block text-xs font-semibold leading-none">{unit}</span>
    </p>
  );
}
