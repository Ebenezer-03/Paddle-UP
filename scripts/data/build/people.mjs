/**
 * Who a player is: display name, country, batting hand, bowling style, listed role, caps.
 *
 * Source: .cache/ipl/bios.json (Wikidata and the Wikipedia lead, joined on ESPNcricinfo ids) with
 * scripts/data/overrides.json on top. The wikitext is only ever read as text.
 */

/** Wikitext to plain text. Line breaks and list items become " / ". */
export function plain(wikitext) {
  let s = (wikitext ?? "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/gi, "")
    .replace(/<ref[\s\S]*?<\/ref>/gi, "")
    .replace(/<br\s*\/?>/gi, " / ");
  for (let i = 0; i < 6 && /\{\{/.test(s); i++) {
    s = s.replace(/\{\{([^{}]*)\}\}/g, (_, body) => {
      const [name, ...args] = body.split(/\|(?![^[]*\]\])/);
      const n = name.trim().toLowerCase();
      const values = args.filter((a) => !/^\s*\w+\s*=/.test(a));
      if (["ubl", "unbulleted list", "plainlist", "flatlist", "hlist"].includes(n)) return values.join(" / ");
      if (["nowrap", "small", "nobr"].includes(n)) return values.join(" ");
      return "";
    });
  }
  return s
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'{2,}/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[{}[\]]/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/** The parameters of {{Infobox cricketer}}, wherever it sits: MPs and board presidents have it nested. */
export function infobox(lead) {
  const start = (lead ?? "").search(/\{\{\s*Infobox cricketer/i);
  if (start < 0) return {};
  const fields = {};
  let depth = 0;
  let piece = "";
  const flush = () => {
    const eq = piece.indexOf("=");
    if (eq > 0) fields[piece.slice(0, eq).trim().toLowerCase()] ??= piece.slice(eq + 1).trim();
    piece = "";
  };
  for (let i = start; i < lead.length; i++) {
    const two = lead.slice(i, i + 2);
    if (two === "{{" || two === "[[") {
      depth++;
      piece += two;
      i++;
    } else if (two === "}}" || two === "]]") {
      depth--;
      if (depth === 0) break;
      piece += two;
      i++;
    } else if (lead[i] === "|" && depth === 1) flush();
    else piece += lead[i];
  }
  flush();
  return fields;
}

/** What the opening sentences say, for pages whose infobox leaves the field empty. */
function prose(lead) {
  const from = (lead ?? "").search(/^\s*'''/m);
  if (from < 0) return {};
  const text = plain(lead.slice(from)).toLowerCase();
  const hand = text.match(/\b(left|right)[- ]?hand(?:ed)?\s(?:[a-z-]+\s){0,3}?bat/)?.[1];
  const arm = text.match(/\b(?:slow\s)?(?:left|right)[- ]arm\s(?:[a-z-]+[\s-]){0,3}?(?:fast|medium|pace|break|spin|orthodox)[a-z -]{0,14}/)?.[0];
  const spin = text.match(/\b(?:leg|off)[- ]?(?:break|spin)/)?.[0];
  const role = text.match(/\b(?:wicket[- ]?keeper|(?:bowling |batting )?all[- ]rounder)/)?.[0] ?? text.match(/\bis an? [a-z -]*?(bowler|batsman|batter)\b/)?.[1];
  return { hand, bowling: arm ?? spin, role };
}

const PACE = [
  [/fast[- ]?medium|medium[- ]to[- ]fast/, "fast-medium"],
  [/medium[- ]?fast/, "medium-fast"],
  [/fast/, "fast"],
  [/medium|seam|pace/, "medium"],
];

/** "Right arm [[Fast bowling|fast medium]]" → { text: "Right-arm fast-medium", kind: "pace" } */
function bowlingStyle(text) {
  for (const part of plain(text).toLowerCase().split(/ \/ |,|;/)) {
    const left = /left/.test(part);
    if (left && /wrist|unorthodox|chinaman/.test(part)) return { text: "Left-arm wrist spin", kind: "spin" };
    if (/orthodox/.test(part) || (left && /spin/.test(part)) || part.trim() === "slow left-arm") return { text: "Slow left-arm orthodox", kind: "spin" };
    if (/leg[- ]?(break|spin)|googly/.test(part)) return { text: "Right-arm leg break", kind: "spin" };
    if (/off[- ]?(break|spin)/.test(part)) return { text: "Right-arm off break", kind: "spin" };
    for (const [re, name] of PACE) if (re.test(part)) return { text: `${left ? "Left" : "Right"}-arm ${name}`, kind: "pace" };
  }
  return null;
}

/** The job his page gives him, before looking at what he did in the IPL. */
function listedRole(text) {
  const s = plain(text).toLowerCase();
  if (!s) return null;
  const occasional = /occasional/.test(s);
  const keeper = /wicket[- ]?keep/.test(s);
  const allRounder = /all[- ]?rounder/.test(s);
  if (keeper && !occasional && !allRounder) return { role: "WK", keeper: true, lean: "bat" };
  if (allRounder) return { role: "AR", keeper, lean: /bowling/.test(s) ? "bowl" : /batting/.test(s) ? "bat" : null };
  if (/bowl/.test(s)) return { role: "BOWL", keeper, lean: "bowl" };
  if (/bat|order|opener/.test(s)) return { role: "BAT", keeper, lean: "bat" };
  return keeper ? { role: "WK", keeper: true, lean: "bat" } : null;
}

export const COUNTRY_CODES = {
  India: "IND",
  Australia: "AUS",
  England: "ENG",
  "South Africa": "SA",
  "New Zealand": "NZ",
  "West Indies": "WI",
  "Sri Lanka": "SL",
  Pakistan: "PAK",
  Bangladesh: "BAN",
  Afghanistan: "AFG",
  Zimbabwe: "ZIM",
  Ireland: "IRE",
  Netherlands: "NED",
  Nepal: "NEP",
  Namibia: "NAM",
  Scotland: "SCO",
  "United States": "USA",
  "United Arab Emirates": "UAE",
  Kenya: "KEN",
  Canada: "CAN",
  Singapore: "SGP",
};

const NATIONS = {
  "united kingdom": "England",
  wales: "England",
  barbados: "West Indies",
  jamaica: "West Indies",
  guyana: "West Indies",
  "trinidad and tobago": "West Indies",
  "antigua and barbuda": "West Indies",
  "saint lucia": "West Indies",
  bharat: "India",
};

function country(text) {
  const s = plain(text).replace(/\(.*\)|\d+/g, "").trim();
  if (!s) return null;
  const known = Object.keys(COUNTRY_CODES).find((c) => c.toLowerCase() === s.toLowerCase());
  return known ?? NATIONS[s.toLowerCase()] ?? null;
}

/** "R. P. Singh (cricketer, born 1985)" → "RP Singh" */
const displayName = (s) =>
  s
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/\b([A-Z])\.\s*(?=[A-Z]\.)/g, "$1")
    .replace(/\b([A-Z]+)\./g, "$1")
    .trim();

/**
 * One tidy record per player. `t20i` is { [id]: country } from the T20I archive; it fills in caps
 * and countries that the biographies leave out.
 */
export function readPerson(bio, override = {}, t20i = {}) {
  const box = infobox(bio.lead);
  const said = prose(bio.lead);
  const label = bio.label && !/^Q\d+$/.test(bio.label) ? bio.label : null;
  const debut = Object.keys(box).some((k) => /^(test|odi|t20i)_?debut_?(year|date)$/.test(k) && plain(box[k]));
  const international = /^(y|t)/i.test(plain(box.international));
  const hand = plain(override.batting ?? box.batting).toLowerCase() || said.hand || "";
  return {
    id: bio.id,
    name: override.name ?? displayName(bio.wiki ?? label ?? bio.name),
    dob: override.dob ?? bio.dob ?? null,
    country: override.country ?? country(box.country) ?? t20i[bio.id] ?? country(bio.sportCountry) ?? country(bio.citizenship) ?? "India",
    hand: /left/.test(hand) ? "L" : /right/.test(hand) ? "R" : null,
    style: override.bowling === null ? null : (bowlingStyle(override.bowling ?? box.bowling) ?? bowlingStyle(said.bowling)),
    listed: listedRole(override.role ?? box.role) ?? listedRole(said.role),
    capped: override.capped ?? (international || debut || Boolean(t20i[bio.id])),
  };
}
