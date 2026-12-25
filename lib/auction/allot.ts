/** After the last hammer: squads that are short are topped up, so that every table can field a side. */
import { basePrice, player, poolFor } from "../players";
import type { GameConfig, GameState, Player, TeamBook } from "../types";
import { FLOOR_PRICE } from "./config";
import { gaps, isBot, isBowler, LEGAL_SIDE, overseasCount, type Gaps } from "./rules";
import { groupOf, quality, shape, usualSquad, type Split } from "./value";

export const isKeeper = (p: Player): boolean => p.role === "WK";

/** What an AI manager would be embarrassed to go home without. A batter who can keep at a pinch does not count. */
export function sensibleGaps(book: TeamBook, config: GameConfig, extra?: Player): Gaps {
  return gaps(book, { keepers: config.minSquad >= 15 ? 2 : 1, bowlers: 6, indians: LEGAL_SIDE.indians }, extra, isKeeper);
}

function pick(book: TeamBook, config: GameConfig, careful: boolean, free: Player[], split: Split): Player | null {
  const places = config.maxSquad - book.squad.length;
  if (places <= 0) return null;
  const legal = gaps(book);
  const wish = sensibleGaps(book, config);
  const short = book.squad.length < config.minSquad;
  const repair = legal.places > 0 || (careful && wish.places > 0 && book.purse >= FLOOR_PRICE);
  if (!short && !repair) return null;

  const overseasFull = overseasCount(book) >= config.maxOverseas;
  const allowed = free.filter((p) => !(p.overseas && overseasFull) && gaps(book, LEGAL_SIDE, p).places < places);
  const lacks = legal.places ? legal : wish;
  const keeps = legal.places ? (p: Player) => p.keeper : isKeeper;
  const fix = allowed.find((p) => (lacks.keepers && keeps(p)) || (lacks.bowlers && isBowler(p)) || (lacks.indians && !p.overseas));
  if (fix || !short) return fix ?? null;

  const open = { ...split };
  for (const s of book.squad) open[groupOf(player(s.player))]--;
  const score = (p: Player) => quality(p, config.era) + 3 * open[groupOf(p)];
  return allowed.reduce<Player | null>((best, p) => (best && score(best) >= score(p) ? best : p), null);
}

export function topUp(state: GameState): GameState {
  const { auction, config, seats } = state;
  if (!auction) return state;
  const books = { ...auction.books };
  const results = auction.results.slice();
  const signed = new Set(Object.values(books).flatMap((book) => book.squad.map((s) => s.player)));
  const offered = new Set(auction.sets.flatMap((set) => set.players));
  let free = poolFor(config.era)
    .filter((p) => !signed.has(p.id))
    .sort((a, b) => Number(offered.has(b.id)) - Number(offered.has(a.id)) || quality(b, config.era) - quality(a, config.era) || (a.id < b.id ? -1 : 1));
  const split = shape(usualSquad(config), auction.sets);

  // One each per round, so that nobody walks off with all the best names.
  for (let given = true; given; ) {
    given = false;
    for (const seat of seats) {
      const book = books[seat.team];
      const p = pick(book, config, isBot(seat), free, split);
      if (!p) continue;
      // The reserve rule keeps this money back. Only a repair beyond the minimum squad can find an emptier purse.
      const price = Math.min(FLOOR_PRICE, book.purse);
      const n = (results.at(-1)?.n ?? 0) + 1;
      books[seat.team] = { ...book, purse: book.purse - price, squad: [...book.squad, { player: p.id, price, lot: n, via: "allotted" }] };
      results.push({
        n,
        player: p.id,
        set: auction.sets.length - 1,
        base: basePrice(p, config.era),
        team: seat.team,
        price,
        via: "allotted",
        bids: 0,
        under: null,
      });
      free = free.filter((other) => other !== p);
      given = true;
    }
  }
  return { ...state, auction: { ...auction, books, results } };
}
