"use client";

import { memo, useCallback, useMemo, useRef } from "react";
import { Crest } from "@/components/ui/Crest";
import { cx } from "@/components/ui/cx";
import { overs } from "@/lib/format";
import { player } from "@/lib/players";
import { TEAMS } from "@/lib/teams";
import type { SimMatch } from "@/lib/types";
import { Face, Frame } from "./bits";
import { settled, type CapRow } from "./book";
import { useSeason } from "./context";
import { matchFigures, plural, resultLine, scoreText, venueName } from "./facts";
import { useGlide } from "./motion";
import { PointsTable } from "./PointsTable";
import { usePlayhead, usePlayheadFrame } from "./playhead";
import { DECIDED, decidedAt, indexAt } from "./timeline";

/** The league at a gallop: the table is the picture, the matches feed it. */
export function LeagueView() {
  const { book, head, mine, managers, openMatch } = useSeason();
  const { result, timeline } = book;
  const n = result.leagueMatches;
  const decided = Math.min(n, usePlayhead(head, (p) => decidedAt(timeline, p)));
  const now = Math.min(n - 1, usePlayhead(head, (p) => Math.max(0, indexAt(timeline.league, p))));
  const match = result.matches[now];
  const marks = useMemo(() => settled(book, decided), [book, decided]);
  const playing = useMemo(() => (decided > now ? [] : [match.home, match.away]), [decided, now, match]);
  const showLine = book.places < book.teams.length;
  const last = decided > 0 ? decided - 1 : null;
  const results = Array.from({ length: Math.min(4, Math.max(0, decided - 1)) }, (_, i) => decided - 2 - i);
  const next = Array.from({ length: Math.min(4, Math.max(0, n - now - 1)) }, (_, i) => now + 1 + i);

  return (
    <Frame className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1.18fr)_minmax(0,1fr)]">
      <section aria-labelledby="table" className="flex min-h-0 flex-col p-3 max-lg:order-2 sm:p-6 lg:border-r lg:border-line">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 id="table" className="text-2xl sm:text-3xl">Points table</h2>
          {showLine && <p className="text-right text-sm text-haze">Top {book.places === 4 ? "four" : "two"} go through</p>}
        </div>
        <div className="min-h-0 flex-1">
          <PointsTable tall rows={book.tables[decided]} places={showLine ? book.places : null} mine={mine} managers={managers} marks={marks} playing={playing} />
        </div>
      </section>

      <div className="contents min-h-0 flex-col lg:flex">
        <NowPlaying key={now} match={match} from={timeline.league[now]} to={timeline.league[now + 1]} onOpen={decided > now ? () => openMatch(now) : null} />
        <LatestResult match={last === null ? null : result.matches[last]} onOpen={() => last !== null && openMatch(last)} />
        <div className="grid flex-1 content-start gap-x-6 gap-y-5 p-3 max-lg:order-3 sm:grid-cols-2 sm:p-6 lg:pt-4">
          <Fixtures title="Earlier results" empty="The first results are on their way." rows={results} matches={result.matches} done onOpen={openMatch} />
          <Fixtures title="Coming up" empty="That was the last league match." rows={next} matches={result.matches} />
          <CapRace title="Orange Cap" unit="runs" color="#ff8a2b" rows={book.runs[decided]} />
          <CapRace title="Purple Cap" unit="wickets" color="#b07bff" rows={book.wickets[decided]} />
        </div>
      </div>
    </Frame>
  );
}

/** Scores roll up as the match is played. Only text nodes change, so nothing renders per frame. */
function NowPlaying({ match, from, to, onOpen }: { match: SimMatch; from: number; to: number; onOpen: (() => void) | null }) {
  const { head } = useSeason();
  const box = useRef<HTMLDivElement>(null);
  const [one, two] = match.innings;
  const draw = useCallback(
    (pos: number) => {
      const el = box.current;
      if (!el) return;
      const share = Math.min(1, Math.max(0, (pos - from) / (to - from)) / DECIDED);
      const put = (key: string, text: string) => {
        const node = el.querySelector(`[data-n="${key}"]`);
        if (node && node.textContent !== text) node.textContent = text;
      };
      [one, two].forEach((inn, i) => {
        const p = Math.min(1, Math.max(0, share * 2 - i));
        const e = p > 0 ? inn.events[Math.min(inn.events.length, Math.ceil(p * inn.events.length)) - 1] : undefined;
        put(`s${i}`, e ? scoreText({ runs: e.score, wickets: e.wickets }) : "");
        put(`o${i}`, e ? `${p === 1 ? overs(inn.balls) : `${e.over}.${e.ball}`} ov` : i ? "yet to bat" : "");
        if (i && share < 1) put("line", e ? `${two.team} need ${plural(one.runs + 1 - e.score, "run")} from ${Math.max(0, 120 - e.over * 6 - e.ball)}` : `${match.toss.winner} won the toss and chose to ${match.toss.chose}`);
      });
      if (share === 1) put("line", resultLine(match, (t) => t));
    },
    [match, one, two, from, to],
  );
  usePlayheadFrame(head, draw);
  return (
    <section aria-label="Current match" className="border-b border-line p-3 max-lg:order-1 sm:px-6 sm:py-4">
      <div ref={box}>
        <p className="flex justify-between gap-4 text-sm text-haze">
          <span>Match {match.n}</span>
          <span className="truncate">{venueName(match.venue)}</span>
        </p>
        <div className="mt-1.5 grid grid-cols-2 gap-x-6">
          {match.innings.map((inn, i) => (
            <div key={inn.team} className="flex items-center gap-3">
              <Crest team={inn.team} size={46} title={TEAMS[inn.team].name} />
              <p className="font-display leading-none">
                <span data-n={`s${i}`} className="nums block h-8 text-[2rem] font-bold sm:text-4xl sm:leading-8" />
                <span className="mt-1.5 flex gap-1.5 text-sm">
                  <b className="font-semibold">{inn.team}</b> <span data-n={`o${i}`} className="font-narrow text-haze" />
                </span>
              </p>
            </div>
          ))}
        </div>
        <p className="mt-2 flex min-h-6 items-center justify-between gap-3 text-[0.95rem]">
          <span data-n="line" className="truncate" />
          {onOpen && (
            <button type="button" onClick={onOpen} className="-my-2 h-10 shrink-0 font-medium text-lilac underline underline-offset-4">Scorecard</button>
          )}
        </p>
      </div>
    </section>
  );
}

/** The last result stays up for a whole match, long enough to be read. His portrait steps over the frame. */
function LatestResult({ match, onOpen }: { match: SimMatch | null; onOpen: () => void }) {
  if (!match)
    return (
      <section aria-label="Latest result" className="flex min-h-34 items-center border-b border-line p-3 text-haze max-lg:hidden sm:px-6">
        <p>First ball of the season. Results land here.</p>
      </section>
    );
  const p = player(match.pom);
  return (
    <section aria-label="Latest result" className="relative border-b border-line max-lg:order-2 max-lg:border-t">
      <button type="button" onClick={onOpen} className="flex min-h-34 w-full items-center gap-4 p-3 pr-28 text-left hover:bg-raised/60 sm:px-6 sm:pr-40">
        <span key={match.n} className="min-w-0 animate-fade">
          <span className="block text-sm text-haze">Full time, match {match.n}</span>
          <span className="mt-1 block font-display text-xl font-bold leading-tight sm:text-2xl">{resultLine(match, (t) => t)}</span>
          <span className="mt-2.5 block font-semibold leading-tight">{p.name}</span>
          <span className="font-narrow block text-haze">Player of the match, {matchFigures(match, match.pom)}</span>
        </span>
      </button>
      <span key={match.pom} aria-hidden className="pointer-events-none absolute bottom-0 right-3 animate-fade sm:-right-2">
        <Face id={match.pom} size="xl" className="max-sm:h-30 max-sm:w-24" />
      </span>
    </section>
  );
}

const Fixtures = memo(function Fixtures({ title, rows, matches, done, onOpen, empty }: { title: string; rows: number[]; matches: SimMatch[]; done?: boolean; onOpen?: (i: number) => void; empty: string }) {
  const list = useRef<HTMLUListElement>(null);
  useGlide(list, rows.join());
  return (
    <section aria-label={title} className="lg:min-h-42">
      <h3 className="mb-1.5 text-base">{title}</h3>
      {!rows.length && <p className="text-sm text-haze">{empty}</p>}
      <ul ref={list} className="font-narrow text-[0.95rem]">
        {rows.map((i) => {
          const m = matches[i];
          const line = m.innings.map((inn, k) => (
            <span key={k} className={cx("flex items-center gap-1.5", done && m.winner !== inn.team && "text-haze")}>
              <Crest team={inn.team} size={20} title={false} />
              <b className="font-display font-semibold">{inn.team}</b>
              {done && scoreText(inn)}
            </span>
          ));
          return (
            <li key={i} data-flip={i} className="border-t border-line/60">
              {done ? (
                <button type="button" onClick={() => onOpen?.(i)} aria-label={`Match ${m.n}: ${resultLine(m)}. Open scorecard.`} className="grid h-11 w-full grid-cols-2 items-center text-left hover:bg-raised lg:h-9">{line}</button>
              ) : (
                <span className="grid h-11 grid-cols-[1fr_1fr_auto] items-center lg:h-9">{line}<span className="text-sm text-haze">{m.n}</span></span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
});

const CapRace = memo(function CapRace({ title, unit, color, rows }: { title: string; unit: string; color: string; rows: CapRow[] }) {
  const list = useRef<HTMLOListElement>(null);
  const shown = rows.slice(0, 4);
  useGlide(list, shown.map((r) => r.id).join());
  return (
    <section aria-label={title}>
      <h3 className="mb-1.5 flex items-center gap-2 text-base">
        <Cap color={color} /> {title} <span className="ml-auto font-sans text-sm font-normal text-haze">{unit}</span>
      </h3>
      <ol ref={list} className="font-narrow text-[0.95rem]">
        {shown.map((r) => (
          <li key={r.id} data-flip={r.id} className="flex h-11 items-center gap-2.5 border-t border-line/60">
            <Face id={r.id} size="xs" />
            <span className="min-w-0 flex-1 truncate font-medium">{player(r.id).name}</span>
            <Crest team={r.team} size={18} title={r.team} />
            <b className="w-9 text-right font-display text-lg font-bold">{r.value}</b>
          </li>
        ))}
      </ol>
    </section>
  );
});

/** The real caps are these colours. */
export function Cap({ color, size = 24 }: { color: string; size?: number }) {
  return (
    <svg viewBox="0 0 28 20" width={size} height={(size * 20) / 28} aria-hidden focusable="false">
      <path d="M4 13V9l4-6 6-2 6 2 3 6v4z" fill={color} />
      <path d="M14 1l6 2 3 6v4h-9z" fill="#000" opacity=".16" />
      <path d="M3 13h20l5 4-6 2-10-2-9 1z" fill={color} />
      <path d="M3 13h20l5 4-6 2-10-2-9 1z" fill="#000" opacity=".28" />
    </svg>
  );
}
