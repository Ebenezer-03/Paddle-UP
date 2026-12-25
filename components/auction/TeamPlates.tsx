"use client";

import { useEffect, useRef } from "react";
import { Crest } from "@/components/ui/Crest";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { leader, maxBid, nextBid, overseasCount } from "@/lib/auction/rules";
import { money } from "@/lib/format";
import { TEAMS } from "@/lib/teams";
import type { GameClient, TeamId } from "@/lib/types";

/**
 * One live plate per franchise, under its desk: purse, squad, overseas. This is the running
 * table of the auction, so it never leaves the screen.
 */
export function TeamPlates({ client, anchors, onOpen, still }: { client: GameClient; anchors: Partial<Record<TeamId, { x: number }>>; onOpen: (team: TeamId) => void; still?: boolean }) {
  const list = useRef<HTMLUListElement>(null);
  const state = client.state!;
  const auction = state.auction!;
  const { lot, phase } = auction;
  const top = leader(lot)?.team ?? null;
  const next = lot ? nextBid(lot) : 0;
  const { maxSquad, maxOverseas } = state.config;
  const talk = state.talk.at(-1);

  // On phones the row scrolls: keep whoever holds the bid in view.
  useEffect(() => {
    const ul = list.current;
    if (!top || !ul || ul.scrollWidth <= ul.clientWidth) return;
    const li = ul.querySelector<HTMLElement>(`[data-team="${top}"]`);
    if (li) ul.scrollTo({ left: li.offsetLeft - ul.clientWidth / 2 + li.clientWidth / 2, behavior: "smooth" });
  }, [top]);

  return (
    <ul ref={list} aria-label="Franchise tables" className="scroll-none relative z-10 flex gap-1.5 overflow-x-auto px-3 pb-1 pt-1 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:overflow-visible lg:px-4">
      {state.seats.map((seat) => {
        const t = TEAMS[seat.team];
        const book = auction.books[seat.team];
        const mine = seat.team === client.team;
        const lead = seat.team === top && phase !== "unsold";
        const won = phase === "sold" && auction.results.at(-1)?.team === seat.team;
        const cannot = phase === "bidding" && !lead && (lot!.out.includes(seat.team) || maxBid(state, seat.team) < next);
        const os = overseasCount(book);
        const hot = lead || won;
        const speaking = talk && talk.team === seat.team ? talk : null;
        return (
          <li key={seat.team} data-team={seat.team} className="relative w-[7.4rem] shrink-0 lg:w-auto">
            {anchors[seat.team] && <span aria-hidden className="absolute -top-1.5 left-1/2 hidden h-2 w-px lg:block" style={{ background: hot ? t.glow : "var(--color-line)" }} />}
            {speaking && (
              <span key={speaking.id} className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 max-w-44 -translate-x-1/2 animate-[talk_4s_ease_both] bg-chalk px-2.5 py-1.5 text-center text-sm font-medium leading-tight text-ink cut-tr-6 cut-bl-6">
                {speaking.kind === "emote" ? emoteText(speaking.text) : speaking.text}
              </span>
            )}
            <button
              type="button"
              disabled={still}
              onClick={() => onOpen(seat.team)}
              aria-label={`${t.name}, ${seat.name}. Purse ${money(book.purse)}, ${book.squad.length} of ${maxSquad} players, ${os} overseas${lead ? ", holds the top bid" : ""}.${still ? "" : " Open squad."}`}
              className={cx("edge block w-full px-2.5 pb-2 pt-1.5 text-left transition-[opacity] duration-200 cut-tr-10 cut-bl-10 hover:[--fill:var(--color-raised)]", cannot && "opacity-55")}
              style={
                {
                  "--edge": hot ? t.glow : mine ? "var(--color-lilac)" : "var(--color-line)",
                  "--fill": hot ? t.color : "var(--color-panel)",
                  "--edge-w": hot || mine ? "2px" : "1px",
                  color: hot ? t.ink : undefined,
                } as React.CSSProperties
              }
            >
              <span className="flex items-center gap-1.5">
                <Crest team={seat.team} size={20} title={false} />
                <span className="font-display text-[0.95rem] font-bold leading-none">{seat.team}</span>
                <span className={cx("ml-auto", !hot && "text-haze")}>
                  <Icon name={mine ? "star" : seat.kind === "human" && !seat.autopilot ? "users" : "robot"} size={14} />
                </span>
              </span>
              <span key={book.purse} className={cx("font-narrow mt-1.5 block animate-fade text-lg font-semibold leading-none", !hot && "text-gold")}>
                {money(book.purse)}
              </span>
              <span className={cx("font-narrow mt-1.5 flex justify-between text-[0.8rem] leading-none", !hot && "text-haze")}>
                <span>
                  {book.squad.length}/{maxSquad}
                </span>
                <span className="flex items-center gap-1">
                  {os}/{maxOverseas} <Icon name="plane" size={11} />
                </span>
              </span>
              <span aria-hidden className={cx("absolute inset-x-0 bottom-0 h-[3px] origin-left", hot ? "bg-current/60" : "bg-violet")} style={{ transform: `scaleX(${book.squad.length / maxSquad})` }} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const EMOTE_TEXT: Record<string, string> = { clap: "Well bought", gasp: "How much?", laugh: "Ha ha", money: "Purse is open", think: "Thinking", wave: "Hello, room" };
export const emoteText = (key: string) => EMOTE_TEXT[key] ?? key;
