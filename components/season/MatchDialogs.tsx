"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Crest } from "@/components/ui/Crest";
import { Dialog } from "@/components/ui/Dialog";
import { HallBackdrop } from "@/components/ui/HallBackdrop";
import { Tabs } from "@/components/ui/Tabs";
import { cx } from "@/components/ui/cx";
import { overs } from "@/lib/format";
import { player } from "@/lib/players";
import { TEAMS } from "@/lib/teams";
import type { Innings, SimMatch, TeamId } from "@/lib/types";
import { Broadcast } from "./Broadcast";
import { Face } from "./bits";
import { useSeason } from "./context";
import { joinWords, matchFigures, resultLine, scoreText, STAGE_NAME, venueName } from "./facts";
import { createPlayhead, useClockState, usePlayhead, type Playhead } from "./playhead";
import { PACE, scheduleMatch } from "./timeline";
import { SpeedPicker } from "./Transport";

export function ScorecardDialog({ match, onClose, onReplay }: { match: SimMatch | null; onClose: () => void; onReplay: () => void }) {
  return (
    <Dialog open={match !== null} onClose={onClose} title={match ? (match.stage === "league" ? `Match ${match.n}` : STAGE_NAME[match.stage]) : ""}>
      {match && <Scorecard key={match.n} match={match} onReplay={onReplay} />}
    </Dialog>
  );
}

function Scorecard({ match, onReplay }: { match: SimMatch; onReplay: () => void }) {
  const [tab, setTab] = useState<"0" | "1">("0");
  const inn = match.innings[tab === "0" ? 0 : 1];
  const so = match.superOver;
  return (
    <div className="-mt-2">
      <p className="font-display text-xl font-bold leading-tight">{resultLine(match)}</p>
      <p className="mt-1 text-sm text-haze">{venueName(match.venue)}. {TEAMS[match.toss.winner].city} won the toss and chose to {match.toss.chose}.{so && ` Super Over: ${so.first.team} ${so.first.runs}/${so.first.wickets}, ${so.second.team} ${so.second.runs}/${so.second.wickets}.`}</p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-3">
          <Face id={match.pom} size="md" />
          <span className="leading-tight"><span className="block text-sm text-haze">Player of the match</span><b className="font-semibold">{player(match.pom).name}</b>, {matchFigures(match, match.pom)}</span>
        </span>
        <Button icon="play" onClick={onReplay}>Watch it ball by ball</Button>
      </div>
      <div className="mt-5">
        <Tabs label="Innings" value={tab} onChange={setTab} items={match.innings.map((i, k) => ({ id: String(k) as "0" | "1", label: `${i.team} ${scoreText(i)}` }))}>
          <Card innings={inn} bowling={match.innings[tab === "0" ? 1 : 0].team} />
        </Tabs>
      </div>
    </div>
  );
}

function Card({ innings: i, bowling }: { innings: Innings; bowling: TeamId }) {
  const th = "py-1.5 text-right font-medium";
  const td = "text-right align-top py-1.5";
  return (
    <div className="font-narrow text-[0.95rem]">
      <table className="mt-3 w-full">
        <caption className="sr-only">{TEAMS[i.team].name} batting</caption>
        <thead className="text-sm text-haze">
          <tr><th scope="col" className="text-left font-medium">Batter</th><th scope="col" className={th}>Runs</th><th scope="col" className={th}>Balls</th><th scope="col" className={cx(th, "max-sm:hidden")}>4s</th><th scope="col" className={cx(th, "max-sm:hidden")}>6s</th><th scope="col" className={th}>SR</th></tr>
        </thead>
        <tbody>
          {i.batting.map((b) => (
            <tr key={b.id} className="border-t border-line/60">
              <th scope="row" className="py-1.5 pr-2 text-left font-normal leading-tight">
                <b className="font-semibold">{player(b.id).name}</b>
                <span className="block text-sm text-haze">{b.out ?? "not out"}</span>
              </th>
              <td className={cx(td, "w-12 text-base font-bold")}>{b.runs}</td><td className={cx(td, "w-12")}>{b.balls}</td><td className={cx(td, "w-9 max-sm:hidden")}>{b.fours}</td><td className={cx(td, "w-9 max-sm:hidden")}>{b.sixes}</td>
              <td className={cx(td, "w-16")}>{b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : "–"}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-line"><th scope="row" className="py-2 text-left font-semibold">Total, with {i.extras} extras</th><td className="text-right text-base font-bold">{scoreText(i)}</td><td colSpan={4} className="text-right">{overs(i.balls)} overs</td></tr>
        </tfoot>
      </table>
      {i.dnb.length > 0 && <p className="mt-2 text-haze">Did not bat: {joinWords(i.dnb.map((id) => player(id).name))}.</p>}
      {i.falls.length > 0 && (
        <p className="mt-2 leading-relaxed"><span className="text-haze">Fall of wickets: </span>{i.falls.map((f) => `${f.score}/${f.wicket} (${player(f.id).short}, ${overs(f.ball)})`).join(", ")}</p>
      )}
      {i.impact && <p className="mt-2"><span className="text-haze">Impact player for {i.team}: </span>{player(i.impact.in).name} for {player(i.impact.out).name}</p>}
      {i.fieldImpact && <p className="mt-2"><span className="text-haze">Impact player for {bowling}: </span>{player(i.fieldImpact.in).name} for {player(i.fieldImpact.out).name}</p>}
      <table className="mt-5 w-full">
        <caption className="sr-only">{TEAMS[bowling].name} bowling</caption>
        <thead className="text-sm text-haze">
          <tr><th scope="col" className="text-left font-medium">Bowler</th>{["Overs", "Mdns", "Runs", "Wkts", "Dots", "Econ"].map((h) => <th key={h} scope="col" className={cx(th, (h === "Mdns" || h === "Dots") && "max-sm:hidden")}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {i.bowling.map((b) => (
            <tr key={b.id} className="border-t border-line/60">
              <th scope="row" className="py-1.5 text-left font-semibold">{player(b.id).name}</th>
              <td className={td}>{overs(b.balls)}</td><td className={cx(td, "max-sm:hidden")}>{b.maidens}</td><td className={td}>{b.runs}</td><td className={cx(td, "text-base font-bold")}>{b.wickets}</td><td className={cx(td, "max-sm:hidden")}>{b.dots}</td><td className={td}>{b.balls ? ((b.runs * 6) / b.balls).toFixed(2) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Every match with a result so far. Nothing the viewer has not reached yet. */
export function MatchList({ decided, onOpen }: { decided: number; onOpen: (i: number) => void }) {
  const { book, mine } = useSeason();
  const [team, setTeam] = useState<TeamId | "all">("all");
  const list = book.result.matches.slice(0, decided).map((m, i) => ({ m, i })).filter(({ m }) => team === "all" || m.home === team || m.away === team).reverse();
  return (
    <>
      <label className="flex items-center gap-3 font-display font-semibold">
        Show
        <select value={team} onChange={(e) => setTeam(e.target.value as TeamId | "all")} className="h-11 flex-1 bg-raised px-3 font-sans font-medium text-chalk cut-tr-10 cut-bl-10">
          <option value="all">every match</option>
          {book.teams.map((t) => <option key={t} value={t}>{TEAMS[t].name}{t === mine ? " (you)" : ""}</option>)}
        </select>
      </label>
      {!list.length && <p className="mt-4 text-haze">No results yet.</p>}
      <ul className="font-narrow mt-3">
        {list.map(({ m, i }) => (
          <li key={i} className="border-t border-line/60">
            <button type="button" onClick={() => onOpen(i)} className="w-full py-2.5 text-left hover:bg-raised">
              <span className="flex items-center gap-x-5">
                {m.innings.map((inn) => (
                  <span key={inn.team} className={cx("flex w-32 items-center gap-1.5", m.winner !== inn.team && "text-haze")}><Crest team={inn.team} size={22} title={false} /><b className="font-display font-semibold">{inn.team}</b> {scoreText(inn)}</span>
                ))}
              </span>
              <span className="mt-0.5 block text-sm text-haze">{m.stage === "league" ? `Match ${m.n}` : STAGE_NAME[m.stage]}: {resultLine(m, (t) => t)}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Any match again, on a clock of its own, over the whole window. */
export function ReplayDialog({ match, onClose }: { match: SimMatch; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { client } = useSeason();
  const schedule = useMemo(() => scheduleMatch(match, match.stage === "final" ? PACE.final : PACE.replay), [match]);
  const [head] = useState(() => createPlayhead({ now: () => performance.now(), startedAt: 0, end: schedule.length, clock: { live: false, at: 0, since: performance.now(), speed: 1, paused: false } }));
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={`Replay: ${TEAMS[match.home].name} against ${TEAMS[match.away].name}`} className="hall fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto p-0">
      <div className="relative isolate flex min-h-full flex-col px-3 pb-3 sm:px-4 lg:h-full">
        <HallBackdrop />
        <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-1">
          <h2 className="min-w-0 flex-1 truncate text-lg">{match.home} v {match.away}{client.mode === "room" && <span className="font-sans text-sm font-normal text-haze max-sm:hidden"> The season carries on without you</span>}</h2>
          <ReplayControls head={head} length={schedule.length} />
          <IconButton icon="close" label="Close replay" onClick={() => ref.current?.close()} />
        </div>
        <Broadcast match={match} schedule={schedule} head={head} offset={0} />
      </div>
    </dialog>
  );
}

function ReplayControls({ head, length }: { head: Playhead; length: number }) {
  const clock = useClockState(head);
  const second = usePlayhead(head, (p) => Math.floor(p / 500));
  const over = usePlayhead(head, (p) => p >= length);
  const paused = over || (!clock.live && clock.paused);
  return (
    <div className="flex items-center gap-2 max-sm:order-last max-sm:w-full">
      <IconButton
        icon={over ? "refresh" : paused ? "play" : "pause"}
        label={over ? "Watch again" : paused ? "Play" : "Pause"}
        onClick={() => {
          if (over) {
            head.seek(0);
            head.setPaused(false);
          } else head.setPaused(!paused);
        }}
      />
      <input type="range" aria-label="Position in the match" min={0} max={Math.ceil(length / 500)} value={second} onChange={(e) => head.seek(Number(e.target.value) * 500)} className="h-11 min-w-0 flex-1 accent-violet-hot sm:w-48" />
      <SpeedPicker speed={clock.live ? 1 : clock.speed} onSpeed={head.setSpeed} />
    </div>
  );
}
