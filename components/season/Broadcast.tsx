"use client";

import { useEffect } from "react";
import { Crest } from "@/components/ui/Crest";
import { cx } from "@/components/ui/cx";
import { say, sfx } from "@/lib/audio";
import { overs } from "@/lib/format";
import { player } from "@/lib/players";
import { cardName } from "@/lib/sim/names";
import { TEAMS } from "@/lib/teams";
import type { BallEvent, SimMatch, TeamId } from "@/lib/types";
import { Face, Frame } from "./bits";
import { tapeOf } from "./book";
import { Charts, useKnown, WinCurve } from "./Charts";
import { useSeason } from "./context";
import { batFigures, bowlFigures, matchFigures, plural, resultLine, scoreText, STAGE_NAME, venueName } from "./facts";
import { Field } from "./Field";
import { usePlayhead, type Playhead } from "./playhead";
import { FINISH_PAUSE, indexAt, phaseAt, type MatchSchedule } from "./timeline";

export interface MatchView {
  match: SimMatch;
  schedule: MatchSchedule;
  head: Playhead;
  /** Where the match starts on this playhead. */
  offset: number;
}

/** One match, ball by ball: the ground on the left, the story on the right, the scorebug standing in front. */
export function Broadcast(view: MatchView) {
  const { match, schedule, head, offset } = view;
  useMatchSound(view);
  const phase = usePlayhead(head, (p) => phaseAt(schedule, p - offset));
  return (
    <Frame className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-3 sm:p-5 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-6 lg:pb-14">
        <div className="relative isolate h-[17.5rem] shrink-0 overflow-hidden bg-[#130f2b] cut-tl-20 cut-br-20 sm:h-[26rem] lg:h-auto lg:shrink">
          <Field match={match} schedule={schedule} head={head} offset={offset} className="absolute inset-0" />
          {phase === "intro" && <Toss match={match} />}
          {(phase === "first" || phase === "second") && <Moment {...view} />}
          {phase === "break" && <Break match={match} />}
          {phase === "super-over" && <SuperOver match={match} />}
          {phase === "result" && <Result match={match} />}
        </div>
        <div className="flex min-h-0 flex-col gap-4 max-lg:order-3">
          <Commentary {...view} />
          <Charts {...view} />
          <WinCurve {...view} />
        </div>
      </div>
      <Scorebug {...view} />
    </Frame>
  );
}

// ───────────────────────────────────────────────────────────── the scorebug

const EMPTY_BAT = { runs: 0, balls: 0 };

function Scorebug(view: MatchView) {
  const { match, schedule, head, offset } = view;
  const chasing = usePlayhead(head, (p) => p - offset >= schedule.chaseAt);
  const known = useKnown(view);
  const n = chasing ? 1 : 0;
  const inn = match.innings[n];
  const other = match.innings[1 - n];
  const i = known[n];
  // Before the first ball, the openers walk out with nothing against their names.
  const e: BallEvent = inn.events[Math.max(0, i)];
  const tape = tapeOf(inn.events);
  const k = Math.max(0, i);
  const started = i >= 0;
  const t = TEAMS[inn.team];
  const balls = started ? e.over * 6 + e.ball : 0;
  const score = started ? e.score : 0;
  const need = match.innings[0].runs + 1 - score;
  const left = 120 - balls;
  const finish = chasing && schedule.finishFrom !== null && i >= schedule.finishFrom - 1;
  const over = started ? inn.events.slice(tape.overFrom[k], k + 1) : [];
  return (
    <section aria-label="Score" className="relative z-10 max-lg:order-first max-lg:-mt-px lg:-mx-1 lg:-mb-1 lg:-mt-10">
      <div className="grid grid-cols-[auto_1fr] bg-raised cut-tl-16 cut-br-16 lg:h-23 lg:grid-cols-[auto_auto_minmax(0,1.5fr)_minmax(11rem,0.9fr)_minmax(0,0.9fr)_auto] lg:items-stretch">
        <div className="flex items-center gap-2.5 px-4 py-2 lg:flex-col lg:justify-center lg:gap-1 lg:px-6" style={{ background: t.color, color: t.ink }}>
          <Crest team={inn.team} size={40} title={t.name} />
          <span className="font-display font-bold leading-none">{inn.team}</span>
        </div>
        <div className="flex items-baseline gap-3 px-4 py-2 max-lg:justify-between lg:flex-col lg:items-start lg:justify-center lg:gap-1 lg:pl-5 lg:pr-7">
          <b className="nums font-display text-4xl font-bold leading-none lg:text-[2.9rem]">{score}<span className="text-[0.62em]">/{started ? e.wickets : 0}</span></b>
          <span className="font-narrow leading-none text-haze">{started ? `${e.over}.${e.ball}` : "0.0"} overs</span>
        </div>
        <div className="col-span-2 grid grid-cols-2 border-t border-line lg:col-span-1 lg:border-l lg:border-t-0">
          <Batter id={e.batter} line={started ? tape.striker[k] : EMPTY_BAT} strike out={started && e.wicket?.out === e.batter} />
          <Batter id={e.nonStriker} line={started ? tape.partner[k] : EMPTY_BAT} out={started && e.wicket?.out === e.nonStriker} />
        </div>
        <div className={cx("col-span-2 flex items-center justify-between gap-3 border-t border-line px-4 py-2 transition-colors lg:col-span-1 lg:flex-col lg:justify-center lg:gap-0.5 lg:border-l lg:border-t-0", finish && need > 0 && "bg-violet")}>
          {chasing ? (
            need > 0 ? (
              <>
                <b className={cx("font-display font-bold leading-tight", finish ? "text-2xl" : "text-xl")}>{need} from {left}</b>
                <span className={cx("font-narrow text-sm", finish ? "text-white" : "text-haze")}>{left > 0 ? `needs ${((need * 6) / left).toFixed(1)} an over` : "no balls left"}, target {match.innings[0].runs + 1}</span>
              </>
            ) : (
              <b className="font-display text-xl font-bold">Target reached</b>
            )
          ) : (
            <>
              <b className="font-display text-xl font-bold leading-tight">{balls ? ((score * 6) / balls).toFixed(1) : "0.0"} an over</b>
              <span className="font-narrow text-sm text-haze">batting first</span>
            </>
          )}
        </div>
        <div className="relative flex items-center gap-3 border-t border-line px-3 py-2 lg:border-l lg:border-t-0 lg:pl-24">
          <Face id={e.bowler} size="md" className="lg:absolute lg:bottom-0 lg:left-3 lg:h-25 lg:w-20 lg:cut-tl-12 lg:cut-br-12" />
          <span className="min-w-0">
            <span className="block truncate font-semibold leading-tight">{cardName(player(e.bowler))}</span>
            <span className="font-narrow block whitespace-nowrap text-haze">{started ? `${tape.bowler[k].wickets}/${tape.bowler[k].runs} (${overs(tape.bowler[k].balls)})` : "0/0"}</span>
          </span>
        </div>
        <div className="flex flex-col justify-center gap-1.5 border-t border-line px-3 py-2 lg:w-60 lg:border-l lg:border-t-0 lg:px-4">
          <span className="text-sm leading-none text-haze max-lg:hidden">This over, {TEAMS[other.team].id} bowling</span>
          <ol aria-label="This over" className="flex flex-wrap gap-1">{over.slice(-8).map((b, x) => <BallChip key={x} e={b} />)}</ol>
        </div>
      </div>
    </section>
  );
}

function Batter({ id, line, strike, out }: { id: string; line: { runs: number; balls: number }; strike?: boolean; out?: boolean }) {
  return (
    <div className={cx("relative flex items-center gap-2.5 px-3 py-2 lg:pl-24", !strike && "border-l border-line/60 lg:border-l-0")}>
      <Face key={id} id={id} size="md" className="animate-fade lg:absolute lg:bottom-0 lg:left-2 lg:h-25 lg:w-20 lg:cut-tl-12 lg:cut-br-12" />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 font-semibold leading-tight">
          <span className={cx("truncate", out && "text-stop")}>{cardName(player(id))}</span>
          {strike && <span title="On strike" className="size-1.5 shrink-0 rounded-full bg-chalk" />}
        </span>
        <span className="nums font-display text-xl font-bold leading-tight">{line.runs} <span className="font-narrow text-base font-normal text-haze">({line.balls})</span></span>
      </span>
    </div>
  );
}

export function BallChip({ e }: { e: BallEvent }) {
  const extra = e.extra === "wide" ? "wd" : e.extra === "noball" ? "nb" : e.extra === "bye" ? "b" : e.extra === "legbye" ? "lb" : "";
  const text = e.wicket ? "W" : extra ? `${e.runs + e.extras > 1 ? e.runs + e.extras : ""}${extra}` : String(e.runs || "·");
  return (
    <li className={cx("font-narrow grid size-7 place-items-center rounded-full text-sm font-bold", e.wicket ? "bg-[#c4283a] text-white" : e.runs === 6 ? "bg-chalk text-ink" : e.runs === 4 ? "bg-lilac text-ink" : "bg-line text-chalk")}>{text}</li>
  );
}

// ─────────────────────────────────────────────────────────── words and moments

/** Balls worth a sentence: the slow ones. In between, the last line stays up long enough to read. */
function useTold({ match, schedule, head, offset }: MatchView): number {
  return usePlayhead(head, (p) => {
    const t = p - offset;
    const n = t >= schedule.chaseAt ? 1 : 0;
    for (let i = indexAt(schedule.known[n], t); i >= 0; i--) {
      if (schedule.held[n].has(i) || (n === 1 && schedule.finishFrom !== null && i >= schedule.finishFrom)) return n * 1000 + i;
      if (match.innings[n].events[i].wicket && t - schedule.known[n][i] < 2500) return n * 1000 + i;
    }
    return n && t < schedule.balls[1][0] + 1 ? -1 : n * 1000;
  });
}

function Commentary(view: MatchView) {
  const { sim } = useSeason().book;
  const told = useTold(view);
  if (told < 0) return <p className="min-h-20 text-lg leading-snug text-haze">The chase is about to start.</p>;
  const n = told >= 1000 ? 1 : 0;
  const e = view.match.innings[n].events[told % 1000];
  return (
    <div className="min-h-20">
      <p className="font-narrow text-sm text-haze">{e.over}.{e.ball}, {cardName(player(e.bowler))} to {cardName(player(e.batter))}</p>
      <p key={told} className="mt-1 line-clamp-2 animate-fade text-lg font-medium leading-snug">{sim.commentary(view.match, n, told % 1000)}</p>
    </div>
  );
}

type Beat = { word: string; team: TeamId; id: string; note: string };

/** What a slow ball stamps on the picture, if anything. */
function beatOf(match: SimMatch, n: 0 | 1, i: number): Beat | null {
  const inn = match.innings[n];
  const e = inn.events[i];
  const tape = tapeOf(inn.events);
  if (e.wicket) {
    const line = inn.batting.find((b) => b.id === e.wicket?.out);
    return { word: "Out", team: match.innings[1 - n].team, id: e.wicket.out, note: line ? `${batFigures(line)}, ${line.out}` : "" };
  }
  const s = tape.striker[i];
  const had = s.runs - e.runs;
  const mark = s.runs >= 100 && had < 100 ? "100" : s.runs >= 50 && had < 50 ? "50" : null;
  if (mark || e.runs === 6 || e.runs === 4) return { word: mark ?? (e.runs === 6 ? "Six" : "Four"), team: inn.team, id: e.batter, note: `${s.runs} from ${s.balls}` };
  return null;
}

function Moment({ match, schedule, head, offset }: MatchView) {
  const key = usePlayhead(head, (p) => {
    const t = p - offset;
    const n = t >= schedule.chaseAt ? 1 : 0;
    const from = schedule.finishFrom;
    if (n && from !== null && t >= schedule.balls[1][from] - FINISH_PAUSE && t < schedule.balls[1][from]) return -2;
    for (let i = indexAt(schedule.known[n], t); i >= 0 && t - schedule.known[n][i] < 1250; i--) if (schedule.held[n].has(i) || (n && from !== null && i >= from)) return n * 1000 + i;
    return -1;
  });
  if (key === -1) return null;
  if (key === -2) {
    const from = schedule.finishFrom ?? 0;
    const chase = match.innings[1];
    const lastOver = chase.events[from].over === 19;
    const need = match.innings[0].runs + 1 - (from ? chase.events[from - 1].score : 0);
    return (
      <div className="absolute inset-0 grid place-items-center bg-hall/55 text-center">
        <div className="animate-pop">
          <p className="font-stencil text-5xl uppercase leading-none sm:text-7xl">{lastOver ? "Last over" : "Two overs left"}</p>
          <p className="mt-3 font-display text-2xl font-bold sm:text-3xl">{chase.team} need {need}</p>
        </div>
      </div>
    );
  }
  const beat = beatOf(match, key >= 1000 ? 1 : 0, key % 1000);
  if (!beat) return null;
  const t = TEAMS[beat.team];
  return (
    <div key={key} className="absolute bottom-4 left-4 flex items-end gap-3 sm:bottom-14 lg:bottom-16">
      <Face id={beat.id} size="lg" className="animate-rise sm:h-35 sm:w-28" />
      <div>
        <p className="w-fit origin-bottom-left animate-stamp px-4 pb-1.5 pt-2.5 font-stencil text-5xl uppercase leading-none cut-tr-12 cut-bl-12 sm:text-7xl" style={{ background: t.color, color: t.ink }}>{beat.word}</p>
        <p className="mt-2 bg-hall/90 px-3 py-1.5 leading-tight">
          <b className="font-semibold">{player(beat.id).name}</b>
          <span className="font-narrow block text-haze">{beat.note}</span>
        </p>
      </div>
    </div>
  );
}

const Card = ({ children, tall }: { children: React.ReactNode; tall?: boolean }) => <div className={cx("absolute inset-0 grid animate-fade place-items-center bg-hall/78 p-4 text-center", tall && "lg:pb-14")}>{children}</div>;

function Toss({ match }: { match: SimMatch }) {
  const [one, two] = match.innings;
  return (
    <Card tall>
      <div>
        <p className="font-stencil text-5xl uppercase leading-none sm:text-8xl">{STAGE_NAME[match.stage]}</p>
        <div className="mt-5 flex items-center justify-center gap-6 sm:mt-8 sm:gap-10">
          {[one, two].map((s) => (
            <div key={s.team} className="w-28 sm:w-44">
              <Crest team={s.team} size={96} title={false} className="mx-auto max-sm:h-16 max-sm:w-auto" />
              <p className="mt-2 font-display font-bold leading-tight sm:text-xl">{TEAMS[s.team].name}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm sm:mt-6 sm:text-base">{venueName(match.venue)}. {TEAMS[match.toss.winner].city} won the toss and chose to {match.toss.chose}.</p>
      </div>
    </Card>
  );
}

function Break({ match }: { match: SimMatch }) {
  const [one, two] = match.innings;
  const bat = one.batting.reduce((a, b) => (b.runs > a.runs ? b : a));
  const bowl = one.bowling.reduce((a, b) => (b.wickets > a.wickets || (b.wickets === a.wickets && b.runs < a.runs) ? b : a));
  return (
    <Card tall>
      <div>
        <p className="font-display text-xl font-semibold sm:text-2xl">{TEAMS[two.team].city} need</p>
        <p className="font-display text-7xl font-bold leading-none sm:text-9xl">{one.runs + 1}</p>
        <p className="mt-4">{cardName(player(bat.id))} {batFigures(bat)} for {one.team}. {cardName(player(bowl.id))} {bowlFigures(bowl)} for {two.team}.</p>
      </div>
    </Card>
  );
}

function SuperOver({ match }: { match: SimMatch }) {
  const so = match.superOver;
  if (!so) return null;
  return (
    <Card tall>
      <div>
        <p className="font-stencil text-5xl uppercase leading-none sm:text-8xl">Super Over</p>
        <p className="mt-3">Level on {match.innings[0].runs} after twenty overs each.</p>
        <div className="mt-6 flex justify-center gap-10">
          {[so.first, so.second].map((s) => (
            <p key={s.team} className="font-display text-4xl font-bold sm:text-5xl">
              <Crest team={s.team} size={56} title={s.team} className="mx-auto mb-3" />
              {s.runs}/{s.wickets}
            </p>
          ))}
        </div>
      </div>
    </Card>
  );
}

function Result({ match }: { match: SimMatch }) {
  const p = player(match.pom);
  return (
    <Card tall>
      <div className="flex flex-col items-center">
        <Crest team={match.winner} size={92} title={false} className="animate-pop max-sm:h-14 max-sm:w-auto" />
        <p className="mt-3 max-w-[16ch] font-display text-3xl font-bold leading-[1.02] sm:text-5xl">{resultLine(match)}</p>
        <p className="font-narrow mt-2 text-haze sm:text-lg">{match.innings.map((i) => `${i.team} ${scoreText(i)}`).join(", ")}</p>
        <div className="mt-3 flex items-center gap-3 text-left sm:mt-6">
          <Face id={match.pom} size="lg" className="max-sm:h-15 max-sm:w-12" />
          <p>
            <span className="block text-sm text-haze">Player of the match</span>
            <b className="block font-display text-lg font-bold sm:text-xl">{p.name}</b>
            <span className="font-narrow">{matchFigures(match, match.pom)}</span>
          </p>
        </div>
      </div>
    </Card>
  );
}

// ──────────────────────────────────────────────────────────────────── sound

/** Fires only for what was just played, so a skip or a woken tab stays quiet. */
function useMatchSound({ match, schedule, head, offset }: MatchView) {
  useEffect(() => {
    let quietUntil = 0;
    return head.subscribe(() => {
      const span = head.played();
      if (!span) return;
      const [from, to] = [span.from - offset, span.to - offset];
      const crossed = (at: number | null) => at !== null && at > from && at <= to;
      const clock = head.clock();
      const talk = clock.live || clock.speed === 1;
      if (crossed(1) && talk) say(`${STAGE_NAME[match.stage]}. ${TEAMS[match.home].name} against ${TEAMS[match.away].name}.`);
      if (crossed(schedule.breakAt) && talk) say(`${TEAMS[match.innings[1].team].city} need ${plural(match.innings[0].runs + 1, "run")} to win.`);
      if (crossed(schedule.resultAt)) {
        sfx.roar(1);
        sfx.applause(1);
        if (talk) say(`${resultLine(match)}.`);
      }
      const f = schedule.finishFrom;
      if (f !== null && crossed(schedule.balls[1][f] - FINISH_PAUSE)) {
        sfx.call(true);
        const need = match.innings[0].runs + 1 - (f ? match.innings[1].events[f - 1].score : 0);
        if (talk) say(`${plural(need, "run")} to win.`);
      }
      for (const n of [0, 1] as const) {
        const i = indexAt(schedule.known[n], to);
        if (i < 0 || !crossed(schedule.known[n][i])) continue;
        const e = match.innings[n].events[i];
        const slow = schedule.held[n].has(i) || (n === 1 && f !== null && i >= f);
        if (!slow && performance.now() < quietUntil) continue;
        if (e.wicket) {
          sfx.wicket();
          sfx.roar(slow ? 0.7 : 0.3);
          if (slow && talk) say(`Out! ${cardName(player(e.wicket.out))} goes.`);
        } else if (e.runs >= 4) {
          sfx.bat(true);
          if (slow || e.runs === 6) sfx.roar(e.runs === 6 ? 0.6 : 0.3);
        } else if (slow && e.runs) sfx.bat(false);
        else continue;
        quietUntil = performance.now() + 260;
      }
    });
  }, [match, schedule, head, offset]);
}
