/**
 * Step 2 - squads and fees, 2014 to 2027, from Wikipedia's "List of <year> Indian Premier League
 * personnel changes".
 *
 *   node scripts/data/2-moves.mjs
 *
 * A name in a table is tied to a player by the article it links to (redirects followed), and that article to
 * his ESPNcricinfo id by step 1. A name without a usable link is only accepted when exactly one player
 * is called that AND the archive has him playing for that side that season. Everything else is
 * dropped and listed at the end. Fees before 2014 were set in US dollars and are left out.
 *
 * Output: scripts/data/moves.json { squads: { id: { season, team } }, prices: { id: [...] }, bases: { id: lakh } }
 */
import fs from "node:fs";
import path from "node:path";
import { ARCHIVE_NAMES } from "../../lib/teams.ts";
import { readArchive } from "./build/archive.mjs";
import { plain } from "./build/people.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const CACHE = path.join(ROOT, ".cache/ipl/moves");
const YEARS = Array.from({ length: 14 }, (_, i) => 2014 + i);
const ALLOWED_BASE = new Set([30, 40, 50, 75, 100, 125, 150, 200]);
fs.mkdirSync(CACHE, { recursive: true });

async function api(params) {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params });
  for (let i = 0; i < 6; i++) {
    const res = await fetch(url, { headers: { "User-Agent": "cricket-data-build/1.0" } });
    if (res.ok) return res.json();
    console.log("Wikipedia said", res.status, "retry after", res.headers.get("retry-after"));
    await new Promise((r) => setTimeout(r, 1000 * (Number(res.headers.get("retry-after")) || 5)));
  }
  throw new Error("Wikipedia keeps refusing");
}

async function page(year) {
  const file = path.join(CACHE, `${year}.txt`);
  if (!fs.existsSync(file)) {
    const j = await api({ prop: "revisions", rvprop: "content", rvslots: "main", titles: `List of ${year} Indian Premier League personnel changes` });
    fs.writeFileSync(file, j.query.pages[0].revisions[0].slots.main.content);
  }
  return fs.readFileSync(file, "utf8").replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/gi, "").replace(/<ref[\s\S]*?<\/ref>/gi, "");
}

/** Split at `sep` outside links and templates. */
function split(text, sep) {
  const out = [""];
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === "{{" || two === "[[") depth++;
    if (two === "}}" || two === "]]") depth--;
    if (depth === 0 && text.startsWith(sep, i)) {
      out.push("");
      i += sep.length - 1;
    } else if (["{{", "[[", "}}", "]]"].includes(two)) {
      out[out.length - 1] += two;
      i++;
    } else out[out.length - 1] += text[i];
  }
  return out;
}

/** Every wikitable as { caption, rows }, a row being cells { text, head, wide }, with rowspans filled in. */
function tables(wikitext) {
  return [...wikitext.matchAll(/\{\|[\s\S]*?\n\|\}/g)].map(([source]) => {
    const [top, ...chunks] = source.replace(/\n\|\}$/, "").split(/\n\|-[^\n]*/);
    const caption = top.match(/\n\|\+([^\n]*)/)?.[1] ?? "";
    const spans = [];
    const rows = [top.replace(/^[^\n]*/, "").replace(/\n\|\+[^\n]*/, ""), ...chunks].map((chunk) => {
      const cells = [];
      for (const line of chunk.split(/\n(?=[|!])/)) {
        const mark = line.trimStart()[0];
        if (mark !== "|" && mark !== "!") continue;
        const body = line.trimStart().slice(1);
        const parts = split(body, "||").flatMap((p) => (mark === "!" ? split(p, "!!") : [p]));
        for (const p of parts) {
          const bits = split(p, "|");
          const attrs = bits.length > 1 ? bits[0] : "";
          cells.push({
            text: (bits.length > 1 ? bits.slice(1).join("|") : p).trim(),
            head: mark === "!",
            wide: Number(attrs.match(/colspan\s*=\s*"?(\d+)/)?.[1] ?? 1),
            tall: Number(attrs.match(/rowspan\s*=\s*"?(\d+)/)?.[1] ?? 1),
          });
        }
      }
      if (!cells.length) return [];
      const row = [];
      for (let col = 0; cells.length || spans[col]?.left > 0; col++) {
        if (spans[col]?.left > 0) {
          spans[col].left--;
          row.push(spans[col].cell);
          continue;
        }
        const cell = cells.shift();
        if (cell.tall > 1) spans[col] = { left: cell.tall - 1, cell };
        row.push(cell);
      }
      return row;
    });
    return { caption, rows: rows.filter((r) => r.length) };
  });
}

const CODES = { ...ARCHIVE_NAMES, "Pune Warriors India": "PWI" };
const teamIn = (text) => {
  const s = `${text} ${plain(text)}`;
  const hits = Object.keys(CODES).filter((n) => s.includes(n)).map((n) => [s.indexOf(n), CODES[n]]).sort((a, b) => a[0] - b[0]);
  return hits[0]?.[1] ?? null;
};

/** What a player cell links to and what it says. */
function who(text) {
  const sort = text.match(/\{\{\s*sortname\s*\|([^{}]*)\}\}/i);
  if (sort) {
    const args = sort[1].split("|").map((x) => x.trim());
    const at = (k) => args.find((a) => new RegExp(`^${k}\\s*=`).test(a))?.split("=")[1].trim();
    const [first, last, link] = args.filter((a) => !/^\w+\s*=/.test(a));
    const name = `${first} ${last ?? ""}`.trim();
    return { name, link: at("nolink") ? null : link || (at("dab") ? `${name} (${at("dab")})` : name) };
  }
  const link = text.match(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/);
  if (link) return { name: (link[2] ?? link[1]).trim(), link: link[1].split("#")[0].trim() };
  return { name: plain(text).replace(/[†‡*]/g, "").trim(), link: null };
}

/** Lakh. Bare numbers are lakh already; crore and million are converted. */
function lakh(text) {
  const t = text.match(/\{\{\s*INR ?Convert\s*\|\s*([\d.,]+)\s*\|\s*([a-z]*)/i);
  const n = (s) => Number(s.replace(/,/g, ""));
  if (t) return Math.round(n(t[1]) * ({ c: 100, l: 1, m: 10 }[t[2].toLowerCase()] ?? NaN)) || null;
  const s = plain(text);
  if (/^[^\d]*$/.test(s)) return null;
  const m = s.match(/([\d][\d.,]*)\s*(crore|cr|lakh|lac|million)?/i);
  if (!m || /\$/.test(s)) return null;
  const unit = m[2]?.toLowerCase() ?? "";
  return Math.round(n(m[1]) * (unit.startsWith("cr") ? 100 : unit === "million" ? 10 : 1)) || null;
}

const found = [];
for (const year of YEARS) {
  for (const { caption, rows } of tables(await page(year))) {
    let head = null;
    let team = teamIn(caption);
    for (const row of rows) {
      const banner = row.find((c) => c.wide >= 3);
      if (banner) {
        team = teamIn(banner.text) ?? team;
        continue;
      }
      if (row.every((c) => c.head)) {
        head = row.map((c) => plain(c.text.replace(/\{\{nbsp\}\}|<br ?\/?>/g, " ")).replace(/\s+/g, " ").trim().toLowerCase());
        continue;
      }
      if (!head) continue;
      const col = (re, not = /$^/) => head.findIndex((h) => re.test(h) && !not.test(h));
      const get = (i) => (i >= 0 ? (row[i]?.text ?? "") : "");
      const player = col(/^(player|players|name)$/);
      if (player < 0) continue;
      const person = who(get(player));
      const sold = col(/auctioned price|winning bid/, /retention/);
      const to = col(/^to$|moving to/);
      const salary = col(/^salary|^price in inr/, /before/);
      const stand = col(/^replacement( player)?$/);
      const standFee = col(/^replacement.*price/);
      const mine = head.findIndex((h) => h === "team" || (/team$/.test(h) && h.includes(String(year)) && !/teams?\(s\)/.test(h)));
      const push = (p, how, t, price, base = null) => t && p.name && !/colspan/.test(p.name) && found.push({ year, ...p, how, team: t, price, base });
      if (sold >= 0 && mine >= 0) {
        const marks = get(player) + get(mine) + get(sold);
        push(person, /dagger|RTM|†/i.test(marks) ? "rtm" : "auction", teamIn(get(mine)), lakh(get(sold)), lakh(get(col(/^(base|reserve)/))));
      } else if (to >= 0) push(person, "trade", teamIn(get(to)), salary >= 0 ? lakh(get(col(/after/) >= 0 ? col(/after/) : salary)) : null);
      else if (stand >= 0 && mine >= 0) {
        if (standFee >= 0) push(who(get(stand)), "replacement", teamIn(get(mine)), lakh(get(standFee)));
      } else if (salary >= 0 && !/released/i.test(caption)) push(person, "retained", mine >= 0 ? teamIn(get(mine)) : team, lakh(get(salary)));
    }
  }
}

// "Released players" tables have the same columns as "Retained players": drop anything under that heading.
const released = new Set();
for (const year of YEARS) {
  const text = await page(year);
  for (const m of text.matchAll(/\n=+ *Released players *=+\n([\s\S]*?)(?=\n=+[^=\n]+=+\s*\n|$)/g))
    for (const { rows, caption } of tables(m[1])) {
      let team = teamIn(caption);
      for (const row of rows) {
        const banner = row.find((c) => c.wide >= 3);
        if (banner) team = teamIn(banner.text) ?? team;
        else for (const c of row.slice(0, 2)) if (/\[\[|sortname/.test(c.text)) released.add(`${year}|${team}|${who(c.text).name}`);
      }
    }
}
const moves = found.filter((f) => !(f.how === "retained" && released.has(`${f.year}|${f.team}|${f.name}`)));

// ───────────────────────────────────────────────────────── names to people
const bios = JSON.parse(fs.readFileSync(path.join(ROOT, ".cache/ipl/bios.json"), "utf8"));
const overrides = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/data/overrides.json"), "utf8"));
const titleOf = (b) => overrides.players[b.id]?.wiki ?? b.wiki;
const linkCache = path.join(CACHE, "links.json");
const canon = fs.existsSync(linkCache) ? JSON.parse(fs.readFileSync(linkCache, "utf8")) : {};
const ask = [...new Set([...moves.map((m) => m.link), ...bios.map(titleOf)].filter((t) => t && !(t in canon) && !/[|{}[\]]/.test(t)))];
if (ask.length) console.log("looking up", ask.length, "article titles");
for (let i = 0; i < ask.length; i += 50) {
  const batch = ask.slice(i, i + 50);
  const { query } = await api({ titles: batch.join("|"), redirects: "1" });
  const step = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((r) => [r.from, r.to]));
  const missing = new Set(query.pages.filter((p) => p.missing).map((p) => p.title));
  for (const t of batch) {
    let end = t;
    for (let hops = 0; step.has(end) && hops < 4; hops++) end = step.get(end);
    canon[t] = missing.has(end) ? null : end;
  }
  fs.writeFileSync(linkCache, JSON.stringify(canon));
  await new Promise((r) => setTimeout(r, 700));
}
const byTitle = new Map(bios.filter(titleOf).map((b) => [canon[titleOf(b)] ?? titleOf(b), b.id]));

console.log("tables read", found.length);
const sides = new Map(); // id → Set("season|team")
for (const m of readArchive(path.join(ROOT, ".cache/ipl/ipl_json.zip")))
  for (const [t, ids] of Object.entries(m.players)) for (const id of ids) sides.set(id, (sides.get(id) ?? new Set()).add(`${m.season}|${t}`));
const simple = (s) => s.toLowerCase().replace(/[^a-z]/g, "");
const names = new Map();
for (const b of bios) for (const n of new Set([overrides.players[b.id]?.name, titleOf(b)?.replace(/ \(.*/, ""), b.label, b.name].filter(Boolean).map(simple))) names.set(n, [...(names.get(n) ?? []), b.id]);

const dropped = new Map();
const byPlayer = new Map();
/** Name → side → id, for men without an article who were recognised by a season they played. */
const known = new Map();
for (const m of moves) {
  let id = m.link && byTitle.get(canon[m.link]);
  // Links that end on a list or on a namesake say nothing; the name and the side he played for do.
  if (!id) {
    const played = (names.get(simple(m.name)) ?? []).filter((x) => sides.get(x)?.has(`${m.year}|${m.team}`));
    if (played.length === 1 && names.get(simple(m.name)).length === 1) known.set(`${simple(m.name)}|${m.team}`, (id = played[0]));
    // Kept on by the side he played for the year before.
    else if (!played.length && m.how === "retained") id = known.get(`${simple(m.name)}|${m.team}`);
  }
  if (!id) dropped.set(m.name, [...(dropped.get(m.name) ?? []), `${m.year} ${m.team}`]);
  else byPlayer.set(id, [...(byPlayer.get(id) ?? []), m]);
}

const RANK = { auction: 5, rtm: 5, trade: 4, replacement: 3, retained: 2 };
const out = { squads: {}, prices: {}, bases: {} };
for (const [id, list] of byPlayer) {
  const seasons = new Map();
  for (const m of list) {
    const old = seasons.get(m.year);
    if (!old || RANK[m.how] > RANK[old.how]) seasons.set(m.year, { ...m, price: m.price ?? (old?.team === m.team ? old.price : null) });
    else if (old.price === null && old.team === m.team) old.price = m.price;
  }
  const sorted = [...seasons.values()].sort((a, b) => a.year - b.year);
  const last = sorted.at(-1);
  out.squads[id] = { season: last.year, team: last.team };
  const fees = sorted.filter((m) => m.price).map((m) => ({ season: m.year, team: m.team, price: m.price, how: m.how }));
  if (fees.length) out.prices[id] = fees;
  const base = sorted.findLast((m) => m.year >= 2026 && ALLOWED_BASE.has(m.base))?.base;
  if (base) out.bases[id] = base;
}
fs.writeFileSync(path.join(ROOT, "scripts/data/moves.json"), JSON.stringify(out, null, 1));

const tally = {};
for (const m of moves) {
  const year = (tally[m.year] ??= {});
  year[m.how] = (year[m.how] ?? 0) + 1;
}
console.log(tally);
console.log("players", byPlayer.size, "with fees", Object.keys(out.prices).length, "fees", Object.values(out.prices).flat().length, "bases", Object.keys(out.bases).length);
console.log(`not in the archive or not certain (${dropped.size}):`);
if (process.argv.includes("--all")) for (const [n, l] of dropped) console.log(" ", n, l.join(", "));
