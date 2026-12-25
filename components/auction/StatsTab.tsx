"use client";

import { useEffect, useState } from "react";
import { Crest } from "@/components/ui/Crest";
import { knownFor } from "@/lib/record";
import type { CareerSeason, Player } from "@/lib/types";
import { headline } from "./lotText";

type Careers = Record<string, CareerSeason[]>;
let cache: Careers | null = null;

function useCareers(): Careers | null {
  const [all, setAll] = useState(cache);
  useEffect(() => {
    if (cache) return;
    let live = true;
    void import("@/data/careers.json").then((m) => {
      cache = m.default as unknown as Careers;
      if (live) setAll(cache);
    });
    return () => {
      live = false;
    };
  }, []);
  return all;
}

/** Career line plus every IPL season, newest first. All of it from ball-by-ball data. */
export function StatsTab({ player: p }: { player: Player }) {
  const all = useCareers();
  const seasons = all ? (all[p.id] ?? []) : null;
  const notes = all ? knownFor(p, all) : [];
  const bats = p.role !== "BOWL";
  const bowls = p.role === "BOWL" || p.role === "AR";
  return (
    <div className="pt-3">
      <dl className="grid grid-cols-4 gap-1.5">
        {headline(p).map((h) => (
          <div key={h.label} className="bg-raised px-2.5 py-2 cut-tr-8">
            <dt className="text-xs text-haze">{h.label}</dt>
            <dd className="font-narrow mt-0.5 text-xl font-semibold leading-tight">{h.value}</dd>
          </div>
        ))}
      </dl>
      {notes.length > 0 && (
        <ul aria-label="Known for" className="mt-3 space-y-1 text-[0.95rem] leading-snug">
          {notes.map((n) => (
            <li key={n} className="border-l-2 border-lilac pl-2.5">
              {n}
            </li>
          ))}
        </ul>
      )}
      <table className="font-narrow mt-3 w-full text-[0.95rem]">
        <caption className="sr-only">{p.name}, IPL season by season</caption>
        <thead className="text-right text-sm text-haze">
          <tr>
            <th scope="col" className="py-1.5 pl-1 text-left font-medium">Season</th>
            <th scope="col" className="py-1.5 font-medium">M</th>
            {bats && <th scope="col" className="py-1.5 font-medium">Runs</th>}
            {bats && <th scope="col" className="py-1.5 font-medium">SR</th>}
            {bowls && <th scope="col" className="py-1.5 font-medium">Wkts</th>}
            {bowls && <th scope="col" className="py-1.5 pr-1 font-medium">Econ</th>}
          </tr>
        </thead>
        <tbody className="text-right">
          {seasons === null && (
            <tr>
              <td colSpan={6} className="py-6 text-center text-haze">Fetching his record</td>
            </tr>
          )}
          {[...(seasons ?? [])].reverse().map((s) => (
            <tr key={`${s.season}-${s.team}`} className="border-t border-line/60">
              <th scope="row" className="py-1.5 pl-1 text-left font-medium">
                <span className="flex items-center gap-2">
                  <Crest team={s.team} size={18} />
                  {s.season}
                </span>
              </th>
              <td className="text-haze">{s.m}</td>
              {bats && <td>{s.runs}</td>}
              {bats && <td className="text-haze">{s.sr?.toFixed(0) ?? "–"}</td>}
              {bowls && <td>{s.wkts}</td>}
              {bowls && <td className="pr-1 text-haze">{s.econ?.toFixed(1) ?? "–"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
