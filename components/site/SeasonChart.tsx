"use client";

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ticks, type Craft, type SeasonPoint } from "./chart";

const WORDS = {
  bat: { total: "Runs", rate: "Strike rate", color: "#007da8", digits: 1, unit: "run" },
  bowl: { total: "Wickets", rate: "Economy", color: "#b84300", digits: 2, unit: "wicket" },
} as const;

/** Joins neighbouring values; a gap in the data is a gap in the line. */
function path(values: (number | null)[], x: (i: number) => number, y: (v: number) => number): string {
  return values.map((v, i) => (v === null ? "" : `${i && values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`)).join("");
}

/**
 * Two small charts over one row of seasons: how much, and how quickly, with the league average
 * behind the second. Point, tap or use the arrow keys to read a season. The table below has every figure.
 */
export function SeasonChart({ points, craft, name }: { points: SeasonPoint[]; craft: Craft; name: string }) {
  const id = useId();
  const [at, setAt] = useState<number | null>(null);
  const w = WORDS[craft];
  const n = points.length;
  const x = (i: number) => ((i + 0.5) / n) * 100;

  const totals = ticks(Math.max(...points.map((p) => p.total ?? 0)));
  const top = totals[totals.length - 1];
  const best = points.reduce((b, p, i) => ((p.total ?? 0) > (points[b].total ?? 0) ? i : b), 0);

  const seen = points.flatMap((p) => (p.rate === null ? [p.league] : [p.rate, p.league]));
  const grain = craft === "bat" ? 20 : 2;
  const lo = Math.floor(Math.min(...seen) / grain) * grain;
  const hi = Math.max(lo + grain, Math.ceil(Math.max(...seen) / grain) * grain);
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100;
  const rates = Array.from({ length: (hi - lo) / grain + 1 }, (_, i) => lo + i * grain).filter((_, i, all) => all.length <= 5 || i % 2 === 0);

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * n))));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (e.key === "Escape") setAt(null);
    if (!step) return;
    e.preventDefault();
    setAt(at === null ? (step > 0 ? 0 : n - 1) : Math.min(n - 1, Math.max(0, at + step)));
  };
  const p = at === null ? null : points[at];
  const band = at !== null && <span className="absolute inset-y-0 bg-mist" style={{ left: `${(at / n) * 100}%`, width: `${100 / n}%` }} />;

  return (
    <figure aria-labelledby={`${id}-title`}>
      <figcaption id={`${id}-title`} className="font-display text-2xl font-bold">
        {craft === "bat" ? "Runs and strike rate, season by season" : "Wickets and economy, season by season"}
      </figcaption>
      <p aria-live="polite" className="nums mt-2 min-h-12 text-slate sm:min-h-6">
        {p ? (
          p.total === null ? (
            <>
              <strong className="text-ink">{p.season}</strong> Did not play
            </>
          ) : (
            <>
              <strong className="text-ink">
                {p.season}, {p.team}: {p.total} {w.unit}
                {p.total === 1 ? "" : "s"}
                {p.rate !== null && `, ${w.rate.toLowerCase()} ${p.rate.toFixed(w.digits)}`}
              </strong>{" "}
              ({p.detail}; league {p.league.toFixed(w.digits)})
            </>
          )
        ) : (
          "Point at a season to read it."
        )}
      </p>

      <div tabIndex={0} role="group" aria-label={`${name}, ${w.total.toLowerCase()} and ${w.rate.toLowerCase()} by season. Use the left and right arrow keys.`} onKeyDown={onKeyDown} onBlur={() => setAt(null)} className="mt-4 pl-10 focus-visible:outline-offset-4">
        <div className="relative" onPointerMove={pick} onPointerDown={pick} onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}>
          <p className="-ml-10 mb-3 font-display font-semibold">{w.total}</p>
          <div className="relative h-52">
            {band}
            {totals.map((t) => (
              <span key={t} className="absolute inset-x-0 border-t border-ghost" style={{ bottom: `${(t / top) * 100}%` }}>
                <span className="font-narrow absolute -left-10 w-8 -translate-y-1/2 text-right text-[0.8rem] text-slate">{t}</span>
              </span>
            ))}
            {points.map((q, i) =>
              q.total ? (
                <span key={q.season} className="absolute bottom-0 flex justify-center px-px" style={{ left: `${(i / n) * 100}%`, width: `${100 / n}%`, height: `${(q.total / top) * 100}%` }}>
                  {i === best && <span className="font-narrow absolute bottom-full pb-0.5 text-[0.95rem] font-semibold">{q.total}</span>}
                  <span className="h-full w-[72%] max-w-6 cut-tr-4" style={{ background: w.color }} />
                </span>
              ) : null,
            )}
          </div>

          <div className="-ml-10 mb-3 mt-8 flex flex-wrap items-center gap-x-6 gap-y-1">
            <p className="mr-auto font-display font-semibold">{w.rate}</p>
            <span className="flex items-center gap-2 text-[0.9rem] text-slate">
              <span aria-hidden className="h-0.5 w-5" style={{ background: w.color }} />
              {name}
            </span>
            <span className="flex items-center gap-2 text-[0.9rem] text-slate">
              <span aria-hidden className="h-0.5 w-5 bg-[#9aa1ad]" />
              League average
            </span>
          </div>
          <div className="relative h-36">
            {band}
            {rates.map((t) => (
              <span key={t} className="absolute inset-x-0 border-t border-ghost" style={{ top: `${y(t)}%` }}>
                <span className="font-narrow absolute -left-10 w-8 -translate-y-1/2 text-right text-[0.8rem] text-slate">{t}</span>
              </span>
            ))}
            <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
              <path d={path(points.map((q) => q.league), x, y)} fill="none" stroke="#9aa1ad" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
              <path d={path(points.map((q) => q.rate), x, y)} fill="none" stroke={w.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </svg>
            {points.map(
              (q, i) =>
                q.rate !== null && <span key={q.season} className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-paper" style={{ left: `${x(i)}%`, top: `${y(q.rate)}%`, background: w.color }} />,
            )}
          </div>
          <div aria-hidden className="font-narrow mt-3 flex text-center text-[0.8rem] text-slate">
            {points.map((q, i) => (
              <span key={q.season} className={at === i ? "min-w-0 flex-1 font-bold text-ink" : "min-w-0 flex-1"}>
                <span className={n > 11 ? "max-sm:hidden" : undefined}>{q.season}</span>
                {n > 11 && <span className="sm:hidden">{String(q.season).slice(2)}</span>}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
