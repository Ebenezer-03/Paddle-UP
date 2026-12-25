"use client";

import { Crest } from "@/components/ui/Crest";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { money } from "@/lib/format";
import { TEAMS } from "@/lib/teams";
import type { GameClient, Lot } from "@/lib/types";
import { useClock } from "./useClock";

export function BidTable({ client, lot }: { client: GameClient; lot: Lot }) {
  const now = useClock(client, 1000);
  if (!lot.bids.length)
    return (
      <div className="grid h-full min-h-32 place-items-center text-center text-haze">
        <p>
          No paddle yet.
          <br />
          The first one takes the base price of {money(lot.base)}.
        </p>
      </div>
    );
  const rows = lot.bids.map((b, i) => ({ ...b, n: i + 1, step: i ? b.amount - lot.bids[i - 1].amount : null })).reverse();
  return (
    <table className="font-narrow w-full text-[0.95rem]">
      <thead className="sticky top-0 z-10 bg-panel text-left text-sm text-haze">
        <tr>
          <th scope="col" className="py-2 pl-3 font-medium">Price</th>
          <th scope="col" className="py-2 font-medium">Raise</th>
          <th scope="col" className="py-2 font-medium">Table</th>
          <th scope="col" className="py-2 pr-3 text-right font-medium">When</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((b, i) => {
          const mine = b.team === client.team;
          return (
            <tr key={b.n} className={cx("border-t border-line/60", i === 0 && "animate-fade bg-raised font-semibold")}>
              <td className={cx("py-2 pl-3", i === 0 ? "text-gold" : "text-chalk")}>{money(b.amount)}</td>
              <td className="py-2 text-haze">
                {b.step === null ? "opened" : `+${money(b.step)}`}
                {b.kind === "jump" && <Icon name="bolt" size={13} title="Skipped a few steps" className="ml-1 inline-block text-gold" />}
              </td>
              <td className="py-2">
                <span className="flex items-center gap-2">
                  <Crest team={b.team} size={20} title={false} />
                  <span style={{ color: TEAMS[b.team].glow }}>{b.team}</span>
                  {mine && <span className="text-haze">you</span>}
                </span>
              </td>
              <td className="py-2 pr-3 text-right text-haze">{ago(now - b.at)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 2 ? "now" : s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}
