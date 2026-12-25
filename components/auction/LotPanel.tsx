"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { ManagerMood } from "@/components/three/Manager";
import { Icon } from "@/components/ui/Icon";
import { PlayerPhoto } from "@/components/ui/PlayerPhoto";
import { Tabs } from "@/components/ui/Tabs";
import { cx } from "@/components/ui/cx";
import { leader } from "@/lib/auction/rules";
import { money } from "@/lib/format";
import { basePrice, player } from "@/lib/players";
import { markText } from "@/lib/record";
import { TEAMS } from "@/lib/teams";
import type { GameClient, GameState } from "@/lib/types";
import { BidTable } from "./BidTable";
import { Closing } from "./Closing";
import { HammerBar, HammerClock } from "./HammerClock";
import { LotDetails } from "./LotDetails";
import { LotPortrait } from "./LotPortrait";
import { SetTab } from "./SetTab";
import { RoleStrip, SquadTable, needsText } from "./SquadTable";
import { StatsTab } from "./StatsTab";

const Manager = dynamic(() => import("@/components/three/Manager"), { ssr: false });

type Tab = "bids" | "record" | "squad" | "set";

/** The lot under the hammer: who he is, what he costs, what you can do about it. */
export function LotPanel({ client }: { client: GameClient }) {
  const [tab, setTab] = useState<Tab>("bids");
  const state = client.state!;
  const auction = state.auction!;
  const { lot, phase } = auction;
  const team = client.team;
  const t = team ? TEAMS[team] : null;
  const book = team ? auction.books[team] : null;

  const myBids = lot && team ? lot.bids.filter((b) => b.team === team).length : 0;
  const top = leader(lot);
  const last = auction.results.at(-1);
  let mood: ManagerMood = "idle";
  if (team && phase === "sold" && last) mood = last.team === team ? "won" : last.under === team ? "lost" : "idle";
  else if (team && top?.team === team) mood = "leading";
  else if (phase === "bidding") mood = "bidding";

  return (
    <div className="relative">
      <section
        aria-label="Current lot"
        className="edge relative px-4 pb-4 pt-5 cut-24 [--edge-w:3px] [--edge:linear-gradient(115deg,#a996ff,#3b3275_38%,#2c2558_62%,#6a47f2)] sm:px-6 sm:pb-6 sm:pt-7"
      >
        {phase === "done" ? (
          <Closing state={state} />
        ) : phase === "set-intro" || !lot ? (
          <SetIntro state={state} />
        ) : (
          <>
            <HammerBar client={client} />
            <div className={cx("grid items-start gap-x-5 gap-y-4 lg:grid-cols-[15.5rem_minmax(0,1fr)_minmax(19rem,25rem)] lg:gap-x-7", t && "min-[1400px]:pr-40")}>
              <div className="grid grid-cols-[7.5rem_1fr] items-end gap-5 lg:block">
                <LotPortrait state={state} />
                <HammerClock client={client} className="lg:mt-4" />
              </div>
              <LotDetails client={client} />
              <div className="flex min-w-0 flex-col lg:h-[25.5rem]">
                <Tabs<Tab>
                  label="Lot details"
                  value={tab}
                  onChange={setTab}
                  className="gap-5"
                  items={[
                    { id: "bids", label: lot.bids.length ? `Bids ${lot.bids.length}` : "Bids" },
                    ...(state.config.blind ? [] : [{ id: "record" as const, label: "Record" }]),
                    ...(book ? [{ id: "squad" as const, label: `My squad ${book.squad.length}` }] : []),
                    { id: "set", label: "This set" },
                  ]}
                />
                <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
                  {tab === "bids" && <BidTable client={client} lot={lot} />}
                  {tab === "record" && !state.config.blind && <StatsTab key={lot.player} player={player(lot.player)} />}
                  {tab === "squad" && book && (
                    <>
                      <RoleStrip book={book} config={state.config} className="mt-3" />
                      <p className="mt-2 text-sm text-haze">{needsText(book, state.config) ?? "This squad can already field a legal side."}</p>
                      <SquadTable book={book} config={state.config} empty="Your first signing will appear here." />
                    </>
                  )}
                  {tab === "set" && <SetTab state={state} />}
                </div>
              </div>
            </div>
          </>
        )}
      </section>
      {t && (
        <div aria-hidden className="pointer-events-none absolute -bottom-4 -right-3 z-20 hidden h-[27rem] w-[15rem] min-[1400px]:block">
          <Manager color={t.color} ink={t.ink} accent={t.accent} code={t.id} raiseKey={lot ? lot.n * 100 + myBids : 0} mood={mood} className="size-full" />
        </div>
      )}
    </div>
  );
}

/** The hall doors open on the next set: every face in it, with base prices. */
function SetIntro({ state }: { state: GameState }) {
  const a = state.auction!;
  const set = a.sets[a.cursor.set];
  if (!set) return null;
  return (
    <div className="min-h-72 lg:min-h-[25.5rem]">
      <p className="text-haze">Next into the hall</p>
      <h1 className="mt-1 animate-rise font-stencil text-5xl font-normal uppercase sm:text-7xl">{set.name}</h1>
      <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3 lg:grid-cols-8">
        {set.players.map((id, i) => {
          const p = player(id);
          return (
            <li key={id} className="animate-rise" style={{ animationDelay: `${120 + i * 60}ms` }}>
              <div className="relative">
                <div className="aspect-4/5 overflow-hidden bg-raised cut-tl-16 cut-br-16">
                  <PlayerPhoto player={p} eager />
                </div>
              </div>
              <p className="mt-2 truncate font-display text-[0.95rem] font-semibold leading-tight">{p.name}</p>
              {!state.config.blind && <p className="font-narrow truncate text-sm">{markText(p)}</p>}
              <p className="font-narrow flex items-center gap-1.5 text-sm text-haze">
                {money(basePrice(p, state.config.era))}
                {p.overseas && <Icon name="plane" size={12} title="Overseas" />}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
