/**
 * Step 3 - the whole dataset, from the ball-by-ball archive.
 *
 *   node scripts/data/3-build-dataset.mjs
 *
 * In:  .cache/ipl/ipl_json.zip, .cache/ipl/bios.json, .cache/cricsheet_json/T20Is_Men.zip,
 *      scripts/data/overrides.json, scripts/data/moves.json, public/players/*.webp
 * Out: data/players.json, profiles.json, careers.json, league.json, seasons.json, matches.json
 *
 * Takes a few seconds and is safe to run at any time: every file is written to one side and swapped in.
 */
import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";
import { TEAM_IDS } from "../../lib/teams.ts";
import { readArchive } from "./build/archive.mjs";
import { fit, leagueModel, ledgers, pool } from "./build/model.mjs";
import { COUNTRY_CODES, readPerson } from "./build/people.mjs";
import { batGroup, batProfile, bowlGroup, bowlProfile, profilePriors } from "./build/profiles.mjs";
import { bestYears, gloveWork, jobStandard, peakWorth, ratings, talent } from "./build/ratings.mjs";
import { archive } from "./build/seasons.mjs";
import { finish, scorecard, StatBook } from "./build/stats.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const file = (...p) => path.join(ROOT, ...p);
// Missing inputs must stop the build before it can publish incomplete records.
const readJson = (name) => JSON.parse(fs.readFileSync(file(name), "utf8"));

/** How much each season says about a player today. */
const RECENCY = { 2026: 1, 2025: 0.8, 2024: 0.6, 2023: 0.35, 2022: 0.2 };
/** Playing in any of these puts him in the current pool. */
const CURRENT = [2024, 2025, 2026];
/** The simulation is played in the conditions of these seasons (impact player era). */
const LEAGUE_SEASONS = [2023, 2024, 2025, 2026];

function write(name, data) {
  const target = file("data", name);
  const temp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data));
  for (let tries = 0; ; tries++) {
    try {
      fs.renameSync(temp, target);
      break;
    } catch (e) {
      // Windows refuses while somebody is reading the old file. Give them a moment.
      if (tries > 40) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
  console.log(`${name.padEnd(14)} ${(fs.statSync(target).size / 1024).toFixed(0).padStart(6)} KB`);
}

const push = (map, key, x) => (map.has(key) ? map.get(key).push(x) : map.set(key, [x]));

/** Who has played a T20 international, and for whom. Read once, then kept beside the archive. */
function t20Internationals(ids) {
  const cache = file(".cache/ipl/t20i-caps.json");
  if (fs.existsSync(cache)) return JSON.parse(fs.readFileSync(cache, "utf8"));
  const zip = file(".cache/cricsheet_json/T20Is_Men.zip");
  if (!fs.existsSync(zip)) return {};
  const count = {};
  for (const e of new AdmZip(zip).getEntries()) {
    if (!e.entryName.endsWith(".json")) continue;
    const { info } = JSON.parse(e.getData().toString("utf8"));
    for (const [team, list] of Object.entries(info.players)) {
      const country = team === "United States of America" ? "United States" : team;
      if (!COUNTRY_CODES[country]) continue;
      for (const n of list) {
        const id = info.registry.people[n];
        if (ids.has(id)) ((count[id] ??= {})[country] = (count[id][country] ?? 0) + 1);
      }
    }
  }
  const caps = Object.fromEntries(Object.entries(count).map(([id, c]) => [id, Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]]));
  fs.writeFileSync(cache, JSON.stringify(caps));
  return caps;
}

console.time("build");
const matches = readArchive(file(".cache/ipl/ipl_json.zip"));
const bios = readJson(".cache/ipl/bios.json");
/** Researched facts the sources above lack or get wrong. */
const overrides = readJson("scripts/data/overrides.json");
/** Squads and fees read from Wikipedia's transfer lists by 2-moves.mjs: { squads, prices, bases }. */
const moves = readJson("scripts/data/moves.json");
const caps = t20Internationals(new Set(bios.map((b) => b.id)));

// ───────────────────────────────────────────────────────────── the scorebook

const career = new StatBook();
const bySeason = new StatBook();
const played = new Map(); // id → [{ season, team }] in date order
const positions = new Map(); // id → [{ pos, balls }]
for (const m of matches) {
  career.add(m, (id) => id);
  bySeason.add(m, (id, team) => `${id}|${m.season}|${team}`);
  for (const [team, ids] of Object.entries(m.players)) for (const id of ids) push(played, id, { season: m.season, team });
  for (const i of m.innings) {
    if (i.superOver) continue;
    for (const [id, b] of scorecard(i).bat) push(positions, id, { pos: b.pos, balls: b.balls });
  }
}

// ─────────────────────────────────────────────────────────── who they are

/** Usual place in the order. Innings count by the balls he faced in them. */
function position(id, role) {
  const list = positions.get(id) ?? [];
  const weight = list.reduce((s, x) => s + x.balls + 3, 0);
  if (!weight) return { BAT: 5, WK: 6, AR: 7, BOWL: 10 }[role] ?? 9;
  return Math.min(11, Math.max(1, Math.round(list.reduce((s, x) => s + x.pos * (x.balls + 3), 0) / weight)));
}

/** The infobox says what he is in general; the scorebook says what he was hired to do in the IPL. */
function roleOf(id, listed, l) {
  const bowled = l.balls / l.m;
  const faced = l.bf / l.m;
  const pos = position(id, listed?.role);
  if (listed?.role === "WK") return "WK";
  if (l.st > 0 && listed?.role !== "BOWL" && (!listed || l.st / l.m > 0.08)) return "WK";
  if (l.m < 5 && listed) return listed.role === "AR" && listed.lean === "bowl" && faced < 3 ? "BOWL" : listed.role;
  if (listed?.role === "AR") {
    if (bowled < 4 && faced >= 5) return "BAT";
    if (bowled >= 8 && (pos >= 8 || faced < 5)) return "BOWL";
    return "AR";
  }
  if (bowled >= 8 && pos <= 7 && faced >= 6) return "AR";
  if (listed) return listed.role;
  return bowled >= 8 || (bowled >= 4 && faced < 5) ? "BOWL" : "BAT";
}

/** The squad he was last named in, or the side he last played for if that is more recent. Defunct sides do not count. */
function lastTeam(squad, list) {
  const last = list.findLast((x) => TEAM_IDS.includes(x.team));
  return squad && TEAM_IDS.includes(squad.team) && squad.season >= (last?.season ?? 0) ? squad.team : (last?.team ?? null);
}

const people = bios.map((bio) => {
  const person = readPerson(bio, overrides.players[bio.id], caps);
  const l = career.line(bio.id);
  const list = played.get(bio.id);
  const role = overrides.players[bio.id]?.plays ?? roleOf(bio.id, person.listed, l);
  const style = person.style ?? (l.balls || role === "BOWL" || role === "AR" ? { text: "Right-arm medium", kind: "pace" } : null);
  // Two overs every five matches is the least that makes a batter a bowling option.
  const bowls = role === "BOWL" || role === "AR" || (l.balls >= 60 && l.balls / l.m >= 3);
  return {
    ...person,
    short: bio.name,
    l,
    role,
    keeper: role === "WK" || Boolean(person.listed?.keeper) || l.st > 0,
    bat: person.hand ?? "R",
    kind: style?.kind ?? "pace",
    bowl: bowls ? style.text : null,
    pos: position(bio.id, role),
    seasons: new Set(list.map((x) => x.season)),
    teams: [...new Set(list.map((x) => x.team))],
    lastTeam: lastTeam(moves.squads[bio.id], list),
  };
});
const byId = new Map(people.map((p) => [p.id, p]));

const slugs = new Map();
for (const p of people) push(slugs, p.name.normalize("NFD").replace(/[\u0300-\u036f'’.]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), p);
// Two men of the same name are told apart by year of birth.
for (const [slug, list] of slugs) for (const p of list) p.slug = list.length === 1 ? slug : `${slug}-${p.dob?.slice(0, 4) ?? Math.min(...p.seasons)}`;

// ───────────────────────────────────────────────────────────────── how good

const kindOf = (id) => byId.get(id)?.kind ?? "pace";
const books = ledgers(matches, fit(matches), { kindOf, handOf: (id) => byId.get(id)?.bat ?? "R" });
const everything = () => 1;
const recent = (season) => RECENCY[season] ?? 0;
const bowlers = people.filter((p) => p.bowl);
const careers = (kind, list, group) => list.map((p) => ({ group: group(p), t: pool(kind, books[kind].get(p.id), everything) }));
const standard = { bat: jobStandard("bat", careers("bat", people, batGroup)), bowl: jobStandard("bowl", careers("bowl", bowlers, bowlGroup)) };
const priors = { bat: profilePriors("bat", careers("bat", people, batGroup)), bowl: profilePriors("bowl", careers("bowl", bowlers, bowlGroup)) };

function level(p, scale) {
  const profile = {};
  const worth = {};
  for (const kind of ["bat", "bowl"]) {
    if (kind === "bowl" && !p.bowl) {
      profile.bowl = worth.bowl = null;
      continue;
    }
    const own = books[kind].get(p.id);
    const group = kind === "bat" ? batGroup(p) : bowlGroup(p);
    const usual = standard[kind].get(group);
    const t = pool(kind, own, scale === "now" ? recent : bestYears(kind, own, usual));
    profile[kind] = (kind === "bat" ? batProfile : bowlProfile)(t, priors[kind].get(group));
    worth[kind] = talent(kind, t, usual);
    if (scale === "peak") worth[kind] = peakWorth(kind, worth[kind], pool(kind, own, everything));
  }
  return { profile, worth, rating: ratings(scale, { ...worth, role: p.role, gloves: p.role === "WK" ? gloveWork(p.l)[scale] : 0 }) };
}

/** Reserve price in lakh. Uncapped players come cheaper, as in the real auction. */
function basePrice(p, r) {
  const steps = p.capped
    ? [[86, 200], [81, 150], [77, 125], [73, 100], [66, 75], [0, 50]]
    : [[78, 50], [68, 40], [0, 30]];
  return steps.find(([least]) => r.ovr >= least)[1];
}

const photoCredits = readJson("data/credits.json");
const raw = [];
const profiles = {};
const players = people.map((p) => {
  const isCurrent = CURRENT.some((s) => p.seasons.has(s));
  const now = isCurrent ? level(p, "now") : null;
  const peak = level(p, "peak");
  if (process.env.RAW) raw.push([p.name, p.role, p.l.m, now?.worth, peak.worth, now?.rating.ovr, peak.rating.ovr]);
  profiles[p.id] = { now: now?.profile ?? null, peak: peak.profile };
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    short: p.short,
    country: p.country,
    cc: COUNTRY_CODES[p.country],
    overseas: p.country !== "India",
    capped: p.capped,
    dob: p.dob,
    role: p.role,
    keeper: p.keeper,
    bat: p.bat,
    bowl: p.bowl,
    bowlKind: p.bowl ? p.kind : null,
    pos: p.pos,
    first: Math.min(...p.seasons),
    last: Math.max(...p.seasons),
    teams: p.teams,
    lastTeam: p.lastTeam,
    now: now?.rating ?? null,
    peak: peak.rating,
    base: { now: now ? (moves.bases[p.id] ?? basePrice(p, now.rating)) : null, peak: basePrice(p, peak.rating) },
    career: finish(p.l),
    photo: Boolean(photoCredits[p.id])
      && fs.existsSync(file("public/players", `${p.id}.webp`))
      && fs.existsSync(file("public/players/s", `${p.id}.webp`)),
    prices: moves.prices[p.id] ?? [],
  };
});
players.sort((a, b) => b.peak.ovr - a.peak.ovr || b.career.m - a.career.m || a.id.localeCompare(b.id));

// ─────────────────────────────────────────────────────────────────── output

const seasonsOf = Object.fromEntries(players.map((p) => [p.id, []]));
for (const [key, line] of bySeason.lines) {
  const [id, season, team] = key.split("|");
  seasonsOf[id].push({ season: Number(season), team, ...finish(line) });
}
for (const list of Object.values(seasonsOf)) list.sort((a, b) => a.season - b.season);
const history = archive(matches, bySeason, overrides);

fs.mkdirSync(file("data"), { recursive: true });
write("players.json", players);
write("profiles.json", profiles);
write("league.json", leagueModel(matches, LEAGUE_SEASONS, kindOf));
write("careers.json", seasonsOf);
write("seasons.json", history.seasons);
write("matches.json", history.matches);
if (process.env.RAW) fs.writeFileSync(process.env.RAW, JSON.stringify(raw));
console.timeEnd("build");
