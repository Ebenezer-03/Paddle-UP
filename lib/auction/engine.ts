/**
 * The game, as pure functions: (state, input, now) → state. Inputs are never changed, and the same
 * reference comes back when nothing happened. The browser runs this for solo play, the server for rooms.
 */
import { money } from "../format";
import { player } from "../players";
import { hash, makeRng, shuffle } from "../rng";
import { TEAM_IDS } from "../teams";
import type { ActionResult, GameAction, GameConfig, GameState, Lineup, Member, Seat, Stage, TeamId } from "../types";
import { MANAGERS } from "./ai";
import { applyConfig, defaultConfig } from "./config";
import {
  answerMatch,
  answerOffer,
  floorDueAt,
  moveClock,
  namePrice,
  openFloor,
  putDown,
  raise,
  reseat,
  resumeFloor,
  tick,
} from "./floor";
import { floorOf, withFloor } from "./hidden";
import { readAction, readName } from "./read";
import { checkBid, isBot, leader, maxBid, onLadder, refuse, seatOf, type Refusal } from "./rules";

export { EMOTES } from "./rules";

const MOST_MEMBERS = 30;
const TALK_KEPT = 50;
/** At most this many messages from one person in this many milliseconds. */
const TALK_RATE = { messages: 5, within: 4000 };

const OK: ActionResult = { ok: true };

const bump = (state: GameState): GameState => ({ ...state, rev: state.rev + 1 });

// ───────────────────────────────────────────────────────────────── coming in

export function createGame(o: {
  code: string | null;
  seed: number;
  now: number;
  host: { id: string; name: string };
  config: GameConfig;
}): GameState {
  return {
    v: 1,
    code: o.code,
    rev: 1,
    stage: "lobby",
    config: applyConfig(defaultConfig(o.code === null ? "solo" : "room"), o.config),
    hostId: o.host.id,
    members: [{ id: o.host.id, name: readName(o.host.name) ?? "Manager", team: null, ready: false, online: true }],
    seats: [],
    auction: null,
    lineups: {},
    lineupsEndAt: null,
    season: null,
    talk: [],
    seed: o.seed >>> 0,
  };
}

/** "Ravi", or "Ravi 2" when there is a Ravi already: the talk at the table goes by name. */
function freeName(state: GameState, name: string, memberId: string): string {
  const taken = new Set(state.members.filter((m) => m.id !== memberId).map((m) => m.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) {
    const tail = ` ${n}`;
    const candidate = [...name].slice(0, 20 - tail.length).join("").trimEnd() + tail;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Somebody who walked out of a running game: offline, with the AI holding the paddle. Losing the connection is not leaving. */
function hasLeft(state: GameState, member: Member | undefined): boolean {
  return !member || (!member.online && !!seatOf(state, member.team)?.autopilot);
}

/** The host's chair goes to somebody who is actually in the room. */
function passHost(state: GameState): GameState {
  if (!hasLeft(state, state.members.find((m) => m.id === state.hostId))) return state;
  const heir = state.members.find((m) => m.online && m.team) ?? state.members.find((m) => m.online);
  return heir ? { ...state, hostId: heir.id } : state;
}

export function join(state: GameState, who: { id: string; name: string }): { state: GameState; error?: string } {
  if (typeof who.id !== "string" || !who.id || who.id.length > 100) return { state, error: "That did not reach the room properly. Try again." };
  if (state.members.some((m) => m.id === who.id)) return { state: setOnline(state, who.id, true) };
  const name = readName(who.name);
  if (!name) return { state, error: "Enter a name of 1 to 20 characters." };
  if (state.members.length >= MOST_MEMBERS) return { state, error: "This room is full." };
  const member: Member = { id: who.id, name: freeName(state, name, who.id), team: null, ready: false, online: true };
  return { state: bump(passHost({ ...state, members: [...state.members, member] })) };
}

export function setOnline(state: GameState, memberId: string, online: boolean): GameState {
  const me = state.members.find((m) => m.id === memberId);
  if (!me || me.online === online) return state;
  const members = state.members.map((m) => (m === me ? { ...me, online } : m));
  return bump(online ? passHost({ ...state, members }) : { ...state, members });
}

/** In the lobby you are simply gone. Later your table stays in play on autopilot, and is yours again when you return. */
export function leave(state: GameState, memberId: string, now: number): GameState {
  const current = advance(state, now);
  const me = current.members.find((m) => m.id === memberId);
  const seat = me && seatOf(current, me.team);
  if (!me || (seat && hasLeft(current, me))) return current;
  if (!seat) return bump(passHost({ ...current, members: current.members.filter((m) => m !== me) }));

  const t = clock(current, now);
  let next: GameState = {
    ...current,
    members: current.members.map((m) => (m === me ? { ...me, online: false } : m)),
    seats: current.seats.map((s) => (s === seat ? { ...seat, autopilot: true } : s)),
  };
  if (next.stage === "auction") next = reseat(next, seat.team, t);
  if (next.stage === "lineups") next = seasonIfReady(next, t);
  return bump(passHost(next));
}

// ─────────────────────────────────────────────────────────────────── the clock

/** Engine time for something that happens now. The floor never runs backwards, and stands still while paused. */
function clock(state: GameState, now: number): number {
  if (state.stage !== "auction" || !state.auction) return now;
  return state.auction.pausedAt ?? Math.max(now, state.auction.phaseStartedAt);
}

export function nextEventAt(state: GameState): number | null {
  if (state.stage === "auction") return floorDueAt(state);
  return state.stage === "lineups" ? state.lineupsEndAt : null;
}

/** Runs every scheduled event up to `now`, one at a time and each at its own moment, so step size never matters. */
export function advance(state: GameState, now: number): GameState {
  let current = state;
  for (;;) {
    const at = nextEventAt(current);
    if (at === null || !(at <= now)) return current;
    current = bump(current.stage === "auction" ? tick(current, at) : startSeason(current, at));
  }
}

/** Moves every timestamp, for a game that stood still while nobody was watching. */
export function shiftClock(state: GameState, by: number): GameState {
  if (!by || !Number.isFinite(by)) return state;
  let next: GameState = {
    ...state,
    lineupsEndAt: state.lineupsEndAt === null ? null : state.lineupsEndAt + by,
    season: state.season && { ...state.season, startedAt: state.season.startedAt + by },
    talk: state.talk.map((line) => ({ ...line, at: line.at + by })),
  };
  if (next.auction) {
    next = moveClock(next, by);
    const { pausedAt, lot } = floorOf(next);
    next = withFloor(next, {
      pausedAt: pausedAt === null ? null : pausedAt + by,
      lot: lot && { ...lot, bids: lot.bids.map((bid) => ({ ...bid, at: bid.at + by })) },
    });
  }
  return bump(next);
}

/** What the tables are allowed to know. The seed goes too: with it anybody could work out what the AI tables will pay. */
export function redact(state: GameState): GameState {
  const { auction } = state;
  return { ...state, seed: 0, auction: auction && { ...auction, hidden: null } };
}

/**
 * Solo play: settle the lot on the block, everything up to the next set, or the whole auction, without
 * waiting for the clock. The person's table sits out unless it is on autopilot;
 * "end" switches the autopilot on. Returns the engine time it got to.
 */
export function fastForward(
  state: GameState,
  now: number,
  until: "lot" | "set" | "end",
  team: TeamId | null,
): { state: GameState; now: number } {
  let current = advance(state, now);
  let t = now;
  if (current.stage !== "auction" || !current.auction) return { state: current, now };
  if (current.auction.pausedAt !== null) current = bump(resumeFloor(current, now));
  t = clock(current, now);

  const seat = seatOf(current, team);
  if (until === "end" && seat && !isBot(seat)) current = bump(changeSeat(current, seat, { autopilot: true, done: false }, t));

  const from = floorOf(current);
  const settled = (s: GameState): boolean => {
    if (s.stage !== "auction") return true;
    if (until === "end") return false;
    const { phase, cursor, lot } = floorOf(s);
    if (phase === "done") return true;
    if (until === "set") return phase === "set-intro" && cursor.set > from.cursor.set;
    // From a finished lot or a set intro, on to the next player; from a live one, to its result.
    if (from.phase === "set-intro" || from.phase === "sold" || from.phase === "unsold") return phase === "reveal" && lot?.n !== from.lot?.n;
    return phase === "sold" || phase === "unsold";
  };
  while (!settled(current)) {
    current = sitOut(current, team, t);
    const at = nextEventAt(current);
    if (at === null) break;
    t = Math.max(t, at);
    current = bump(tick(current, at));
  }
  return { state: current, now: t };
}

/** Takes a person's paddle down for the lot on the block, unless they hold the top bid. */
function sitOut(state: GameState, team: TeamId | null, t: number): GameState {
  const { phase, lot } = floorOf(state);
  const seat = seatOf(state, team);
  if (!seat || isBot(seat) || !lot || (phase !== "reveal" && phase !== "bidding")) return state;
  if (leader(lot)?.team === seat.team || lot.out.includes(seat.team)) return state;
  return bump(putDown(state, seat.team, t));
}

// ───────────────────────────────────────────────────────────────── the actions

export function act(state: GameState, memberId: string, action: GameAction, now: number): { state: GameState; result: ActionResult } {
  if (!Number.isFinite(now)) return { state, result: refuse("bad-request", "That did not reach the table properly. Try again.") };
  const current = advance(state, now);
  const outcome = perform(current, memberId, action, now);
  if ("ok" in outcome) return { state: current, result: outcome };
  return { state: outcome === current ? current : bump(outcome), result: OK };
}

const HOST_ONLY: ReadonlySet<GameAction["type"]> = new Set(["kick", "configure", "start", "pause", "resume", "begin-season", "rematch"] as const);

const NEEDS_STAGE: Partial<Record<GameAction["type"], Stage>> = {

  stand: "lobby",
  ready: "lobby",
  configure: "lobby",
  start: "lobby",
  bid: "auction",
  pass: "auction",
  "rtm-offer": "auction",
  "rtm-raise": "auction",
  "rtm-match": "auction",
  autopilot: "auction",
  done: "auction",
  pause: "auction",
  resume: "auction",
  lineup: "lineups",
  "begin-season": "lineups",
  rematch: "season",
};

/** A second click on one of these arrives after the first has done the job. That is not an error. */
const LEADS_TO: Partial<Record<GameAction["type"], Stage>> = { start: "auction", "begin-season": "season", rematch: "lobby" };

const TOO_LATE: Record<Stage, string> = {
  lobby: "The auction has already started.",
  auction: "There is no auction running.",
  lineups: "This is not the time to name a side.",
  season: "The season is not over yet.",
};

function perform(state: GameState, memberId: string, raw: unknown, now: number): GameState | Refusal {
  const t = clock(state, now);
  const me = state.members.find((m) => m.id === memberId);
  if (!me) return refuse("not-allowed", "You are not in this game.");
  const action = readAction(raw);
  if ("ok" in action) return action;
  if (HOST_ONLY.has(action.type) && state.hostId !== me.id) return refuse("not-host", "Only the host can do that.");
  const stage = NEEDS_STAGE[action.type];
  if (stage && state.stage !== stage) return LEADS_TO[action.type] === state.stage ? state : refuse("wrong-stage", TOO_LATE[stage]);

  switch (action.type) {
    case "kick": {
      if (state.stage !== "auction" && state.stage !== "lobby") return refuse("wrong-stage", "The auction has finished.");
      if (action.member === me.id) return refuse("not-allowed", "Use Leave to leave your own room.");
      const target = state.members.find((m) => m.id === action.member);
      if (!target) return state;
      const next: GameState = {
        ...state,
        members: state.members.filter((m) => m !== target),
        seats: state.seats.map((s) => s.team === target.team ? { ...s, kind: "ai", name: "AI manager", autopilot: false, done: false } : s),
      };
      return target.team && state.stage === "auction" ? reseat(next, target.team, t) : next;
    }
    case "sit": {
      if (state.stage === "lobby") return sit(state, me, action.team);
      if (state.stage !== "auction") return refuse("wrong-stage", "The auction has finished.");
      if (me.team === action.team) return state;
      const seat = seatOf(state, action.team);
      if (me.team || seat?.kind !== "ai") return refuse("seat-taken", "This table is unavailable.");
      const next = withMember(state, { ...me, team: action.team });
      next.seats = state.seats.map((s) => s === seat ? { ...s, kind: "human", name: me.name, autopilot: false, done: false } : s);
      return reseat(next, action.team, t);
    }
    case "stand":
      return me.team ? withMember(state, { ...me, team: null, ready: false }) : state;
    case "ready":
      if (!me.team) return refuse("not-seated", "Pick a franchise first.");
      return me.ready === action.ready ? state : withMember(state, { ...me, ready: action.ready });
    case "rename":
      return rename(state, me, action.name);
    case "configure": {
      const config = applyConfig(state.config, action.patch);
      return JSON.stringify(config) === JSON.stringify(state.config) ? state : { ...state, config };
    }
    case "start":
      return start(state, t);
    case "pause":
      return floorOf(state).pausedAt === null ? withFloor(state, { pausedAt: t }) : state;
    case "resume":
      return resumeFloor(state, Math.max(now, t));
    case "lineup":
      return handIn(state, me, action.lineup, t);
    case "begin-season":
      return startSeason(state, t);
    case "talk":
      return speak(state, me, action.kind, action.text, now);
    case "rematch":
      return rematch(state);
    default:
      return atTheTable(state, me, action, t);
  }
}

const withMember = (state: GameState, member: Member): GameState => ({
  ...state,
  members: state.members.map((m) => (m.id === member.id ? member : m)),
});

// ─────────────────────────────────────────────────────────────────── the lobby

function sit(state: GameState, me: Member, team: TeamId): GameState | Refusal {
  if (me.team === team) return state;
  const holder = state.members.find((m) => m.team === team);
  if (holder) return refuse("seat-taken", `${holder.name} already has that table.`);
  return withMember(state, { ...me, team, ready: false });
}

function rename(state: GameState, me: Member, wanted: string): GameState {
  const name = freeName(state, wanted, me.id);
  if (name === me.name) return state;
  const next = withMember(state, { ...me, name });
  return { ...next, seats: next.seats.map((s) => (s.team === me.team ? { ...s, name } : s)) };
}

function start(state: GameState, t: number): GameState | Refusal {
  const { config, members, seed } = state;
  const people = members.filter((m) => m.team);
  if (!config.aiFill && people.length < 2) {
    return refuse("not-enough-players", "You need at least two managers at the tables. Invite a friend or switch AI managers on.");
  }
  const free = shuffle(TEAM_IDS.filter((id) => !people.some((m) => m.team === id)), makeRng(hash(seed, "tables")));
  const ai = config.aiFill ? free.slice(0, Math.max(0, config.tables - people.length)) : [];
  if (people.length + ai.length < 2) return refuse("not-enough-players", "An auction needs at least two tables.");

  const seats = TEAM_IDS.flatMap((team): Seat[] => {
    const person = people.find((m) => m.team === team);
    if (person) return [{ team, kind: "human", name: person.name, autopilot: false, done: false }];
    return ai.includes(team) ? [{ team, kind: "ai", name: MANAGERS[team], autopilot: false, done: false }] : [];
  });
  return openFloor(state, seats, t);
}

function rematch(state: GameState): GameState {
  return {
    ...state,
    stage: "lobby",
    members: state.members.filter((m) => !hasLeft(state, m)).map((m) => ({ ...m, ready: false })),
    seats: [],
    auction: null,
    lineups: {},
    lineupsEndAt: null,
    season: null,
    seed: hash(state.seed, "rematch"),
  };
}

// ──────────────────────────────────────────────────────────────── at the table

type TableAction = Extract<
  GameAction,
  { type: "bid" | "pass" | "rtm-offer" | "rtm-raise" | "rtm-match" | "autopilot" | "done" }
>;

const changeSeat = (state: GameState, seat: Seat, change: Partial<Seat>, t: number): GameState =>
  reseat({ ...state, seats: state.seats.map((s) => (s === seat ? { ...seat, ...change } : s)) }, seat.team, t);

function atTheTable(state: GameState, me: Member, action: TableAction, t: number): GameState | Refusal {
  const seat = seatOf(state, me.team);
  if (!seat) return refuse("not-seated", "You do not have a table in this auction.");
  if (action.type === "autopilot") {
    // Asking the AI to bid only makes sense for a table that is still buying.
    return seat.autopilot === action.on ? state : changeSeat(state, seat, { autopilot: action.on, done: action.on ? false : seat.done }, t);
  }
  if (action.type === "done") return seat.done === action.on ? state : changeSeat(state, seat, { done: action.on }, t);

  const { lot, phase, pausedAt, rtm } = floorOf(state);
  if (!lot || lot.n !== action.lot) return refuse("stale-lot", "That lot has gone.");
  if (action.type === "bid") {
    const check = checkBid(state, seat.team, action.amount);
    return check.ok ? raise(state, seat.team, action.amount, t) : check;
  }
  if (pausedAt !== null) return refuse("wrong-stage", "The auction is paused.");
  if (seat.autopilot) return refuse("not-allowed", "Autopilot is playing for you. Switch it off first.");

  if (action.type === "pass") {
    if (phase !== "reveal" && phase !== "bidding") return refuse("stale-lot", "The hammer has already fallen.");
    if (leader(lot)?.team === seat.team) return refuse("already-leading", "You hold the top bid, so you are still in.");
    return putDown(state, seat.team, t);
  }

  if (!rtm || phase !== action.type) return refuse("stale-lot", "That question is already settled.");
  if (seat.team !== (action.type === "rtm-raise" ? rtm.bidder : rtm.team)) return refuse("not-allowed", "The auctioneer is asking another table.");
  if (action.type === "rtm-offer") return answerOffer(state, action.use, t);
  if (action.type === "rtm-match") return answerMatch(state, action.match, t);
  if (action.amount !== null) {
    const least = rtm.amount;
    if (action.amount <= least) return refuse("bid-too-low", `Your final price has to beat ${money(least)}.`);
    if (!onLadder(least, action.amount)) return refuse("bad-increment", `${money(action.amount)} is not a step on the ladder.`);
    const most = maxBid(state, seat.team);
    if (action.amount > most) return refuse("over-purse", `${money(most)} is your limit.`);
  }
  return namePrice(state, action.amount, t);
}

// ──────────────────────────────────────────────────────── the XI and the season

function handIn(state: GameState, me: Member, lineup: Lineup, t: number): GameState | Refusal {
  const seat = seatOf(state, me.team);
  if (!seat) return refuse("not-seated", "You do not have a side to name.");
  const problem = lineupProblem(lineup, floorOf(state).books[seat.team].squad.map((s) => s.player));
  if (problem) return refuse("bad-lineup", problem);
  const next = withMember({ ...state, lineups: { ...state.lineups, [seat.team]: lineup } }, { ...me, ready: true });
  return seasonIfReady(next, t);
}

/** Enough to keep nonsense out of the season. The finer points of a balanced side are lib/sim's business. */
function lineupProblem({ xi, impact, captain, keeper, newBall, death }: Lineup, squad: string[]): string | null {
  const named = impact === null ? xi : [...xi, impact];
  if (new Set(named).size !== named.length) return "Somebody is named twice.";
  if (!named.every((id) => squad.includes(id))) return "You can only name players from your own squad.";
  if (!xi.includes(captain)) return "Your captain has to be in the XI.";
  if (!xi.includes(keeper)) return "Your wicketkeeper has to be in the XI.";
  if (!player(keeper).keeper) return `${player(keeper).name} does not keep wicket.`;
  for (const pair of [newBall, death]) {
    if (!pair) continue;
    if (pair[0] === pair[1]) return "Name two different bowlers for each job.";
    if (!pair.every((id) => named.includes(id) && id !== keeper)) return "The bowlers you name have to be in your twelve, and not behind the stumps.";
  }
  const overseas = xi.filter((id) => player(id).overseas).length;
  if (overseas > 4) return `Only four overseas players can be in the XI. You have ${overseas}.`;
  if (overseas === 4 && impact !== null && player(impact).overseas) return "With four overseas players in the XI, the impact player has to be Indian.";
  return null;
}

/** The season starts as soon as nobody is left to wait for. */
function seasonIfReady(state: GameState, t: number): GameState {
  if (!Object.keys(state.lineups).length) return state;
  const waiting = state.seats.some(
    (seat) => seat.kind === "human" && !state.lineups[seat.team] && !hasLeft(state, state.members.find((m) => m.team === seat.team)),
  );
  return waiting ? state : startSeason(state, t);
}

function startSeason(state: GameState, t: number): GameState {
  return { ...state, stage: "season", lineupsEndAt: null, season: { seed: hash(state.seed, "season"), startedAt: t } };
}

// ──────────────────────────────────────────────────────────────────────── talk

function speak(state: GameState, me: Member, kind: "text" | "emote", text: string, t: number): GameState | Refusal {
  const recent = state.talk.filter((line) => line.from === me.name && t - line.at < TALK_RATE.within);
  if (recent.length >= TALK_RATE.messages) return refuse("rate-limited", "Give the others a chance to speak.");
  const line = { id: (state.talk.at(-1)?.id ?? 0) + 1, at: t, from: me.name, team: me.team, kind, text };
  return { ...state, talk: [...state.talk, line].slice(-TALK_KEPT) };
}
