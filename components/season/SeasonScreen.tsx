"use client";

import { Suspense, use, useEffect, useEffectEvent, useMemo, useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { sfx, soundPrefs, startMurmur, stopMurmur, hush } from "@/lib/audio";
import { TEAMS } from "@/lib/teams";
import type { GameClient, GameState } from "@/lib/types";
import { Frame } from "./bits";
import { settled, type SeasonBook } from "./book";
import { Bracket } from "./Bracket";
import { Broadcast } from "./Broadcast";
import { Champions } from "./Champions";
import { SeasonProvider, useSeason, type SeasonView } from "./context";
import { resultLine, STAGE_NAME } from "./facts";
import { Hall, HallBar, HallWait, toggleSound } from "./HallBar";
import { LeagueView } from "./LeagueView";
import { MatchList, ReplayDialog, ScorecardDialog } from "./MatchDialogs";
import { PointsTable } from "./PointsTable";
import { createPlayhead, loadClock, saveClock, usePlayhead } from "./playhead";
import { loadSeason, retrySim, seasonKey } from "./sim";
import { decidedAt, indexAt, stopAt } from "./timeline";
import { skipAhead, Transport } from "./Transport";

/** The season plays itself, on a clock the whole room shares. */
export default function SeasonScreen({ client }: { client: GameClient }) {
  const [, retry] = useState(0);
  const { state } = client;
  if (!state?.season || !state.auction) return <HallWait title="Playing the season" />;
  return (
    <Suspense fallback={<HallWait title="Playing the season" />}>
      <Loaded
        key={seasonKey(state)}
        client={client}
        state={state}
        source={loadSeason(state)}
        onRetry={() => {
          retrySim();
          retry((n) => n + 1);
        }}
      />
    </Suspense>
  );
}

function Loaded({ client, state, source, onRetry }: { client: GameClient; state: GameState; source: Promise<SeasonBook | null>; onRetry: () => void }) {
  const book = use(source);
  return book ? <Season client={client} state={state} book={book} /> : <HallWait title="The season did not load" retry={onRetry} />;
}

function Season({ client, state, book }: { client: GameClient; state: GameState; book: SeasonBook }) {
  const { result, timeline } = book;
  const storage = `paddle-up:season:${state.season?.seed}`;
  const [head] = useState(() =>
    createPlayhead({ now: client.now, startedAt: state.season?.startedAt ?? 0, end: timeline.championsAt, clock: loadClock(storage), onClock: (c) => saveClock(storage, c) }),
  );
  const [open, setOpen] = useState<number | null>(null);
  const [replay, setReplay] = useState<number | null>(null);
  const [panel, setPanel] = useState<"matches" | "table" | null>(null);
  const at = usePlayhead(head, (p) => stopAt(timeline, p));
  const stop = timeline.stops[at];

  useEffect(() => head.follow(client.now), [head, client.now]);
  // The auction's own speed would multiply with ours.
  const hurried = client.solo && client.solo.speed !== 1 ? client.solo : null;
  useEffect(() => hurried?.setSpeed(1), [hurried]);
  useEffect(() => {
    startMurmur();
    return () => {
      stopMurmur();
      hush();
    };
  }, []);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    const el = e.target as HTMLElement;
    if (el.closest("input, select, textarea, [role=tablist]")) return;
    const key = e.key.toLowerCase();
    if (key === "m") toggleSound(soundPrefs().fx || soundPrefs().voice);
    else if (stop.kind === "champions") return;
    else if (key === " " && !el.closest("button, a")) {
      e.preventDefault();
      const c = head.clock();
      head.setPaused(c.live || !c.paused);
    } else if (key === "n") skipAhead(head, timeline);
    else if (key === "l" && client.mode === "room") head.goLive();
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    addEventListener("keydown", handler);
    return () => removeEventListener("keydown", handler);
  }, []);

  const managers = useMemo(() => new Map(state.seats.map((s) => [s.team, s.name])), [state.seats]);
  const view = useMemo<SeasonView>(() => ({ client, book, head, mine: client.team, managers, openMatch: setOpen }), [client, book, head, managers]);
  const ended = stop.kind === "champions";
  const match = result.matches[stop.match];
  const schedule = stop.kind === "match" ? timeline.schedules.get(stop.match) : undefined;

  return (
    <SeasonProvider value={view}>
      <Hall fixed={!ended}>
        <HallBar title={ended ? "The season" : stop.kind === "match" ? `${STAGE_NAME[match.stage]}: ${TEAMS[match.home].city} v ${TEAMS[match.away].city}` : stop.kind === "bracket" ? "Play-offs" : "The league"} note={ended ? null : <Progress />}>
          {!ended && <Transport />}
          {!ended && <Button variant="quiet" className="max-sm:hidden" onClick={() => setPanel("table")}>Table</Button>}
          <IconButton icon="calendar" label="All results so far" onClick={() => setPanel("matches")} />
          {ended && client.mode === "solo" && <Button variant="quiet" className="max-sm:hidden" onClick={() => head.seek(0)}>Watch from the start</Button>}
          {ended && client.mode === "room" && <EndedClock />}
        </HallBar>
        {ended ? (
          <Champions onBrowse={() => setPanel("matches")} onWatch={() => setReplay(result.matches.length - 1)} />
        ) : (
          <main className="flex min-h-0 flex-1 flex-col px-3 pb-20 pt-1 sm:px-4 lg:pb-4">
            {(stop.kind === "opening" || stop.kind === "league") && <LeagueView />}
            {stop.kind === "bracket" && <Draw next={stop.match} />}
            {schedule && <Broadcast key={stop.match} match={match} schedule={schedule} head={head} offset={stop.start} />}
          </main>
        )}
      </Hall>
      <Announcer />
      <ScorecardDialog match={open === null || replay !== null ? null : result.matches[open]} onClose={() => replay === null && setOpen(null)} onReplay={() => setReplay(open)} />
      <Dialog side open={panel !== null && open === null && replay === null} onClose={() => open === null && setPanel(null)} title={panel === "table" ? "Points table" : "Results so far"}>
        <Panel kind={panel} />
      </Dialog>
      {replay !== null && <ReplayDialog match={result.matches[replay]} onClose={() => { setReplay(null); setOpen(null); }} />}
    </SeasonProvider>
  );
}

function Panel({ kind }: { kind: "matches" | "table" | null }) {
  const { book, head, mine, managers, openMatch } = useSeason();
  const decided = usePlayhead(head, (p) => decidedAt(book.timeline, p));
  const played = Math.min(decided, book.result.leagueMatches);
  if (kind === "table") return <PointsTable rows={book.tables[played]} places={book.places < book.teams.length ? book.places : null} mine={mine} managers={managers} marks={settled(book, played)} />;
  return <MatchList decided={decided} onOpen={openMatch} />;
}

function EndedClock() {
  const { head, book } = useSeason();
  const live = usePlayhead(head, () => head.clock().live);
  return live ? null : <Button variant="quiet" onClick={() => head.goLive()}>{book.timeline.championsAt > 0 && "Back to live"}</Button>;
}

/** Where we are in the season: a line under the title that fills. */
function Progress() {
  const { head, book } = useSeason();
  const { timeline, result } = book;
  const n = result.leagueMatches;
  const share = usePlayhead(head, (p) => Math.round((200 * p) / timeline.championsAt) / 200);
  const match = usePlayhead(head, (p) => (p < timeline.playoffsAt ? Math.max(0, indexAt(timeline.league, p)) + 1 : 0));
  return (
    <div className="flex max-w-md items-center gap-3">
      <div className="relative h-1 flex-1 bg-raised" role="progressbar" aria-label="Season progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
        <div className="h-full origin-left bg-violet-hot" style={{ transform: `scaleX(${share})` }} />
        <span aria-hidden className="absolute -top-0.5 h-2 w-0.5 bg-lilac" style={{ left: `${(100 * timeline.playoffsAt) / timeline.championsAt}%` }} />
      </div>
      {match > 0 && <span className="font-narrow shrink-0 text-sm text-haze">Match {Math.min(n, match)} of {n}</span>}
    </div>
  );
}

function Draw({ next }: { next: number }) {
  const { book, mine, openMatch } = useSeason();
  const { result } = book;
  const first = next === result.leagueMatches;
  const m = result.matches[next];
  useEffect(() => sfx.card(), []);
  return (
    <Frame className="flex min-h-0 flex-1 flex-col justify-center gap-8 p-4 sm:p-8">
      <div className="text-center">
        <h2 className="font-stencil text-5xl font-normal uppercase leading-none sm:text-7xl">{first ? "Play-offs" : STAGE_NAME[m.stage]}</h2>
        <p className="mt-3 text-lg">{first ? `${result.leagueMatches} league matches are done.` : `${resultLine(result.matches[next - 1])}.`} Next: {TEAMS[m.home].name} against {TEAMS[m.away].name}.</p>
      </div>
      <Bracket book={book} decided={next} next={next} mine={mine} onOpen={openMatch} />
    </Frame>
  );
}

/** Results for screen readers: my league matches, every play-off, the champions. Never single balls. */
function Announcer() {
  const { head, book, mine } = useSeason();
  const { result, timeline } = book;
  const say = usePlayhead(head, (p) => {
    const decided = decidedAt(timeline, p);
    if (p >= timeline.championsAt) return `${TEAMS[result.champion].name} are the champions.`;
    for (let i = decided - 1; i >= 0; i--) {
      const m = result.matches[i];
      if (m.stage !== "league") return `${STAGE_NAME[m.stage]}: ${resultLine(m)}.`;
      if (m.home === mine || m.away === mine) return `Match ${m.n}: ${resultLine(m)}.`;
    }
    return "";
  });
  return <p role="status" className="sr-only">{say}</p>;
}
