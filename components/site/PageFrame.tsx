import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { Facets, type Field } from "./Facets";

/** The hero's silhouette, shorter and folded from flat colour: the top of every inner page. */
export function PageFrame({ field, seed, className, children }: { field: Field; seed: string; className?: string; children: ReactNode }) {
  return (
    <div className="relative mx-3 mt-3 sm:mx-5 sm:mt-5">
      <div className="hero-frame absolute inset-0">
        <Facets field={field} seed={seed} className="size-full" />
      </div>
      <div className={cx("relative mx-auto max-w-[88rem] px-5 pt-28 sm:px-10 sm:pt-36", className)}>{children}</div>
    </div>
  );
}

/** One size for the title of every inner page. */
export const pageTitle = "text-[clamp(2.9rem,8vw,7rem)] leading-[0.92] tracking-[-0.03em]";
