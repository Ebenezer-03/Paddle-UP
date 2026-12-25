"use client";

import { useEffect, useState } from "react";
import { useAct } from "@/components/auction/BidControls";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Crest } from "@/components/ui/Crest";
import { Icon } from "@/components/ui/Icon";
import { Rating } from "@/components/ui/Rating";
import { Tabs } from "@/components/ui/Tabs";
import { cx } from "@/components/ui/cx";
import { say, sfx } from "@/lib/audio";
import { money, overs } from "@/lib/format";
import { player, ratings } from "@/lib/players";
import { cardName } from "@/lib/sim/names";
import { TEAMS } from "@/lib/teams";
import type { TeamId } from "@/lib/types";
import { Face, Frame } from "./bits";
import { settled } from "./book";
import { Bracket } from "./Bracket";
import { useSeason } from "./context";
import { bowlFigures, finishOf, finishText, inningsOf, scoreText, storyOf } from "./facts";
import { Cap } from "./LeagueView";
import { PointsTable } from "./PointsTable";
import { ShareDialog } from "./ShareDialog";
import { Trophy } from "./Trophy";

/** The trophy, then the paperwork. */
export function Champions({ onBrowse, onWatch }: { onBrowse: () => void; onWatch: () => void }) {
  const { client, book, mine, managers, openMatch } = useSeason();
  const [share, setShare] = useState(false);
  const { act, busy } = useAct(client);
  const { result } = book;
  const champ = TEAMS[result.champion];
  const final = result.matches[result.matches.length - 1];
  const side = inningsOf(final, champ.id);
  const eleven = [...side.batting.map((b) => b.id), ...side.dnb].slice(0, 12);

  useEffect(() => {
    sfx.fanfare();
    sfx.roar(1);
    const id = setTimeout(() => say(`${champ.name} are the champions!`), 900);
    return () => clearTimeout(id);
  }, [champ.name]);

  return (
    <main className="flex-1 pb-16">
      <section aria-labelledby="champions" className="pb-10">
        <div className="px-4 pt-3" style={{ background: champ.color, color: champ.ink }}>
          <h2 id="champions" className="text-center font-stencil text-[min(14.5vw,14rem)] font-normal uppercase leading-[0.9]">Champions</h2>
        </div>
        {/* The stage steps in front of the word: its slanted top edge covers the feet of the letters. */}
        <Trophy team={champ} className="relative -mt-[2.2vw] h-80 bg-hall [clip-path:polygon(0_5%,56%_0,100%_7%,100%_100%,0_100%)] sm:h-[27rem] xl:-mt-7" />
        <div className="mt-5 flex flex-col items-center px-4 text-center">
          <p className="font-display text-4xl font-bold leading-none sm:text-6xl">{champ.name}</p>
          <p className="mt-3 text-lg">{champ.id === mine ? "Your side" : `Managed by ${managers.get(champ.id)}`}, winners of the final {final.margin}: {final.innings.map((i) => `${i.team} ${scoreText(i)}`).join(", ")}</p>
          <ul aria-label="The winning side" className="mt-6 flex max-w-6xl flex-wrap justify-center gap-2 sm:gap-3">
            {eleven.map((id) => (
              <li key={id} className="w-16 sm:w-20">
                <Face id={id} size="lg" className="max-sm:h-20 max-sm:w-16" />
                <span className="mt-1.5 block truncate text-[0.8125rem] leading-tight">{cardName(player(id))}</span>
              </li>
            ))}
          </ul>
          <div className="mt-7 flex flex-wrap justify-center gap-2.5">
            {client.mode === "solo" ? (
              <ButtonLink href="/play" size="lg" icon="paddle">Play again</ButtonLink>
            ) : client.isHost ? (
              <Button size="lg" icon="paddle" disabled={busy} onClick={() => act({ type: "rematch" })}>Rematch</Button>
            ) : null}
            <Button size="lg" variant="line" icon="share" onClick={() => setShare(true)}>Share the result</Button>
            <Button size="lg" variant="line" onClick={onBrowse}>All {result.matches.length} matches</Button>
            <Button size="lg" variant="quiet" icon="play" onClick={onWatch}>Watch the final again</Button>
          </div>
          {client.mode === "room" && !client.isHost && <p className="mt-3 text-haze">The host can call a rematch. You will be taken back to the lobby.</p>}
        </div>
      </section>

      <div className="mx-auto grid max-w-[88rem] grid-cols-1 gap-6 px-3 sm:px-4">
        {mine && <MySeason team={mine} />}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <Frame label="Final table" className="p-3 sm:p-6">
            <h2 className="mb-3 text-2xl">Final table</h2>
            <PointsTable rows={result.table} places={book.places < book.teams.length ? book.places : null} mine={mine} managers={managers} marks={settled(book, result.leagueMatches)} />
          </Frame>
          <Frame label="Awards" className="p-3 sm:p-6">
            <h2 className="mb-1 text-2xl">Awards</h2>
            <Awards />
          </Frame>
        </div>
        <Frame label="Play-offs" className="p-3 sm:p-6">
          <h2 className="mb-4 text-2xl">Play-offs</h2>
          <Bracket book={book} decided={result.matches.length} next={null} mine={mine} onOpen={openMatch} />
        </Frame>
        <Squads first={mine ?? champ.id} />
      </div>
      <ShareDialog open={share} onClose={() => setShare(false)} book={book} mine={mine} />
    </main>
  );
}

function MySeason({ team }: { team: TeamId }) {
  const { book } = useSeason();
  return (
    <section aria-label="Your season" className="flex items-center gap-4 py-2 sm:gap-6">
      <Crest team={team} size={92} title={false} className="shrink-0 max-sm:h-16 max-sm:w-auto" />
      <div>
        <h2 className="text-2xl sm:text-3xl">{finishText(finishOf(book, team))}</h2>
        <p className="mt-1.5 max-w-[68ch] text-[1.0625rem] leading-relaxed">{storyOf(book, team)}</p>
      </div>
    </section>
  );
}

function Awards() {
  const { book, openMatch } = useSeason();
  const a = book.result.awards;
  const fee = (id: string) => book.fees.get(id)?.price ?? null;
  type Row = { name: string; id: string; team: TeamId; value: string; note: string; price: number | null; mark?: React.ReactNode; match?: number };
  const rows: (Row | null)[] = [
    a.orangeCap[0] && { name: "Orange Cap", ...a.orangeCap[0], value: `${a.orangeCap[0].value} runs`, price: fee(a.orangeCap[0].id), mark: <Cap color="#ff8a2b" /> },
    a.purpleCap[0] && { name: "Purple Cap", ...a.purpleCap[0], value: `${a.purpleCap[0].value} wickets`, price: fee(a.purpleCap[0].id), mark: <Cap color="#b07bff" /> },
    a.mvp[0] && { name: "Most valuable player", ...a.mvp[0], value: `${a.mvp[0].value} points`, price: fee(a.mvp[0].id) },
    a.sixes[0] && { name: "Most sixes", ...a.sixes[0], value: `${a.sixes[0].value} sixes`, price: fee(a.sixes[0].id) },
    a.highestScore && { name: "Highest score", ...a.highestScore, value: `${a.highestScore.runs}${a.highestScore.notOut ? "*" : ""}`, note: `off ${a.highestScore.balls} balls`, price: fee(a.highestScore.id) },
    a.bestBowling && { name: "Best bowling", ...a.bestBowling, value: bowlFigures(a.bestBowling), note: "", price: fee(a.bestBowling.id) },
    a.bargain && { name: "Best bargain", ...a.bargain, value: `${Math.round(a.bargain.points)} points`, note: "", price: a.bargain.price },
    a.flop && { name: "Biggest flop", ...a.flop, value: `${Math.round(a.flop.points)} points`, note: "", price: a.flop.price },
  ];
  return (
    <ul>
      {rows.filter((r): r is Row => !!r).map((r) => (
        <li key={r.name} className="flex items-center gap-3 border-t border-line/60 py-2 first:border-t-0">
          <Face id={r.id} size="md" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="flex items-center gap-1.5 text-sm text-haze">{r.mark}{r.name}{r.match !== undefined && <button type="button" onClick={() => openMatch((r.match ?? 1) - 1)} className="-my-3 h-11 font-medium text-lilac underline underline-offset-4">match {r.match}</button>}</p>
            <p className="truncate font-display text-lg font-bold">{player(r.id).name}</p>
            <p className="flex items-center gap-1.5 text-sm"><Crest team={r.team} size={16} title={false} />{r.team}{r.price !== null && <span className="font-semibold text-gold">{money(r.price)}</span>}</p>
          </div>
          <p className="shrink-0 text-right leading-tight"><b className="font-display text-lg font-bold">{r.value}</b>{r.note && <span className="font-narrow block text-sm text-haze">{r.note}</span>}</p>
        </li>
      ))}
    </ul>
  );
}

function Squads({ first }: { first: TeamId }) {
  const { client, book, managers } = useSeason();
  const [team, setTeam] = useState<TeamId>(first);
  const era = client.state?.config.era ?? "now";
  const squad = [...book.fees.values()].filter((s) => s.team === team).sort((a, b) => (book.players.get(b.player)?.points ?? 0) - (book.players.get(a.player)?.points ?? 0));
  const spent = squad.reduce((sum, s) => sum + s.price, 0);
  const th = "py-1.5 text-right font-medium";
  const td = "text-right";
  return (
    <Frame label="Squads" className="p-3 sm:p-6">
      <h2 className="mb-2 text-2xl">What the money bought</h2>
      <Tabs label="Franchises" value={team} onChange={setTeam} items={book.teams.map((t) => ({ id: t, label: <span className="flex items-center gap-2"><Crest team={t} size={22} title={false} />{t}</span> }))}>
        <p className="py-3"><b className="font-display text-lg font-bold">{TEAMS[team].name}</b> <span className="text-haze">{managers.get(team)}, {finishText(finishOf(book, team)).toLowerCase()}, {money(spent)} spent</span></p>
        <table className="font-narrow w-full text-[0.95rem]">
          <caption className="sr-only">{TEAMS[team].name} squad, fees and season</caption>
          <thead className="text-sm text-haze">
            <tr><th scope="col" className="text-left font-medium">Player</th><th scope="col" className={cx(th, "max-sm:hidden")}>Rating</th><th scope="col" className={th}>Fee</th><th scope="col" className={cx(th, "max-sm:hidden")}>Matches</th><th scope="col" className={th}>Runs</th><th scope="col" className={cx(th, "max-md:hidden")}>Strike rate</th><th scope="col" className={th}>Wkts</th><th scope="col" className={cx(th, "max-md:hidden")}>Overs</th><th scope="col" className={cx(th, "max-md:hidden")}>Economy</th><th scope="col" className={th}><abbr title="Impact points" className="no-underline">Points</abbr></th></tr>
          </thead>
          <tbody>
            {squad.map((s) => {
              const p = player(s.player);
              const r = book.players.get(s.player);
              return (
                <tr key={s.player} className={cx("border-t border-line/60", !r && "text-haze")}>
                  <th scope="row" className="py-1.5 text-left font-medium">
                    <span className="flex items-center gap-2.5"><Face id={s.player} /><span className="min-w-0 truncate max-sm:max-w-28">{p.name}</span>{p.overseas && <Icon name="plane" size={13} title="Overseas" className="shrink-0 text-haze max-sm:hidden" />}</span>
                  </th>
                  <td className={cx(td, "max-sm:hidden")}><Rating size="sm" value={ratings(p, era).ovr} /></td>
                  <td className={cx(td, "font-semibold text-gold")}>{money(s.price)}</td>
                  <td className={cx(td, "max-sm:hidden")}>{r?.m ?? 0}</td>
                  <td className={td}>{r?.inn ? r.runs : "–"}</td>
                  <td className={cx(td, "max-md:hidden")}>{r?.balls ? ((r.runs * 100) / r.balls).toFixed(1) : "–"}</td>
                  <td className={td}>{r?.bBalls ? r.wkts : "–"}</td>
                  <td className={cx(td, "max-md:hidden")}>{r?.bBalls ? overs(r.bBalls) : "–"}</td>
                  <td className={cx(td, "max-md:hidden")}>{r?.bBalls ? ((r.conc * 6) / r.bBalls).toFixed(2) : "–"}</td>
                  <td className={cx(td, "font-display text-base font-bold")}>{r ? Math.round(r.points) : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Tabs>
    </Frame>
  );
}
