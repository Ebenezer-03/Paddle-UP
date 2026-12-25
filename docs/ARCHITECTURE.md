# Paddle Up — architecture

An IPL-style player auction you play against AI franchises or with friends in a private room,
followed by a ball-by-ball simulated season that decides who bought best.

`lib/types.ts` is the contract. If you need to change it, change it for everybody and say so.

## Flow

```
/            landing
/play        choose solo or room, franchise, format
/auction     solo game (lobby is skipped: /play starts it)
/room/CODE   the same game, server-authoritative, shared by link
/players     every player in IPL history     /players/<slug>
/seasons     every season since 2008         /seasons/<year>
/how-to-play, /credits

lobby ─start─▶ auction ─done─▶ lineups ─begin-season─▶ season ─rematch─▶ lobby
```

Both `/auction` and `/room/CODE` render `<GameScreen client={…}/>`, which picks a screen from
`state.stage`. Screens only know `GameClient` (lib/types), never where the state comes from.

## Modules and who owns them

| Path | What | Depends on |
|---|---|---|
| `scripts/data/*`, `data/*.json`, `public/players/*` | dataset build | nothing |
| `lib/types.ts`, `lib/teams.ts`, `lib/players.ts`, `lib/format.ts`, `lib/rng.ts` | contract + accessors | `data/` |
| `lib/auction/*` | rules, engine, AI managers. Pure. | contract |
| `lib/sim/*` | lineups, matches, season. Pure. | contract, `data/profiles.json`, `data/league.json`, `data/situations.json` |
| `lib/server/*`, `app/api/*` | rooms: storage, live hub, HTTP | `lib/auction` |
| `lib/net/*` | `useSoloGame`, `useRoomGame` (both return `GameClient`) | `lib/auction`, api |
| `components/ui/*`, `app/globals.css`, `app/layout.tsx` | design system | contract |
| `components/three/*`, `public/art/*` | 3D scenes and pre-rendered art | contract, teams |
| `components/site/*`, `app/(site)/*` | landing, archive, help | ui, three, data |
| `components/auction/*`, `app/play`, `app/auction`, `app/room` | setup, lobby, auction room | ui, three, net, `lib/auction/rules` |
| `components/season/*` | XI editor, season hub, broadcast, champions | ui, three, `lib/sim` |
| `tests/*` | `npm test` (node:test through tsx) | all |

### lib/auction

```ts
// config.ts
export const FORMATS: Record<FormatId, { name: string; blurb: string; config: Omit<GameConfig, "era"|"aiFill"|"tables"|"aiLevel"|"blind"|"format"> }>;
export function defaultConfig(mode: "solo" | "room"): GameConfig;
/** Clamp every field into its legal range; switching `format` applies that preset first. */
export function applyConfig(current: GameConfig, patch: Partial<GameConfig>): GameConfig;

// rules.ts — safe to call from the UI on a redacted state
export function increment(current: number): number;               // 5 / 10 / 20 / 25 lakh
export function nextBid(lot: Lot): number;                        // base when there is no bid yet
export function onLadder(from: number, amount: number): boolean;
export function leader(lot: Lot | null): Bid | null;
export function reserveFor(book: TeamBook, config: GameConfig): number; // money that must stay for the unfilled minimum squad AFTER this signing
export function maxBid(state: GameState, team: TeamId): number;   // 0 when the table cannot sign this player at all
export function checkBid(state: GameState, team: TeamId, amount: number): ActionResult;
export function overseasCount(book: TeamBook): number;
export function roleCount(book: TeamBook): { BAT: number; WK: number; AR: number; BOWL: number; pace: number; spin: number; overseas: number };
export function hammerCall(state: GameState, now: number): "open" | "once" | "twice" | null;

// engine.ts — pure: (state, input, now) → state. Never mutates. Returns the SAME reference when nothing changed.
export function createGame(o: { code: string | null; seed: number; now: number; host: { id: string; name: string }; config: GameConfig }): GameState;
export function join(state: GameState, who: { id: string; name: string }): { state: GameState; error?: string };
export function leave(state: GameState, memberId: string, now: number): GameState;       // lobby: removed; later: seat goes to autopilot. Moves the host on.
export function setOnline(state: GameState, memberId: string, online: boolean): GameState;
export function act(state: GameState, memberId: string, action: GameAction, now: number): { state: GameState; result: ActionResult };
export function advance(state: GameState, now: number): GameState; // runs every scheduled event up to `now`, in order
export function nextEventAt(state: GameState): number | null;      // when advance() will next change something
export function shiftClock(state: GameState, by: number): GameState; // after nobody was watching
export function redact(state: GameState): GameState;              // everybody sees the same thing
export function fastForward(state: GameState, now: number, until: "lot" | "set" | "end", team: TeamId | null): { state: GameState; now: number };

// value.ts
export function valuations(state: GameState): Record<string, number>; // market value in lakh per player still to come; feeds AI and the UI's "expected" hint
```

### lib/sim

```ts
export function autoLineup(squad: string[], era: Era): Lineup;                 // always legal if the squad allows it
export function checkLineup(lineup: Lineup, squad: string[]): string[];        // problems in plain English, [] = legal
export function strength(squad: string[], era: Era): { bat: number; bowl: number; overall: number }; // 0-99, of the best XI
export function simulateSeason(o: { seed: number; era: Era; teams: { id: TeamId; squad: Signing[]; lineup?: Lineup }[] }): SeasonResult;
export function tableAfter(result: SeasonResult, matches: number, teams: TeamId[]): TableRow[]; // league table after n matches
export function commentary(match: SimMatch, innings: 0 | 1, index: number): string;             // deterministic
export function winChance(match: SimMatch, innings: 0 | 1, index: number): number;              // for the side batting second, 0-1
```

### Rooms

- **One owner per room.** All paddles of a room are handled by one `LiveRoom`, one after the other, in the order they
  arrive. The first bid at a price is taken; the next one finds the price gone (`bid-too-low`). Nothing is locked or merged.
- On Cloudflare the owner is a Durable Object (`cloudflare/worker.ts`), one per room code, with its state in its own
  storage (`cloudflare/vault.ts`). Under plain Node it is the process (`lib/server/process.ts`), in memory.
- With `DATABASE_URL` several servers can share a room: one row in Postgres (`auction_rooms`), optimistic locking on `rev`.
  It is correct, but every bid waits for the database and other servers hear of it up to 350 ms later, so in a bidding
  war most presses are for a price that has already gone. Prefer one owner.
- `lib/server/api.ts` answers all of `/api/rooms` in both places and only uses web standards.
- A press carries the price that was on the button when the finger went down (`components/auction/useRaise.ts`). Losing a
  race is not an error on screen: the line under the button says who was first and the button offers the next price.
- `POST /api/rooms`, `GET /api/rooms/CODE` (public preview), `POST …/join`, `POST …/act`, `POST …/leave`, `GET …/stream` (server-sent events).
- Identity is a random secret in an httpOnly cookie per room; only its hash is stored. The client never says who it is.
- The server advances the clock. Clients only send actions and draw what comes back.

## Working rules

- Next.js 16.3: read `node_modules/next/dist/docs/` before using an API. `params` is a Promise. Route/Page prop helpers are global (`PageProps<"/players/[slug]">`).
- React 19 with the hooks lint rules on: no setState in effects just to derive data, no refs read during render.
- No new runtime dependency without a very good reason.
- TypeScript strict, no `any`, no eslint-disable. `npx tsc --noEmit` and `npx eslint <your files>` clean before you finish.
- British cricket English in UI copy, sentence case, plain verbs. No exclamation marks except the hammer call.
