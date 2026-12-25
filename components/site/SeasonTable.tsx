import Link from "next/link";
import { Crest } from "@/components/ui/Crest";
import { cx } from "@/components/ui/cx";
import { overs } from "@/lib/format";
import type { CareerSeason, StatLine } from "@/lib/types";
import type { Craft } from "./chart";

const fixed = (v: number | null, d: number) => (v === null ? "-" : v.toFixed(d));

type Column = { head: string; long: string; of: (l: StatLine) => string | number; strong?: boolean };

const COLUMNS: Record<Craft, Column[]> = {
  bat: [
    { head: "M", long: "Matches", of: (l) => l.m },
    { head: "Inn", long: "Innings", of: (l) => l.inn },
    { head: "Runs", long: "Runs", of: (l) => (l.inn ? l.runs : "-"), strong: true },
    { head: "Best", long: "Highest score", of: (l) => (l.inn ? `${l.hs}${l.hsNo ? "*" : ""}` : "-") },
    { head: "Avg", long: "Batting average", of: (l) => fixed(l.avg, 2) },
    { head: "SR", long: "Strike rate", of: (l) => fixed(l.sr, 1) },
    { head: "50", long: "Fifties", of: (l) => l.f50 },
    { head: "100", long: "Hundreds", of: (l) => l.h100 },
    { head: "4s", long: "Fours", of: (l) => l.fours },
    { head: "6s", long: "Sixes", of: (l) => l.sixes },
  ],
  bowl: [
    { head: "M", long: "Matches", of: (l) => l.m },
    { head: "Inn", long: "Innings bowled in", of: (l) => l.bInn },
    { head: "Overs", long: "Overs", of: (l) => (l.bInn ? overs(l.balls) : "-") },
    { head: "Wkts", long: "Wickets", of: (l) => (l.bInn ? l.wkts : "-"), strong: true },
    { head: "Best", long: "Best bowling", of: (l) => l.best ?? "-" },
    { head: "Avg", long: "Bowling average", of: (l) => fixed(l.bAvg, 2) },
    { head: "Econ", long: "Economy", of: (l) => fixed(l.econ, 2) },
    { head: "SR", long: "Bowling strike rate", of: (l) => fixed(l.bSr, 1) },
    { head: "4w", long: "Hauls of four or more", of: (l) => l.w4 },
  ],
};

export function SeasonTable({ craft, career, total }: { craft: Craft; career: CareerSeason[]; total: StatLine }) {
  const columns = COLUMNS[craft];
  const title = craft === "bat" ? "Batting" : "Bowling";
  return (
    <div>
      <h3 className="text-2xl" id={`${craft}-table`}>
        {title}
      </h3>
      <div role="region" aria-labelledby={`${craft}-table`} tabIndex={0} className="scroll-quiet mt-3 overflow-x-auto focus-visible:outline-offset-2">
        <table className="font-narrow w-full min-w-[38rem] text-right">
          <thead>
            <tr className="border-b-2 border-ink">
              <th scope="col" className="sticky left-0 bg-paper py-2 pr-4 text-left font-semibold">
                Season
              </th>
              {columns.map((c) => (
                <th key={c.head} scope="col" className="px-2 py-2 font-semibold">
                  <abbr title={c.long} className="no-underline">
                    {c.head}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {career.map((c) => (
              <tr key={`${c.season}-${c.team}`} className="border-b border-ghost hover:bg-mist">
                <th scope="row" className="sticky left-0 bg-paper pr-4 text-left font-medium">
                  <Link href={`/seasons/${c.season}`} prefetch={false} className="flex min-h-11 items-center gap-2.5 underline-offset-4 hover:underline">
                    <Crest team={c.team} size={24} title={false} />
                    {c.season} <span className="text-slate">{c.team}</span>
                  </Link>
                </th>
                {columns.map((col) => (
                  <td key={col.head} className={cx("px-2 py-2", col.strong && "font-bold")}>
                    {col.of(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-bold">
              <th scope="row" className="sticky left-0 bg-paper py-3 pr-4 text-left">
                Career
              </th>
              {columns.map((c) => (
                <td key={c.head} className="px-2 py-3">
                  {c.of(total)}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
