import Image from "next/image";
import type { Player } from "@/lib/types";
import { Portrait } from "./Portrait";
import { cx } from "./cx";

/**
 * Fills its box (give the parent a size and a 4:5 ratio). Decorative by default, because the
 * name is nearly always printed next to it; pass `alt` where it is not.
 * `thumb` loads the 120×150 file: use it below ~72px wide.
 */
export function PlayerPhoto({ player, thumb = false, alt = "", eager = false, className }: { player: Player; thumb?: boolean; alt?: string; eager?: boolean; className?: string }) {
  if (!player.photo) return <Portrait player={player} label={alt || undefined} className={cx("block size-full", className)} />;
  return (
    <Image
      src={thumb ? `/players/s/${player.id}.webp` : `/players/${player.id}.webp`}
      alt={alt}
      width={thumb ? 120 : 480}
      height={thumb ? 150 : 600}
      unoptimized
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      draggable={false}
      className={cx("block size-full object-cover", className)}
    />
  );
}
