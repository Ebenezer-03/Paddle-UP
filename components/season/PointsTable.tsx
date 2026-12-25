"use client";

import { memo, useRef } from "react";
import { Crest } from "@/components/ui/Crest";
import { cx } from "@/components/ui/cx";
import { signed } from "@/lib/format";
import { TEAMS } from "@/lib/teams";
import type { TableRow, TeamId } from "@/lib/types";
import { useGlide } from "./motion";

interface Props {
  rows: TableRow[];
  /** Sides that go through, or null for no line. */
  places: number | null;
  mine: TeamId | null;
  managers: ReadonlyMap<TeamId, string>;
  marks: ReadonlyMap<TeamId, "in" | "out">;
  /** The two sides on the field right now. */
  playing?: readonly TeamId[];
  /** Rows share the height of the panel. */
  tall?: boolean;
}

/** The league table. Rows glide to their new places; the play-off line stays where it is. */
export const PointsTable = memo(function PointsTable({ rows, places, mine, managers, marks, playing = [], tall }: Props) {
  const body = useRef<HTMLTableSectionElement>(null);
  useGlide(body, rows.map((r) => r.team).join());
  const head = "pb-2 text-right font-medium";
  return (
    <table className={cx("font-narrow w-full", tall && "lg:h-full")}>
      <caption className="sr-only">League table. {places ? `The top ${places} reach the play-offs.` : ""}</caption>
      <thead className="text-sm text-haze">
        <tr>
          <th scope="col" className="w-9 pb-2 font-medium"><span className="sr-only">Position</span></th>
          <th scope="col" className="pb-2 text-left font-medium">Franchise</th>
          <th scope="col" className={cx(head, "w-8 sm:w-12")}><abbr title="Played" className="no-underline">P</abbr></th>
          <th scope="col" className={cx(head, "w-8 sm:w-12")}><abbr title="Won" className="no-underline">W</abbr></th>
          <th scope="col" className={cx(head, "w-8 sm:w-12")}><abbr title="Lost" className="no-underline">L</abbr></th>
          <th scope="col" className={cx(head, "w-16 sm:w-20")}><abbr title="Net run rate" className="no-underline">NRR</abbr></th>
          <th scope="col" className={cx(head, "hidden w-32 pr-2 sm:table-cell")}>Form</th>
          <th scope="col" className={cx(head, "w-12 pr-2 sm:w-16 sm:pr-4")}>Points</th>
        </tr>
      </thead>
      <tbody ref={body}>
        {rows.map((r, i) => {
          const t = TEAMS[r.team];
          const mark = marks.get(r.team);
          const me = r.team === mine;
          return (
            <tr key={r.team} data-flip={r.team} className={cx("relative h-12 border-t sm:h-13", i === places ? "border-t-2 border-lilac" : "border-line/60", me ? "bg-raised" : "bg-panel", mark === "out" && "text-haze")}>
              <td className="relative text-center font-display text-lg font-bold">
                {me && <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: t.glow }} />}
                {i + 1}
              </td>
              <th scope="row" className="text-left font-normal">
                <span className="flex items-center gap-2 sm:gap-3">
                  <span className={cx("shrink-0 transition-opacity", mark === "out" && "opacity-60")}><Crest team={r.team} size={34} title={false} /></span>
                  <span className="min-w-0 leading-tight">
                    <span className="flex items-center gap-2 font-display text-base font-semibold">
                      <span className="sm:hidden">{r.team}</span>
                      <span className="hidden truncate sm:inline">{t.name}</span>
                      {playing.includes(r.team) && <span title="Playing now" className="size-2 shrink-0 rounded-full bg-lilac"><span className="sr-only">playing now</span></span>}
                      {mark === "in" && <span title="Through to the play-offs" className="shrink-0 bg-go px-1.5 text-xs font-bold leading-[1.1rem] text-ink cut-tr-4 cut-bl-4">Q<span className="sr-only">ualified</span></span>}
                    </span>
                    <span className="block truncate text-sm text-haze max-sm:max-w-24">{me ? "You" : managers.get(r.team)}</span>
                  </span>
                </span>
              </th>
              <td className="text-right">{r.p}</td>
              <td className="text-right">{r.w}</td>
              <td className="text-right">{r.l}</td>
              <td className="text-right">{r.p ? signed(r.nrr) : "–"}</td>
              <td className="hidden pr-2 sm:table-cell">
                <span className="flex justify-end gap-1">
                  {r.form.map((f, k) => (
                    <span key={k} className={cx("grid size-5 place-items-center text-xs font-bold cut-4", f === "W" ? "bg-go text-ink" : "bg-line text-chalk")}>{f}</span>
                  ))}
                </span>
              </td>
              <td className="pr-2 text-right font-display text-xl font-bold text-chalk sm:pr-4 sm:text-2xl">{r.pts}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
});
