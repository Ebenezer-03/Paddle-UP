/**
 * The contract every module in this project is written against.
 *
 * Conventions
 *  - Money is ALWAYS an integer number of lakh (1 crore = 100 lakh). Format with lib/format.
 *  - Time inside a game is "engine time": milliseconds on whatever clock drives the game
 *    (server epoch for rooms, a virtual clock for solo play). Never call Date.now() in an engine.
 *  - Players are referenced by id everywhere in game state. Look them up through lib/players.
 *  - Game state is plain JSON: no classes, Dates, Maps, undefined-only keys or functions.
 */

// ───────────────────────────────────────────────────────────── reference data

export type TeamId = "CSK" | "DC" | "GT" | "KKR" | "LSG" | "MI" | "PBKS" | "RCB" | "RR" | "SRH";

/** Franchises that no longer exist but appear in the archive. */
export type DefunctTeamId = "DCH" | "PWI" | "KTK" | "RPS" | "GL";

export type Role = "BAT" | "WK" | "AR" | "BOWL";

/** "now" = current form (players active in the last three seasons). "peak" = all-time pool, career-best level. */
export type Era = "now" | "peak";

/** 0-99. `bat` and `bowl` are discipline ratings, `ovr` is what the auction card shows. `bowl` is 0 for a non-bowler. */
export interface Ratings {
  ovr: number;
  bat: number;
  bowl: number;
}

/** Career or season totals in the IPL. Every figure is computed from ball-by-ball data. */
export interface StatLine {
  m: number;
  /** batting */
  inn: number;
  no: number;
  runs: number;
  bf: number;
  hs: number;
  hsNo: boolean;
  avg: number | null;
  sr: number | null;
  f50: number;
  h100: number;
  fours: number;
  sixes: number;
  /** bowling */
  bInn: number;
  balls: number;
  conc: number;
  wkts: number;
  econ: number | null;
  bAvg: number | null;
  bSr: number | null;
  best: string | null; // "5/10"
  w4: number; // hauls of four or more
  /** fielding */
  ct: number;
  st: number;
}

export interface PricePoint {
  season: number;
  team: TeamId | DefunctTeamId;
  /** lakh */
  price: number;
  how: "auction" | "retained" | "rtm" | "trade" | "replacement";
}

export interface Player {
  /** Cricsheet registry id, stable across the whole archive. */
  id: string;
  /** URL segment, unique: "virat-kohli". */
  slug: string;
  /** Display name: "Virat Kohli". */
  name: string;
  /** Scorecard name: "V Kohli". */
  short: string;
  country: string;
  /** Three-letter cricket code: IND, AUS, ENG, WI, SA, NZ, SL, PAK, BAN, AFG... */
  cc: string;
  overseas: boolean;
  /** Has played senior international cricket. */
  capped: boolean;
  dob: string | null;
  role: Role;
  /** Can keep wicket (true for every WK, and for some batters). */
  keeper: boolean;
  bat: "R" | "L";
  /** "Right-arm fast-medium", or null when he does not bowl. */
  bowl: string | null;
  bowlKind: "pace" | "spin" | null;
  /** Usual batting position, 1-11. */
  pos: number;
  first: number;
  last: number;
  /** Franchises in order of first appearance, current franchises use their current code. */
  teams: (TeamId | DefunctTeamId)[];
  /** Current franchise he most recently belonged to. Holds the right-to-match. */
  lastTeam: TeamId | null;
  /** null when he has not appeared in the last three seasons. */
  now: Ratings | null;
  peak: Ratings;
  /** Base price in lakh: 30, 40, 50, 75, 100, 125, 150 or 200. `now` is null exactly when ratings.now is. */
  base: { now: number | null; peak: number };
  career: StatLine;
  /** True when /players/<id>.webp exists. */
  photo: boolean;
  /** Real auction / retention fees where known, oldest first. */
  prices: PricePoint[];
}

/** data/careers.json - loaded lazily for player pages and the lot's stats tab. */
export interface CareerSeason extends StatLine {
  season: number;
  team: TeamId | DefunctTeamId;
}

/**
 * How a player departs from the league-average ball, already regressed to the mean for small
 * samples and corrected for era and phase. Every number is a multiplier on data/league.json
 * baselines; 1 = average.
 */
export interface BatProfile {
  dot: number;
  one: number;
  two: number;
  four: number;
  six: number;
  out: number;
  /** Scoring index by phase [powerplay, middle, death]. */
  phase: [number, number, number];
  /** Scoring index against pace and spin. */
  pace: number;
  spin: number;
  /** Balls this is based on, for confidence. */
  n: number;
}

export interface BowlProfile {
  dot: number;
  one: number;
  two: number;
  four: number;
  six: number;
  wkt: number;
  extras: number;
  /** Runs-conceded index by phase; below 1 is good. */
  phase: [number, number, number];
  /** Share of his balls bowled in each phase, sums to 1. */
  share: [number, number, number];
  /** Runs-conceded index against right- and left-handers. */
  rhb: number;
  lhb: number;
  n: number;
}

/** data/profiles.json: Record<playerId, SimProfile> */
export interface SimProfile {
  now: { bat: BatProfile; bowl: BowlProfile | null } | null;
  peak: { bat: BatProfile; bowl: BowlProfile | null };
}

/** Probability of each result of a ball. Sums to 1. `bye` covers byes and leg-byes. */
export interface OutcomeMix {
  dot: number;
  one: number;
  two: number;
  three: number;
  four: number;
  six: number;
  out: number;
  wide: number;
  noball: number;
  bye: number;
}

export interface Venue {
  id: string;
  name: string;
  city: string;
  /** Home side, when it is a current franchise's ground. */
  home: TeamId | null;
  /** Indexes against the league average since 2023, regressed. */
  runs: number;
  pace: number; // wickets to pace
  spin: number; // wickets to spin
  six: number;
  /** Mean first-innings total. */
  par: number;
  matches: number;
}

/** data/league.json */
export interface LeagueModel {
  /** [powerplay, middle, death] */
  phases: [OutcomeMix, OutcomeMix, OutcomeMix];
  /** Share of dismissals by kind. */
  dismissals: Record<"caught" | "bowled" | "lbw" | "run out" | "stumped" | "caught and bowled" | "hit wicket", number>;
  venues: Venue[];
  /** Mean first-innings total and wickets for the seasons the model is built on. */
  par: number;
  meanWickets: number;
  builtFrom: { seasons: number[]; balls: number };
}

// ─────────────────────────────────────────────────────────────── the archive

export interface ArchiveRow {
  team: TeamId | DefunctTeamId;
  /** The name the side played under that season. */
  name: string;
  p: number;
  w: number;
  l: number;
  t: number;
  nr: number;
  runsFor: number;
  runsAgainst: number;
}

export interface ArchiveMatch {
  id: string;
  date: string;
  stage: string; // "League", "Final", "Qualifier 1"...
  venue: string;
  city: string;
  teams: [TeamId | DefunctTeamId, TeamId | DefunctTeamId];
  /** "185/6 (20)" in batting order; null when that side never batted. */
  scores: [{ team: TeamId | DefunctTeamId; text: string } | null, { team: TeamId | DefunctTeamId; text: string } | null];
  winner: TeamId | DefunctTeamId | null;
  result: string; // "CSK won by 6 wickets"
  pom: string | null; // player id
}

export interface Leader {
  id: string;
  team: TeamId | DefunctTeamId;
  value: number;
  /** Secondary figure already formatted: "SR 156.2" or "Econ 7.10". */
  note: string;
}

/** data/seasons.json */
export interface ArchiveSeason {
  year: number;
  champion: TeamId | DefunctTeamId;
  runnerUp: TeamId | DefunctTeamId;
  final: ArchiveMatch;
  matches: number;
  table: ArchiveRow[];
  runs: Leader[];
  wickets: Leader[];
  sixes: Leader[];
  totals: { runs: number; wickets: number; fours: number; sixes: number; hundreds: number; highest: { team: TeamId | DefunctTeamId; text: string; vs: TeamId | DefunctTeamId } };
}

/** data/credits.json: Record<playerId, PhotoCredit> */
export interface PhotoCredit {
  title: string;
  author: string;
  license: string;
  licenseUrl: string | null;
  source: string;
}

// ────────────────────────────────────────────────────────────────── the game

export type Stage = "lobby" | "auction" | "lineups" | "season";
export type FormatId = "express" | "classic" | "mega";
export type AiLevel = "rookie" | "pro" | "shark";

export interface GameConfig {
  era: Era;
  format: FormatId;
  /** lakh */
  purse: number;
  minSquad: number;
  maxSquad: number;
  maxOverseas: number;
  /** Right-to-match cards per franchise. */
  rtmCards: number;
  /** Seconds on the hammer after every bid. */
  hammer: number;
  /** Seat AI managers at the tables nobody took, up to `tables`. */
  aiFill: boolean;
  /** Franchises in play, 2-10. Ignored (humans only) when aiFill is off. */
  tables: number;
  aiLevel: AiLevel;
  /** Hide career figures: managers judge every player from memory. */
  blind: boolean;
}

/** A person in the game. In solo play there is exactly one. */
export interface Member {
  id: string;
  name: string;
  team: TeamId | null;
  ready: boolean;
  online: boolean;
}

/** A franchise in play, fixed when the auction starts. */
export interface Seat {
  team: TeamId;
  kind: "human" | "ai";
  /** Manager's display name. */
  name: string;
  /** A human seat being bid for by the AI (left the room, or asked for it). */
  autopilot: boolean;
  /** "We're done buying": this table drops out of every lot by itself until it says otherwise. */
  done: boolean;
}

export interface TableTalk {
  id: number;
  at: number;
  from: string; // member name
  team: TeamId | null;
  kind: "text" | "emote";
  text: string;
}

export interface GameState {
  v: 1;
  /** Room code, or null for solo play. */
  code: string | null;
  /** Increases by at least one with every change. */
  rev: number;
  stage: Stage;
  config: GameConfig;
  hostId: string;
  members: Member[];
  /** Empty in the lobby. */
  seats: Seat[];
  auction: AuctionState | null;
  /** Submitted XIs. A missing team uses autoLineup(). */
  lineups: Partial<Record<TeamId, Lineup>>;
  lineupsEndAt: number | null;
  season: { seed: number; startedAt: number } | null;
  talk: TableTalk[];
  seed: number;
}

export type AuctionPhase =
  | "set-intro" // "Next up: Fast bowlers 1"
  | "reveal" // the player walks out, no bids yet
  | "bidding"
  | "rtm-offer" // the hammer fell; his old franchise may use a card
  | "rtm-raise" // the card is down; the winning bidder may name one final price
  | "rtm-match" // the old franchise matches that price or lets him go
  | "sold"
  | "unsold"
  | "done";

export interface AuctionSet {
  /** "M1", "BA1", "FA2", "UAL1", "ACC" */
  code: string;
  name: string;
  players: string[];
}

export interface Bid {
  team: TeamId;
  amount: number;
  at: number;
  /** jump: AI tables skip steps when no person is left in the bidding. People never can. */
  kind: "open" | "raise" | "jump";
}

export interface Lot {
  /** Running number, from 1. Every bid quotes it so a late click can never land on the next player. */
  n: number;
  player: string;
  set: number;
  base: number;
  bids: Bid[];
  /** Tables that have put the paddle down for this lot. They may come back until the hammer falls. */
  out: TeamId[];
  /** Second time under the hammer. */
  accelerated: boolean;
}

export interface Signing {
  player: string;
  price: number;
  lot: number;
  via: "hammer" | "rtm" | "allotted";
}

/** A franchise's book. */
export interface TeamBook {
  team: TeamId;
  purse: number;
  squad: Signing[];
  rtm: number;
}

export interface LotResult {
  n: number;
  player: string;
  set: number;
  base: number;
  /** null = unsold */
  team: TeamId | null;
  price: number;
  via: Signing["via"] | null;
  bids: number;
  /** The table that finished second. */
  under: TeamId | null;
}

export interface AuctionState {
  phase: AuctionPhase;
  phaseStartedAt: number;
  /** When the current phase ends by itself. In "bidding" this is the hammer. */
  phaseEndsAt: number;
  pausedAt: number | null;
  sets: AuctionSet[];
  /** Position in sets/players of the current lot. */
  cursor: { set: number; index: number };
  lot: Lot | null;
  rtm: { team: TeamId; bidder: TeamId; amount: number } | null;
  books: Record<string, TeamBook>; // keyed by TeamId, one per seat
  results: LotResult[];
  /** Highest number of lots that may still come up, for the progress bar. */
  remaining: number;
  /** Server-side secrets: AI plans and RNG state. Stripped by redact(). */
  hidden: AuctionHidden | null;
}

/** Owned by lib/auction. Nothing outside lib/auction may read it. */
export interface AuctionHidden {
  rng: number;
  [key: string]: unknown;
}

export type GameAction =
  // lobby
  | { type: "sit"; team: TeamId }
  | { type: "kick"; member: string }
  | { type: "stand" }
  | { type: "ready"; ready: boolean }
  | { type: "rename"; name: string }
  | { type: "configure"; patch: Partial<GameConfig> } // host
  | { type: "start" } // host
  // auction
  | { type: "bid"; lot: number; amount: number }
  | { type: "pass"; lot: number }
  | { type: "rtm-offer"; lot: number; use: boolean }
  | { type: "rtm-raise"; lot: number; amount: number | null }
  | { type: "rtm-match"; lot: number; match: boolean }
  | { type: "autopilot"; on: boolean }
  | { type: "done"; on: boolean }
  | { type: "pause" } // host
  | { type: "resume" } // host
  // lineups
  | { type: "lineup"; lineup: Lineup }
  | { type: "begin-season" } // host
  // any time
  | { type: "talk"; kind: "text" | "emote"; text: string }
  | { type: "rematch" }; // host, from the season stage

export type ActionError =
  | "not-allowed"
  | "not-host"
  | "not-seated"
  | "seat-taken"
  | "wrong-stage"
  | "stale-lot"
  | "already-leading"
  | "bid-too-low"
  | "bad-increment"
  | "over-purse"
  | "squad-full"
  | "overseas-full"
  | "not-enough-players"
  | "bad-lineup"
  | "bad-request"
  | "rate-limited"
  | "offline";

export type ActionResult = { ok: true } | { ok: false; error: ActionError; message: string };

// ───────────────────────────────────────────────────────── lineups & the season

export interface Lineup {
  /** Eleven ids in batting order. */
  xi: string[];
  /** Impact player: the twelfth man. */
  impact: string | null;
  captain: string;
  keeper: string;
  /** Batting intent and bowling plan. */
  bat: "anchor" | "balanced" | "attack";
  bowl: "contain" | "balanced" | "strike";
  /** Who bowls the first over and who the second. Filled in from the records when nobody is named. */
  newBall?: [string, string];
  /** Who bowls overs 18 and 20, and who overs 17 and 19. */
  death?: [string, string];
}

export type WicketKind = "caught" | "bowled" | "lbw" | "run out" | "stumped" | "caught and bowled" | "hit wicket";

export interface BallEvent {
  /** 0-19 */
  over: number;
  /** Legal balls bowled in the over including this one if legal: 1-6. */
  ball: number;
  batter: string;
  nonStriker: string;
  bowler: string;
  /** Off the bat. */
  runs: number;
  extras: number;
  extra: "wide" | "noball" | "bye" | "legbye" | null;
  wicket: { kind: WicketKind; out: string; fielder: string | null } | null;
  /** Team score after the ball. */
  score: number;
  wickets: number;
}

export interface BatLine {
  id: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  /** "c Jadeja b Bumrah", null = not out. */
  out: string | null;
}

export interface BowlLine {
  id: string;
  balls: number;
  maidens: number;
  runs: number;
  wickets: number;
  dots: number;
}

export interface Innings {
  team: TeamId;
  runs: number;
  wickets: number;
  /** Legal balls. */
  balls: number;
  extras: number;
  batting: BatLine[];
  /** Ids that never got in. */
  dnb: string[];
  bowling: BowlLine[];
  falls: { wicket: number; score: number; ball: number; id: string }[];
  events: BallEvent[];
  /** Impact substitution made by the batting side for this innings. */
  impact: { in: string; out: string } | null;
  /** The one made by the side in the field, if any. */
  fieldImpact?: { in: string; out: string } | null;
}

export type SeasonStage = "league" | "qualifier1" | "eliminator" | "qualifier2" | "final";

export interface SimMatch {
  /** Position in the season, from 1. */
  n: number;
  stage: SeasonStage;
  home: TeamId;
  away: TeamId;
  venue: string; // Venue id
  toss: { winner: TeamId; chose: "bat" | "bowl" };
  /** Batting order. */
  innings: [Innings, Innings];
  superOver: { first: { team: TeamId; runs: number; wickets: number }; second: { team: TeamId; runs: number; wickets: number } } | null;
  winner: TeamId;
  loser: TeamId;
  /** "by 6 wickets", "by 23 runs", "in the Super Over" */
  margin: string;
  pom: string;
}

export interface TableRow {
  team: TeamId;
  p: number;
  w: number;
  l: number;
  pts: number;
  nrr: number;
  runsFor: number;
  ballsFor: number;
  runsAgainst: number;
  ballsAgainst: number;
  form: ("W" | "L")[]; // oldest first, last five
}

export interface SeasonLeader {
  id: string;
  team: TeamId;
  value: number;
  note: string;
}

export interface SeasonAwards {
  orangeCap: SeasonLeader[]; // top 10, runs
  purpleCap: SeasonLeader[]; // top 10, wickets
  mvp: SeasonLeader[]; // top 10, impact points
  sixes: SeasonLeader[]; // top 5
  bestStrikeRate: SeasonLeader | null;
  bestEconomy: SeasonLeader | null;
  highestScore: { id: string; team: TeamId; runs: number; balls: number; notOut: boolean; match: number } | null;
  bestBowling: { id: string; team: TeamId; wickets: number; runs: number; match: number } | null;
  /** Most impact per crore, and the biggest fee that did not pay off. */
  bargain: { id: string; team: TeamId; price: number; points: number } | null;
  flop: { id: string; team: TeamId; price: number; points: number } | null;
}

export interface SeasonResult {
  /** League matches in order, then the play-offs, final last. */
  matches: SimMatch[];
  leagueMatches: number;
  /** Final league table. */
  table: TableRow[];
  champion: TeamId;
  runnerUp: TeamId;
  awards: SeasonAwards;
}

// ──────────────────────────────────────────────────────────────── game clients

export interface SoloControls {
  speed: 1 | 2 | 4;
  setSpeed(speed: 1 | 2 | 4): void;
  /** Settle the current lot at once. My table drops out unless it is on autopilot. */
  skipLot(): void;
  /** Settle everything up to the next set. */
  skipSet(): void;
  /** Put my table on autopilot and run the auction to the end. */
  finishAuction(): void;
}

/** What every screen is written against. Solo play and rooms both implement it. */
export interface GameClient {
  mode: "solo" | "room";
  status: "loading" | "live" | "reconnecting" | "missing" | "error";
  state: GameState | null;
  me: Member | null;
  /** My franchise once seated, else null (spectator). */
  team: TeamId | null;
  isHost: boolean;
  /** Current engine time. Compare with the *EndsAt fields for countdowns. */
  now(): number;
  send(action: GameAction): Promise<ActionResult>;
  solo: SoloControls | null;
}
