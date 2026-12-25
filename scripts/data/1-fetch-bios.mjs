/**
 * Step 1 - player identities and biographies.
 *
 * Reads the Cricsheet IPL archive to find every player who has ever been named
 * in an IPL XI, then resolves each one to Wikidata through their ESPNcricinfo id
 * (never by name, so two people called "R Sharma" cannot be mixed up), and reads
 * the matching Wikipedia infobox for full name, batting hand and bowling style.
 *
 *   node scripts/data/1-fetch-bios.mjs
 *
 * Output: .cache/ipl/bios.json
 */
import fs from "node:fs";
import path from "node:path";
import AdmZip from "adm-zip";
import { parse } from "csv-parse/sync";

const CACHE = path.join(process.cwd(), ".cache", "ipl");
const UA = "cricket-data-build/1.0 (offline dataset builder)";
fs.mkdirSync(CACHE, { recursive: true });

async function download(url, file) {
  const dest = path.join(CACHE, file);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) return dest;
  console.log("download", url);
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  return dest;
}

async function getJson(url, opts = {}, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { ...opts, headers: { "User-Agent": UA, Accept: "application/json", ...(opts.headers ?? {}) } });
      if (res.ok) return await res.json();
      const wait = Number(res.headers.get("retry-after") ?? 0) * 1000 || 3000 * (i + 1);
      console.log("retry", res.status, wait);
      await new Promise((r) => setTimeout(r, wait));
    } catch (e) {
      console.log("retry", e.message);
      await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
    }
  }
  throw new Error("gave up on " + url.slice(0, 120));
}

const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

// ---------------------------------------------------------------- identities
const iplZip = await download("https://cricsheet.org/downloads/ipl_json.zip", "ipl_json.zip");
const peopleCsv = await download("https://cricsheet.org/register/people.csv", "people.csv");
const people = new Map(parse(fs.readFileSync(peopleCsv, "utf8"), { columns: true, skip_empty_lines: true }).map((r) => [r.identifier, r]));

const players = new Map();
for (const e of new AdmZip(iplZip).getEntries()) {
  if (!e.entryName.endsWith(".json")) continue;
  const { info } = JSON.parse(e.getData().toString("utf8"));
  for (const list of Object.values(info.players))
    for (const name of list) {
      const id = info.registry.people[name];
      if (!players.has(id)) {
        const r = people.get(id);
        players.set(id, { id, name, uniqueName: r?.unique_name ?? name, cricinfo: [r?.key_cricinfo, r?.key_cricinfo_2, r?.key_cricinfo_3].filter(Boolean) });
      }
    }
}
console.log("IPL players:", players.size);

// ------------------------------------------------------------------ wikidata
const byCricinfo = new Map();
for (const p of players.values()) for (const k of p.cricinfo) byCricinfo.set(k, p);

for (const ids of chunk([...byCricinfo.keys()], 150)) {
  const q = `SELECT ?id ?item ?itemLabel ?img ?dob ?cat ?article ?h ?cLabel ?scLabel WHERE {
    VALUES ?id { ${ids.map((i) => `"${i}"`).join(" ")} }
    ?item wdt:P2697 ?id.
    OPTIONAL { ?item wdt:P18 ?img }
    OPTIONAL { ?item wdt:P569 ?dob }
    OPTIONAL { ?item wdt:P373 ?cat }
    OPTIONAL { ?item wdt:P2048 ?h }
    OPTIONAL { ?item wdt:P27 ?c }
    OPTIONAL { ?item wdt:P1532 ?sc }
    OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en" }
  }`;
  const j = await getJson("https://query.wikidata.org/sparql", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/sparql-results+json" },
    body: new URLSearchParams({ query: q }),
  });
  for (const b of j.results.bindings) {
    const p = byCricinfo.get(b.id.value);
    p.qid = b.item.value.split("/").pop();
    p.label = b.itemLabel?.value;
    p.images ??= [];
    if (b.img) {
      const f = decodeURIComponent(b.img.value.split("/").pop()).replace(/_/g, " ");
      if (!p.images.includes(f)) p.images.push(f);
    }
    p.dob = b.dob?.value?.slice(0, 10) ?? p.dob;
    p.category = b.cat?.value ?? p.category;
    p.height = b.h?.value ?? p.height;
    p.citizenship = b.cLabel?.value ?? p.citizenship;
    p.sportCountry = b.scLabel?.value ?? p.sportCountry;
    if (b.article) p.wiki = decodeURIComponent(b.article.value.split("/wiki/")[1]).replace(/_/g, " ");
  }
  console.log("wikidata", [...players.values()].filter((p) => p.qid).length, "resolved");
  await new Promise((r) => setTimeout(r, 1200));
}

// ----------------------------------------------------------------- wikipedia
const byTitle = new Map([...players.values()].filter((p) => p.wiki).map((p) => [p.wiki, p]));
for (const titles of chunk([...byTitle.keys()], 40)) {
  const u = new URL("https://en.wikipedia.org/w/api.php");
  u.search = new URLSearchParams({ action: "query", format: "json", formatversion: "2", prop: "revisions", rvprop: "content", rvslots: "main", rvsection: "0", redirects: "1", titles: titles.join("|") });
  const j = await getJson(u.toString());
  const redirect = new Map((j.query.redirects ?? []).map((r) => [r.to, r.from]));
  for (const pg of j.query.pages) {
    const p = byTitle.get(pg.title) ?? byTitle.get(redirect.get(pg.title));
    if (p) p.lead = pg.revisions?.[0]?.slots.main.content ?? "";
  }
  console.log("wikipedia", [...players.values()].filter((p) => p.lead).length);
  await new Promise((r) => setTimeout(r, 400));
}

fs.writeFileSync(path.join(CACHE, "bios.json"), JSON.stringify([...players.values()], null, 1));
const all = [...players.values()];
console.log({ total: all.length, wikidata: all.filter((p) => p.qid).length, wikipedia: all.filter((p) => p.lead).length, image: all.filter((p) => p.images?.length).length, category: all.filter((p) => p.category).length });
console.log("unresolved:", all.filter((p) => !p.qid).map((p) => p.name).join(", "));
