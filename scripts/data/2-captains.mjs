/**
 * Step 2 - who captained each side in every IPL match.
 *
 *   node scripts/data/2-captains.mjs [path to ipl_json.zip]
 *
 * The ball-by-ball archive does not say. ESPNcricinfo's match feed does, and its match ids are the archive's file
 * names. Answers are kept in .cache/ipl/captains, and only matches missing from captains.json are asked for. ALL=1 asks
 * for every match again.
 * Out: scripts/data/captains.json, { matchId: { TEAM: playerId } }. A name that fits nobody in the side stops it.
 *
 * Up to the 2026 final, 970 matches came from the feed. The other 273, which it would not serve, were filled in from the
 * same side's matches either side of them and who was in the XI, then corrected until all 75 captains had the matches
 * won, lost and tied that Wikipedia's "List of Indian Premier League captains" gives them.
 */
import fs from "node:fs";
import path from "node:path";
import { readArchive } from "./build/archive.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const file = (...p) => path.join(ROOT, ...p);
const CACHE = file(".cache/ipl/captains");
const FEED = "https://site.api.espn.com/apis/site/v2/sports/cricket/8048/summary?event=";
/** One at a time with a breath in between: asking faster gets the whole address refused for a while. */
const PAUSE = 700;

const matches = readArchive(process.argv[2] ?? file(".cache/ipl/ipl_json.zip"));
const overrides = JSON.parse(fs.readFileSync(file("scripts/data/overrides.json"), "utf8")).captains ?? {};
const RESULT = file("scripts/data/captains.json");
const earlier = fs.existsSync(RESULT) ? JSON.parse(fs.readFileSync(RESULT, "utf8")) : {};
fs.mkdirSync(CACHE, { recursive: true });

const kept = (id) => path.join(CACHE, `${id}.json`);

let refused = false;

/** Just the team sheets: the rest of the feed is large and of no use here. False when the feed would not answer. */
async function fetchSheets(id) {
  try {
    const answer = await fetch(FEED + id, { signal: AbortSignal.timeout(15_000) });
    if (answer.status === 403) refused = true;
    if (!answer.ok) return false;
    const { rosters = [] } = await answer.json();
    if (rosters.length !== 2) return false;
    const slim = rosters.map((r) => ({
      team: r.team.displayName,
      captains: (r.roster ?? []).filter((p) => p.captain).map((p) => p.athlete.displayName),
    }));
    fs.writeFileSync(kept(id), JSON.stringify(slim));
    return true;
  } catch {
    return false;
  }
}

/** The feed fails now and then, and answers a moment later: go round again for what is missing. */
for (let round = 1, left = matches.map((m) => m.id).filter((id) => process.env.ALL || !earlier[id]); round <= 15; round++) {
  left = left.filter((id) => !fs.existsSync(kept(id)));
  if (!left.length) break;
  console.log(`Round ${round}: ${left.length} matches to ask for`);
  for (const id of left) {
    await fetchSheets(id);
    if (refused) break;
    await new Promise((done) => setTimeout(done, PAUSE));
  }
  if (refused) {
    console.error("The feed is refusing us for asking too often. What came in is kept: run this again in half an hour.");
    process.exit(1);
  }
}

const words = (name) => name.normalize("NFD").replace(/[\u0300-\u036f'’.]/g, "").toLowerCase().split(/[\s-]+/);
const people = new Map(JSON.parse(fs.readFileSync(file("data/players.json"), "utf8")).map((p) => [p.id, p]));

const same = (name, id) => words(people.get(id)?.name ?? "").join(" ") === words(name).join(" ");
/** By surname and first initial, for whoever goes by a shorter or longer name in the feed. */
const near = (name, id, short) =>
  [people.get(id)?.name ?? "", short[id] ?? ""].some((n) => {
    const [has, want] = [words(n), words(name)];
    return has.at(-1) === want.at(-1) && has[0][0] === want[0][0];
  });

/** The one man of these two sides who goes by that name, as [team, id]. A full name beats initials. */
function find(name, m) {
  const all = m.teams.flatMap((t) => (m.players[t] ?? []).map((id) => [t, id]));
  for (const fits of [same, near]) {
    const hits = all.filter(([, id]) => fits(name, id, m.scorecardNames));
    if (hits.length) return hits.length === 1 ? hits[0] : null;
  }
  return null;
}

const out = {};
const problems = [];
for (const m of matches) {
  const found = { ...earlier[m.id] };
  const sheets = fs.existsSync(kept(m.id)) ? JSON.parse(fs.readFileSync(kept(m.id), "utf8")) : [];
  for (const r of sheets) {
    // The feed calls old sides by today's names, so the side is the one the captain played for.
    const hit = r.captains.length === 1 ? find(r.captains[0], m) : null;
    if (hit) found[hit[0]] = hit[1];
  }
  Object.assign(found, overrides[m.id]);
  for (const t of m.teams) if (!found[t]) problems.push(`${m.id} ${m.date} ${m.teams.join(" v ")}: no captain for ${t}. The feed says ${sheets.map((r) => `${r.team}: ${r.captains.join("/") || "nobody"}`).join(", ") || "nothing"}`);
  out[m.id] = found;
}

if (problems.length) {
  console.error(problems.join("\n"));
  console.error(`${problems.length} gaps. Add them to "captains" in scripts/data/overrides.json as { matchId: { TEAM: playerId } }.`);
  process.exitCode = 1;
} else {
  const sorted = Object.fromEntries(matches.map((m) => [m.id, out[m.id]]));
  fs.writeFileSync(RESULT, `${JSON.stringify(sorted, null, 0).replaceAll("},", "},\n")}\n`);
  console.log(`${matches.length} matches, every captain known.`);
}
