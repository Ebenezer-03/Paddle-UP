"use client";

import { Crest } from "@/components/ui/Crest";
import { Dialog } from "@/components/ui/Dialog";
import { cx } from "@/components/ui/cx";
import { maxBid, roleCount } from "@/lib/auction/rules";
import { money } from "@/lib/format";
import { player } from "@/lib/players";
import { TEAMS } from "@/lib/teams";
import type { GameClient, TeamId } from "@/lib/types";
import { RoleStrip, SquadTable, needsText } from "./SquadTable";

/** Every franchise's book side by side, and the selected one opened up underneath. */
export function TeamsDialog({ client, team, onSelect, onClose }: { client: GameClient; team: TeamId | null; onSelect: (team: TeamId) => void; onClose: () => void }) {
  const state = client.state!;
  const auction = state.auction!;
  const seat = state.seats.find((s) => s.team === team);
  const book = team ? auction.books[team] : null;
  const rows = [...state.seats].sort((a, b) => auction.books[b.team].purse - auction.books[a.team].purse);
  return (
    <Dialog open={team !== null} onClose={onClose} title="Franchise tables" side>
      {team && book && seat && (
        <>
          <div className="scroll-quiet -mx-6 overflow-x-auto px-6">
            <table className="font-narrow w-full min-w-[27rem] text-[0.95rem]">
              <thead className="text-right text-sm text-haze">
                <tr>
                  <th scope="col" className="pb-2 pl-2 text-left font-medium">Table</th>
                  <th scope="col" className="pb-2 font-medium">Purse</th>
                  <th scope="col" className="pb-2 font-medium">Squad</th>
                  <th scope="col" className="pb-2 font-medium">Bat</th>
                  <th scope="col" className="pb-2 font-medium">Bowl</th>
                  <th scope="col" className="pb-2 font-medium">O/seas</th>
                  <th scope="col" className="pb-2 pr-2 font-medium">Can bid</th>
                </tr>
              </thead>
              <tbody className="text-right">
                {rows.map((s) => {
                  const b = auction.books[s.team];
                  const c = roleCount(b);
                  const on = s.team === team;
                  return (
                    <tr key={s.team} className={cx("border-t border-line/60", on && "bg-raised")}>
                      <th scope="row" className="pl-2 text-left font-medium">
                        <button type="button" onClick={() => onSelect(s.team)} aria-pressed={on} className="flex min-h-11 w-full items-center gap-2 focus-visible:outline-offset-[-2px]">
                          <Crest team={s.team} size={24} title={false} />
                          <span style={{ color: TEAMS[s.team].glow }}>{s.team}</span>
                          <span className="max-w-24 truncate text-haze">{s.team === client.team ? "You" : s.kind === "human" ? s.name : ""}</span>
                        </button>
                      </th>
                      <td className="font-semibold text-gold">{money(b.purse)}</td>
                      <td>
                        {b.squad.length}/{state.config.maxSquad}
                      </td>
                      <td>{c.BAT + c.WK + c.AR}</td>
                      <td>{c.pace + c.spin}</td>
                      <td>
                        {c.overseas}/{state.config.maxOverseas}
                      </td>
                      <td className="pr-2 text-haze">{maxBid(state, s.team) ? money(maxBid(state, s.team)) : "out"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <section aria-labelledby="table-name" className="mt-8">
            <div className="flex items-center gap-4">
              <Crest team={team} size={64} title={false} />
              <div>
                <h3 id="table-name" className="text-2xl">
                  {TEAMS[team].name}
                </h3>
                <p className="text-haze">{seat.kind === "ai" ? TEAMS[team].creed : `Run by ${seat.name}${seat.autopilot ? ", on autopilot" : ""}`}</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-1">
              <Fact name="Spent" value={money(book.squad.reduce((n, s) => n + s.price, 0))} />
              <Fact name="Biggest buy" value={topBuy(book.squad)} />
              <Fact name="Match cards" value={String(book.rtm)} />
            </dl>
            <RoleStrip book={book} config={state.config} className="mt-1" />
            <p className="mt-2 text-sm text-haze">{needsText(book, state.config) ?? "This squad can already field a legal side."}</p>
            <SquadTable book={book} config={state.config} />
          </section>
        </>
      )}
    </Dialog>
  );
}

function topBuy(squad: { player: string; price: number }[]): string {
  if (!squad.length) return "None yet";
  const s = squad.reduce((a, b) => (b.price > a.price ? b : a));
  return `${player(s.player).name.split(" ").at(-1)}, ${money(s.price)}`;
}

function Fact({ name, value }: { name: string; value: string }) {
  return (
    <div className="bg-raised px-3 py-2">
      <dt className="text-sm text-haze">{name}</dt>
      <dd className="font-narrow truncate text-lg font-semibold leading-tight">{value}</dd>
    </div>
  );
}
