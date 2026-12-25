"use client";

import { Suspense, use, useSyncExternalStore } from "react";
import LineupScreen from "@/components/season/LineupScreen";
import SeasonScreen from "@/components/season/SeasonScreen";
import { loadSeason } from "@/components/season/sim";
import { Toaster } from "@/components/ui/Toaster";
import { act, advance, createGame, fastForward, join, redact } from "@/lib/auction/engine";
import { applyConfig, defaultConfig } from "@/lib/auction/config";
import { TEAM_IDS } from "@/lib/teams";
import type { GameClient, GameState, TeamId } from "@/lib/types";

/**
 * ?view=lineup|league|playoffs|final|champions &team=MI &t=<seconds into that view> &freeze
 * &mode=room &spectate &tables=10 &format=classic &blind &seed=7
 */
async function open(): Promise<{ subscribe: (l: () => void) => () => void; view: () => GameClient }> {
  const q = new URLSearchParams(location.search);
  const view = q.get("view") ?? "lineup";
  const mode = q.get("mode") === "room" ? "room" : "solo";
  const team = (TEAM_IDS.find((t) => t === q.get("team")) ?? "MI") as TeamId;
  const start = Date.now();
  const seed = Number(q.get("seed") ?? 7);
  const config = applyConfig(defaultConfig("solo"), { tables: Number(q.get("tables") ?? 10), format: (q.get("format") as "classic") ?? "classic", blind: q.has("blind") });
  let state: GameState = createGame({ code: mode === "room" ? "KHEL" : null, seed, now: start, host: { id: "you", name: "Asha" }, config });
  const seats: [string, TeamId][] = [["you", team]];
  if (mode === "room") {
    const spare = TEAM_IDS.filter((t) => t !== team);
    for (const [i, name] of ["Dev", "Farah"].entries()) {
      state = join(state, { id: name, name }).state;
      seats.push([name, spare[i * 3]]);
    }
  }
  if (q.has("spectate")) state = join(state, { id: "guest", name: "Guest" }).state;
  for (const [id, t] of seats) {
    state = act(state, id, { type: "sit", team: t }, start).state;
    state = act(state, id, { type: "ready", ready: true }, start).state;
  }
  state = act(state, "you", { type: "start" }, start).state;
  for (const [id] of seats) state = act(state, id, { type: "autopilot", on: true }, start).state;
  const done = fastForward(state, start, "end", team);
  state = done.state;
  let at = done.now;
  if (state.stage === "auction") throw new Error("The auction did not finish");
  if (view === "lineup") state = { ...state, seats: state.seats.map((s) => ({ ...s, autopilot: false })) };
  else {
    state = act(state, "you", { type: "begin-season" }, at).state;
    const book = await loadSeason(state);
    if (!book || !state.season) throw new Error("No season");
    const { timeline } = book;
    const from = { league: 0, playoffs: timeline.playoffsAt, final: timeline.stops.at(-2)?.start ?? 0, champions: timeline.championsAt }[view] ?? 0;
    at = state.season.startedAt + from + Number(q.get("t") ?? 0) * 1000;
  }
  const since = performance.now();
  const frozen = q.has("freeze");
  const now = () => at + (frozen ? 0 : performance.now() - since);
  const id = q.has("spectate") ? "guest" : "you";
  const listeners = new Set<() => void>();
  const draw = (): GameClient => {
    const me = state.members.find((m) => m.id === id) ?? null;
    const shown = me?.team ?? null;
    return {
      mode,
      status: "live",
      state: redact(state, shown),
      me,
      team: shown,
      isHost: state.hostId === id,
      now,
      async send(action) {
        const r = act(advance(state, now()), id, action, now());
        state = r.state;
        client = draw();
        listeners.forEach((l) => l());
        return r.result;
      },
      solo: mode === "solo" ? { speed: 1, setSpeed() {}, skipLot() {}, skipSet() {}, finishAuction() {} } : null,
    };
  };
  let client = draw();
  return {
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    view: () => client,
  };
}

const game = open();

function Screen() {
  const table = use(game);
  const client = useSyncExternalStore(table.subscribe, table.view);
  const stage = client.state?.stage;
  return stage === "lineups" ? <LineupScreen client={client} /> : stage === "season" ? <SeasonScreen client={client} /> : <p>{stage}</p>;
}

export default function Preview() {
  return (
    <>
      <Suspense fallback={<p className="p-6">Playing an auction to the end</p>}>
        <Screen />
      </Suspense>
      <Toaster />
    </>
  );
}
