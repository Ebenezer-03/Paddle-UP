"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { PaddleMark } from "@/components/ui/Crest";
import { Price } from "@/components/ui/Price";
import { cx } from "@/components/ui/cx";

type Side = "you" | "them";
const START = { at: -1, lead: null as Side | null, sold: false };

/**
 * A lot to practise on. The rungs come from the real ladder, worked out on the server. The other
 * table answers every bid until the price passes `limit`.
 */
export function LadderTry({ rungs, limit }: { rungs: number[]; limit: number }) {
  const [lot, setLot] = useState(START);
  const { at, lead, sold } = lot;
  const beaten = at + 1 > limit || at + 1 >= rungs.length;

  useEffect(() => {
    if (lead !== "you" || sold) return;
    const timer = setTimeout(() => setLot((l) => (beaten ? { ...l, sold: true } : { ...l, at: l.at + 1, lead: "them" })), beaten ? 1300 : 750);
    return () => clearTimeout(timer);
  }, [at, lead, sold, beaten]);

  const price = rungs[Math.max(0, at)];
  const next = rungs[at + 1];
  const from = Math.max(0, Math.min(rungs.length - 7, at - 3));
  const words = sold ? (lead === "you" ? "Sold to you" : "Sold to Mumbai") : lead === "you" ? (beaten ? "Going twice" : "Your bid") : lead === "them" ? "Mumbai's bid" : "Base price";

  return (
    <div className="hall relative grid gap-x-10 gap-y-8 bg-hall p-5 cut-24 sm:grid-cols-[13rem_minmax(0,1fr)] sm:p-9">
      <ol aria-hidden className="flex flex-col-reverse gap-1 max-sm:hidden">
        {rungs.slice(from, from + 7).map((r, i) => {
          const here = from + i === Math.max(0, at);
          return (
            <li key={r} className={cx("nums flex h-9 items-center justify-between px-3 font-display font-semibold cut-tr-8 cut-bl-8", here ? "bg-gold text-ink" : from + i < at ? "bg-panel text-haze" : "bg-raised text-chalk")}>
              <Price lakh={r} />
              {from + i > 0 && <span className="text-sm font-medium">+{r - rungs[from + i - 1]} L</span>}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col justify-between gap-6">
        <div className="flex items-start justify-between gap-4">
          <div aria-live="polite">
            <p className="font-display text-xl font-semibold text-haze">{words}</p>
            <p className="nums font-display text-[clamp(3.5rem,9vw,6.5rem)] font-bold leading-none tracking-[-0.03em] text-gold">
              <Price lakh={price} unitClassName="text-[0.4em]" />
            </p>
          </div>
          <div className="flex gap-3 pt-2">
            <PaddleMark team="CSK" size={96} className={cx("transition-transform duration-200 ease-snap", lead === "you" ? "-translate-y-1 -rotate-6" : "translate-y-5 opacity-50")} />
            <PaddleMark team="MI" size={96} className={cx("transition-transform duration-200 ease-snap", lead === "them" ? "-translate-y-1 rotate-6" : "translate-y-5 opacity-50")} />
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          {sold ? (
            <Button size="lg" variant="paper" icon="refresh" onClick={() => setLot(START)}>
              Try it again
            </Button>
          ) : (
            <>
              <Button size="lg" variant="gold" disabled={lead === "you"} onClick={() => setLot({ at: at + 1, lead: "you", sold: false })}>
                {lead === "you" ? "You are leading" : (
                  <span>
                    {at < 0 ? "Open at" : "Bid"} <Price lakh={next} />
                  </span>
                )}
              </Button>
              {lead === "them" && (
                <Button size="lg" variant="line" onClick={() => setLot({ ...lot, sold: true })}>
                  Let him go
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
