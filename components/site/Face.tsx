import type { Player } from "@/lib/types";
import { Portrait } from "@/components/ui/Portrait";
import { cx } from "@/components/ui/cx";

export type FaceOf = Pick<Player, "id" | "name" | "cc" | "photo">;

/**
 * A portrait that fills its box, for lists where the box changes size with the screen: the
 * browser picks the 120px or the 480px file from `sizes`. Decorative, the name is always beside it.
 */
export function Face({ player, sizes, eager = false, className }: { player: FaceOf; sizes: string; eager?: boolean; className?: string }) {
  if (!player.photo) return <Portrait player={{ ...player, short: player.name }} className={cx("block size-full", className)} />;
  return (
    <picture>
      <img
        src={`/players/${player.id}.webp`}
        srcSet={`/players/s/${player.id}.webp 120w, /players/${player.id}.webp 480w`}
        sizes={sizes}
        width={480}
        height={600}
        alt=""
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        className={cx("block size-full object-cover", className)}
      />
    </picture>
  );
}
