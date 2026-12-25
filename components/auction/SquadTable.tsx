"use client";

import { Icon } from "@/components/ui/Icon";
import { PlayerPhoto } from "@/components/ui/PlayerPhoto";
import { Rating } from "@/components/ui/Rating";
import { cx } from "@/components/ui/cx";
import { gaps, roleCount } from "@/lib/auction/rules";
import { money } from "@/lib/format";
import { player, ratings } from "@/lib/players";
import type { GameConfig, Role, Signing, TeamBook } from "@/lib/types";

const GROUPS: { role: Role; name: string }[] = [
  { role: "BAT", name: "Batters" },
  { role: "WK", name: "Wicketkeepers" },
  { role: "AR", name: "All-rounders" },
  { role: "BOWL", name: "Bowlers" },
];

const VIA: Record<Signing["via"], string | null> = { hammer: null, rtm: "matched", allotted: "allotted" };

/** What the squad still cannot do without, in words. */
export function needsText(book: TeamBook, config: GameConfig): string | null {
  const g = gaps(book);
  const list = [
    g.keepers ? "a wicketkeeper" : "",
    g.bowlers ? `${g.bowlers} more bowling option${g.bowlers > 1 ? "s" : ""}` : "",
    g.indians ? `${g.indians} more Indian player${g.indians > 1 ? "s" : ""}` : "",
  ].filter(Boolean);
  const short = config.minSquad - book.squad.length;
  if (short > 0 && !list.length) return `${short} more player${short > 1 ? "s" : ""} to reach the minimum squad.`;
  if (!list.length) return null;
  return `Still needs ${list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0]}.`;
}

/** A franchise's signings by role, with what each one cost. */
export function SquadTable({ book, config, empty = "No signings yet." }: { book: TeamBook; config: GameConfig; empty?: string }) {
  const count = roleCount(book);
  if (!book.squad.length) return <p className="grid min-h-28 place-items-center text-haze">{empty}</p>;
  return (
    <table className="font-narrow w-full text-[0.95rem]">
      <thead className="sr-only">
        <tr>
          <th scope="col">Player</th>
          <th scope="col">Rating</th>
          <th scope="col">Price</th>
        </tr>
      </thead>
      {GROUPS.map(({ role, name }) => {
        const rows = book.squad.filter((s) => player(s.player).role === role).sort((a, b) => b.price - a.price);
        if (!rows.length) return null;
        return (
          <tbody key={role}>
            <tr>
              <th scope="rowgroup" colSpan={3} className="pb-1 pt-3 text-left text-sm font-medium text-haze">
                {name} <span className="ml-1">{count[role]}</span>
              </th>
            </tr>
            {rows.map((s) => {
              const p = player(s.player);
              return (
                <tr key={s.player} className="border-t border-line/60">
                  <td className="py-1.5">
                    <span className="flex items-center gap-2.5">
                      <span className="block h-10 w-8 shrink-0 overflow-hidden bg-raised cut-tl-6 cut-br-6">
                        <PlayerPhoto player={p} thumb />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-medium">
                          <span className="truncate">{p.name}</span>
                          {p.overseas && <Icon name="plane" size={13} title="Overseas" className="shrink-0 text-haze" />}
                        </span>
                        <span className="block truncate text-sm leading-tight text-haze">
                          {p.bowlKind && role !== "BAT" && role !== "WK" ? (p.bowlKind === "pace" ? "Pace" : "Spin") : p.bat === "L" ? "Left-hand bat" : "Right-hand bat"}
                          {VIA[s.via] && `, ${VIA[s.via]}`}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="w-10 text-center">
                    <Rating size="sm" value={config.blind ? null : ratings(p, config.era).ovr} />
                  </td>
                  <td className="w-20 pl-2 text-right font-semibold text-gold">{money(s.price)}</td>
                </tr>
              );
            })}
          </tbody>
        );
      })}
    </table>
  );
}

/** Squad make-up at a glance. */
export function RoleStrip({ book, config, className }: { book: TeamBook; config: GameConfig; className?: string }) {
  const c = roleCount(book);
  const cells = [
    ["Bat", c.BAT],
    ["Keep", c.WK],
    ["All-r", c.AR],
    ["Pace", c.pace],
    ["Spin", c.spin],
    ["O/seas", `${c.overseas}/${config.maxOverseas}`],
  ] as const;
  return (
    <dl className={cx("grid grid-cols-6 gap-1", className)}>
      {cells.map(([k, v]) => (
        <div key={k} className="flex flex-col-reverse bg-raised px-1 py-1.5 text-center">
          <dt className="mt-1 text-xs leading-none text-haze">{k}</dt>
          <dd className="font-narrow text-lg font-semibold leading-none">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
