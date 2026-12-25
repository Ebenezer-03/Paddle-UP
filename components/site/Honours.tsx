import Link from "next/link";
import { Crest } from "@/components/ui/Crest";
import { franchise } from "@/lib/teams";
import { TITLES } from "./data";

/** Titles by franchise, one crest for each, so the longest row has won the most. */
export function Honours() {
  return (
    <ul className="space-y-2">
      {TITLES.map(({ team, years }) => (
        <li key={team} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-ghost pb-2">
          <span className="w-full font-display text-lg font-bold sm:w-72">{franchise(team).name}</span>
          <span className="flex gap-2">
            {years.map((y) => (
              <Link key={y} href={`/seasons/${y}`} aria-label={`${y} season`} className="group flex w-12 flex-col items-center py-1 sm:w-14">
                <Crest team={team} size={44} title={false} className="transition-transform duration-200 group-hover:-translate-y-1" />
                <span className="nums text-[0.9rem] text-slate group-hover:text-ink">{y}</span>
              </Link>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
