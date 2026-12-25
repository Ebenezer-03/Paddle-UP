"use client";

import { Crest } from "@/components/ui/Crest";
import { cx } from "@/components/ui/cx";
import { ordinal } from "@/lib/format";
import { TEAMS } from "@/lib/teams";
import type { SeasonStage, TeamId } from "@/lib/types";
import type { SeasonBook } from "./book";
import { scoreText, STAGE_NAME } from "./facts";

/** Where a place in the bracket comes from while nobody has earned it yet. */
const FROM: Partial<Record<SeasonStage, [string, string]>> = {
  qualifier2: ["Loser of Qualifier 1", "Winner of the Eliminator"],
  final: ["Winner of Qualifier 1", "Winner of Qualifier 2"],
};

/** The play-offs. Fills in as results come; `decided` counts matches with a result, league included. */
export function Bracket({ book, decided, next, mine, onOpen }: { book: SeasonBook; decided: number; next: number | null; mine: TeamId | null; onOpen: (i: number) => void }) {
  const { result } = book;
  const n = result.leagueMatches;
  const count = result.matches.length - n;
  const node = (i: number, className?: string) => <Tie key={i} book={book} index={n + i} decided={decided} next={next === n + i} mine={mine} onOpen={onOpen} className={className} />;
  if (count === 1) return <div className="mx-auto w-full max-w-md">{node(0)}</div>;
  if (count === 3)
    return (
      <div className="grid items-center gap-4 md:grid-cols-[1fr_3rem_1fr] md:gap-0">
        <div className="grid gap-4 md:gap-16">{node(0)}{node(1)}</div>
        <Wires d="M0 25H50V75H0M50 50H100" />
        {node(2)}
      </div>
    );
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_3rem_1fr_3rem_1fr] md:grid-rows-[1fr_1fr] md:gap-x-0 md:gap-y-10">
      {node(0, "md:col-start-1 md:row-start-1 md:self-center")}
      {node(1, "md:col-start-1 md:row-start-2 md:self-center")}
      {/* Loser drops to Qualifier 2, winner of the Eliminator meets him there. */}
      <Wires className="md:col-start-2 md:row-span-2 md:row-start-1" d="M0 25H50V75M0 75H100" />
      {node(2, "md:col-start-3 md:row-start-2 md:self-center")}
      <Wires className="md:col-start-3 md:row-start-1" d="M0 50H100" />
      <Wires className="md:col-start-4 md:row-span-2 md:row-start-1" d="M0 25H50M0 75H50V25M50 50H100" />
      {node(3, "md:col-start-5 md:row-span-2 md:row-start-1 md:self-center")}
    </div>
  );
}

const Wires = ({ d, className }: { d: string; className?: string }) => (
  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className={cx("hidden size-full md:block", className)}>
    <path d={d} fill="none" stroke="#5b4fa8" strokeWidth="2" vectorEffect="non-scaling-stroke" />
  </svg>
);

function Tie({ book, index, decided, next, mine, onOpen, className }: { book: SeasonBook; index: number; decided: number; next: boolean; mine: TeamId | null; onOpen: (i: number) => void; className?: string }) {
  const { result } = book;
  const m = result.matches[index];
  const done = index < decided;
  // The league settles the first two ties; later ones wait for the ties that feed them.
  const feeds = m.stage === "qualifier2" || (m.stage === "final" && result.matches.length - result.leagueMatches > 1);
  const known = done || !feeds || decided >= index;
  const from = result.matches.length - result.leagueMatches === 3 ? (["Winner of the first semi-final", "Winner of the second semi-final"] as const) : FROM[m.stage];
  const sides = [m.home, m.away].map((team, i) => {
    // The first tie always feeds the first place.
    const show = known || (i === 0 && decided > result.leagueMatches);
    return { team, show, from: from?.[i] ?? "" };
  });
  const body = (
    <>
      <span className="flex justify-between gap-2 pb-1.5 text-sm text-haze">
        <b className={cx("font-display text-base font-semibold", next ? "text-lilac" : "text-chalk")}>{STAGE_NAME[m.stage]}</b>
        {done ? m.margin : next ? "Next" : ""}
      </span>
      {sides.map((s) => {
        const inn = m.innings.find((x) => x.team === s.team);
        const lost = done && m.winner !== s.team;
        return s.show ? (
          <span key={s.team} className={cx("flex h-12 items-center gap-2.5 border-t border-line", lost && "text-haze")}>
            <Crest team={s.team} size={32} title={false} className={lost ? "opacity-60" : undefined} />
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-display font-semibold">{TEAMS[s.team].city}</span>
              <span className="block text-[0.8125rem] text-haze">{s.team === mine ? "You, " : ""}{ordinal(result.table.findIndex((r) => r.team === s.team) + 1)} in the league</span>
            </span>
            {done && inn && <span className="ml-auto font-display text-xl font-bold">{scoreText(inn)}</span>}
          </span>
        ) : (
          <span key={s.team} className="flex h-12 items-center border-t border-line text-[0.95rem] text-haze">{s.from}</span>
        );
      })}
    </>
  );
  const shell = cx("edge block w-full px-4 py-3 text-left cut-tr-14 cut-bl-14", next && "[--edge:var(--color-lilac)] [--edge-w:2px]", className);
  return done ? (
    <button type="button" onClick={() => onOpen(index)} aria-label={`${STAGE_NAME[m.stage]}: ${TEAMS[m.winner].name} beat ${TEAMS[m.loser].name} ${m.margin}. Open scorecard.`} className={cx(shell, "hover:[--fill:var(--color-raised)]")}>{body}</button>
  ) : (
    <div className={shell}>{body}</div>
  );
}
