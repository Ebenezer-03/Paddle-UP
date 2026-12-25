#!/usr/bin/env python3
"""
Step 2 - player portraits from Wikimedia Commons.

Finds a freely licensed photograph for as many IPL players as possible, frames
every one the same way (4:5, 480x600, eyes on the same line) and records who took
it and under which licence. Only cropping and resizing: no retouching.

    python -I scripts/data/2-photos.py gather [--only core,depicts,category,name,wikis]
    python -I scripts/data/2-photos.py scan
    python -I scripts/data/2-photos.py build
    python -I scripts/data/2-photos.py sheets
    python -I scripts/data/2-photos.py report

gather  asks Wikimedia which files show whom, one pass at a time, most trusted source
        first, and downloads a rendition of every promising file (never loads OpenCV):
          core      Wikidata P18 and the English Wikipedia infobox
          depicts   Commons structured data ("depicts" this player)
          category  the player's own Commons category
          name      Commons search for the exact name, for players still without a photo
          wikis     lead images of other Wikipedias, same players, one wiki at a time
scan    finds faces in new downloads; run it again until nothing is new
build   chooses a file per player, crops it and writes public/players (plus the 120x150
        copies in public/players/s) and data/credits.json
sheets  labelled contact sheets in .cache/ipl/photos/sheets, to check every photo by eye

Needs: requests, numpy, pillow, opencv-python(-headless) 4.8 or newer.

Input   .cache/ipl/bios.json, .cache/ipl/ipl_json.zip   (step 1)
        scripts/data/2-photos-overrides.json            (decisions made by eye)
Cache   .cache/ipl/photos  every API answer and download is kept, so a second run only
        asks for what is new. Delete a file there to refresh it.

Identity comes from Wikidata, categories, file titles and descriptions - never from
what somebody looks like. No photo is better than the wrong person.
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import hashlib
import html
import json
import math
import os
import re
import threading
import time
import unicodedata
import zipfile
from collections import Counter, OrderedDict, defaultdict
from pathlib import Path
from urllib.parse import unquote

os.environ["OPENBLAS_NUM_THREADS"] = "1"  # its per-thread buffers cost more than the whole script
import numpy as np
import requests
from PIL import Image, ImageCms, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[2]
IPL = ROOT / ".cache" / "ipl"
CACHE = IPL / "photos"
OUT = ROOT / "public" / "players"
CREDITS = ROOT / "data" / "credits.json"
OVERRIDES = Path(__file__).resolve().parent / "2-photos-overrides.json"
MODEL = CACHE / "model" / "face_detection_yunet_2023mar.onnx"
MODEL_URL = "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx"

UA = "cricket-data-build/1.0 (offline dataset builder)"
COMMONS = "commons.wikimedia.org"
LIMITS = CACHE / "limits.json"
SCAN = 1280  # rendition used for face detection, and big enough for most crops
WIDTHS = (500, 960, 1280, 1920, 3840)  # standard Wikimedia thumbnail widths

W, H = 480, 600
FACE, EYES = 0.38, 0.39  # face height and eye line as shares of the frame height

for d in ("api", "img", "model", "sheets"):
    (CACHE / d).mkdir(parents=True, exist_ok=True)


# ─────────────────────────────────────────────────────────────────── plumbing

_log_lock = threading.Lock()


def log(*a):
    line = " ".join(str(x) for x in a)
    with _log_lock:
        try:
            print(line, flush=True)
        except UnicodeEncodeError:
            print(line.encode("ascii", "replace").decode(), flush=True)
        with open(CACHE / "log.txt", "a", encoding="utf-8") as f:
            f.write(time.strftime("%H:%M:%S ") + line + "\n")


def load(path: Path, default=None):
    for i in range(10):
        try:
            return json.loads(path.read_text("utf-8")) if path.exists() else default
        except (PermissionError, ValueError):  # being replaced by the other thread or process
            if i == 9:
                raise
            time.sleep(0.2 * (i + 1))


def save(path: Path, data, indent=1):
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=indent), "utf-8")
    for i in range(10):
        try:
            tmp.replace(path)
            return
        except PermissionError:  # Windows: somebody is reading it right now
            time.sleep(0.2 * (i + 1))
    tmp.replace(path)


class Pace:
    """One request at a time to one group of hosts, evenly spaced. Every 429 widens the gap,
    and a pause Wikimedia asks for is remembered on disk so that a restart keeps to it."""

    def __init__(self, name, gap):
        self.name, self.gap, self.floor = name, gap, gap
        self.lock, self.last, self.good = threading.Lock(), 0.0, 0
        self.until = load(LIMITS, {}).get(name, 0.0)

    def __enter__(self):
        self.lock.acquire()
        while (hold := max(self.until, self.last + self.gap) - time.time()) > 0:
            time.sleep(min(hold, 5))
        self.last = time.time()

    def __exit__(self, *_):
        self.lock.release()

    def fine(self):
        self.good += 1
        if self.good % 50 == 0:
            self.gap = max(self.floor, self.gap * 0.9)

    def slow(self, seconds, widen=1.4):
        self.gap = min(self.gap * widen, 60.0)
        self.until = time.time() + seconds
        save(LIMITS, {**load(LIMITS, {}), self.name: self.until})


API = Pace("api", 6.4)  # an anonymous client gets about ten calls a minute
THUMBS = Pace("thumbs", 2.5)
MEDIA = Pace("media", 20.0)  # full originals: Wikimedia asks for standard thumbnails instead, so only when a crop needs one
_tls = threading.local()


def request(pace, url, data=None, tries=8):
    if not hasattr(_tls, "s"):
        _tls.s = requests.Session()
        _tls.s.headers["User-Agent"] = UA
    err = None
    for i in range(tries):
        try:
            with pace:
                r = _tls.s.post(url, data=data, timeout=90) if data else _tls.s.get(url, timeout=90)
        except requests.RequestException as e:
            err = type(e).__name__
            time.sleep(3 * (i + 1))
            continue
        if r.status_code in (200, 400, 403, 404, 410):
            pace.fine()
            return r
        err = r.status_code
        after = r.headers.get("retry-after", "")
        wait = float(after) + 1 if after.isdigit() else 5.0 * 2**i
        pace.slow(wait)
        if wait > 30:
            log("  they say:", plain(r.text)[:300])
        log(f"  {r.status_code} from {url.split('/')[2]}, waiting {wait:.0f}s, then one every {pace.gap:.1f}s")
    raise RuntimeError(f"gave up on {url[:120]}: {err}")


def api(host: str, **params):
    """One MediaWiki API call, answered from disk when we have asked before."""
    params = {"action": "query", "format": "json", "formatversion": "2", **{k: str(v) for k, v in params.items()}}
    key = hashlib.sha1((host + json.dumps(params, sort_keys=True)).encode()).hexdigest()
    f = CACHE / "api" / f"{key}.json"
    if f.exists():
        try:
            return json.loads(f.read_text("utf-8"))
        except ValueError:
            f.unlink()
    for i in range(4):
        r = request(API, f"https://{host}/w/api.php", params)
        if r.status_code != 200:
            raise RuntimeError(f"{host} answered {r.status_code}")
        d = r.json()
        code = d.get("error", {}).get("code", "")
        if "too-busy" in code or code in ("maxlag", "ratelimited", "readonly"):
            log(f"  {host}: {code}, trying again")
            API.slow(15 * (i + 1), 1)
            continue
        if code:
            raise RuntimeError(f"{host}: {code} {d['error'].get('info', '')[:200]}")
        save(f, d, None)
        return d
    raise RuntimeError(f"{host}: still busy")


def chunks(seq, n):
    seq = list(seq)
    return [seq[i : i + n] for i in range(0, len(seq), n)]


def ftitle(s: str) -> str:
    """Canonical Commons title without the namespace: spaces, capital first letter."""
    s = html.unescape(unquote(s) if re.search(r"%[0-9A-F]{2}", s) else s)
    s = re.sub(r"^\s*(?:File|Image)\s*:\s*", "", s, flags=re.I).replace("_", " ")
    s = re.sub(r"\s+", " ", re.sub(r"[\u200e\u200f\ufeff]", "", s)).strip()
    return s[:1].upper() + s[1:]


def plain(s) -> str:
    """HTML from extmetadata as one line of text."""
    s = re.sub(r"<style.*?</style>|<script.*?</script>|<!--.*?-->", " ", str(s or ""), flags=re.S | re.I)
    s = re.sub(r"<br\s*/?>|</p>|</li>|</div>|</tr>|</td>", " ", s, flags=re.I)
    s = html.unescape(re.sub(r"<[^>]+>", "", s))
    return re.sub(r"\s+", " ", s).strip()


def fold(s: str) -> str:
    """Lower case, no accents, punctuation to single spaces - for comparing names."""
    s = "".join(c for c in unicodedata.normalize("NFKD", s or "") if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9]+", " ", re.sub(r"['\u2019`]", "", s)).strip()


# ──────────────────────────────────────────────────────────────────── players


def appearances():
    """Matches, first and last year per player, straight from the match archive."""
    f = CACHE / "plays.json"
    if f.exists():
        return load(f)
    out: dict[str, dict] = {}
    with zipfile.ZipFile(IPL / "ipl_json.zip") as z:
        for n in z.namelist():
            if not n.endswith(".json"):
                continue
            info = json.loads(z.read(n))["info"]
            y = int(info["dates"][0][:4])
            for team, names in info["players"].items():
                for name in names:
                    p = out.setdefault(info["registry"]["people"][name], {"m": 0, "first": y, "last": y, "recent": 0, "teams": []})
                    p["m"] += 1
                    p["first"], p["last"] = min(p["first"], y), max(p["last"], y)
                    p["recent"] += y >= 2024
                    if team not in p["teams"]:
                        p["teams"].append(team)
    save(f, out)
    return out


def infobox(lead: str, *keys):
    for k in keys:
        m = re.search(r"\|\s*" + k + r"\s*=[ \t]*([^\n]*)", lead or "", flags=re.I)
        if m and m.group(1).strip():
            return m.group(1).strip()
    return ""


def wikitext(s: str) -> str:
    s = re.sub(r"<!--.*?-->|<ref[^>]*/>|<ref.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"\{\{\s*(?:nowrap|small|nobold|lang\|[^|]*)\|([^{}]*)\}\}", r"\1", s, flags=re.I)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", s)
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>|'{2,}", " ", s)).strip()


def overrides():
    """identity: missing facts about a player. use: file (and face or crop) picked by eye.
    ban: files that turned out wrong. skip: players deliberately left without a photo."""
    o = load(OVERRIDES, {})
    return {k: o.get(k, {}) for k in ("identity", "use", "ban", "skip")}


def players():
    """Everyone, most relevant first: the last three seasons, then by matches played."""
    plays, ident, out = appearances(), overrides()["identity"], []
    for b in load(IPL / "bios.json"):
        p = {**b, **ident.get(b["id"], {}), **plays[b["id"]]}
        lead, label = p.get("lead") or "", p.get("label") or ""
        names = []
        for n in (
            *ident.get(b["id"], {}).get("names", []),
            re.sub(r"\s*\(.*?\)\s*$", "", p.get("wiki") or ""),
            "" if re.fullmatch(r"Q\d+", label) else label,
            wikitext(infobox(lead, "name")),
            wikitext(infobox(lead, "full_name", "fullname")),
        ):
            n = re.sub(r"\s*\(.*?\)", "", n).strip(" ,;")
            if n and len(n) < 70 and fold(n) not in {fold(x) for x in names}:
                names.append(n)
        p["names"] = names or [p["name"]]
        p["full"] = p["names"][0]
        out.append(p)
    out.sort(key=lambda p: (-(p["recent"] > 0), -(p["m"] + 2 * p["recent"])))
    return out


# ───────────────────────────────────────────────────────────────── file facts

IMAGE_EXT = re.compile(r"\.(jpe?g|png|webp|tiff?)$", re.I)
EXT_FIELDS = "ObjectName|ImageDescription|Artist|Credit|Attribution|LicenseShortName|LicenseUrl|UsageTerms|Categories|DateTimeOriginal|DateTime"
_files_lock = threading.Lock()


def files():
    return load(CACHE / "files.json", {})


def learn(titles, label=""):
    """Licence, author, description, categories and depicted people of Commons files, 50 a call."""
    known = files()
    todo = [t for t in dict.fromkeys(titles) if t not in known]
    if todo:
        log(f"  {label}: asking about {len(todo)} files")
    for n, ts in enumerate(chunks(todo, 50)):
        try:
            d = api(
                COMMONS, prop="imageinfo|revisions", iiprop="url|size|mime|sha1|extmetadata", iiurlwidth=SCAN, iiextmetadatalanguage="en",
                iiextmetadatafilter=EXT_FIELDS, rvprop="content", rvslots="mediainfo", redirects=1, titles="|".join("File:" + t for t in ts),
            )
        except Exception as e:  # noqa: BLE001 - a re-run asks again
            log(f"  ! file info: {e}")
            continue
        q = d.get("query", {})
        step = {ftitle(x["from"]): ftitle(x["to"]) for k in ("normalized", "redirects") for x in q.get(k, [])}
        pages = {ftitle(pg["title"]): pg for pg in q.get("pages", [])}
        for t in ts:
            real = t
            for _ in range(5):
                if step.get(real, real) == real:
                    break
                real = step[real]
            known[t] = facts(pages.get(real))
        if n % 4 == 3 or ts is todo[-1:]:
            save(CACHE / "files.json", known, None)
            log(f"  {label}: {min((n + 1) * 50, len(todo))}/{len(todo)}")
    if todo:
        save(CACHE / "files.json", known, None)
    return known


def facts(pg):
    if not pg or pg.get("missing") or not pg.get("imageinfo"):
        return {"missing": True}
    ii = pg["imageinfo"][0]
    x = {k: v.get("value") for k, v in (ii.get("extmetadata") or {}).items()}
    depicts, caption = [], ""
    try:
        m = json.loads(pg["revisions"][0]["slots"]["mediainfo"]["content"])
        st = m.get("statements") or {}
        for s in st.get("P180", []) if isinstance(st, dict) else []:
            v = s.get("mainsnak", {}).get("datavalue", {}).get("value", {})
            if v.get("id"):
                depicts.append(v["id"])
        lab = m.get("labels") or {}
        caption = lab.get("en", {}).get("value", "") if isinstance(lab, dict) else ""
    except (KeyError, IndexError, ValueError, TypeError):
        pass
    return {
        "title": ftitle(pg["title"]), "w": ii["width"], "h": ii["height"], "mime": ii["mime"], "sha1": ii["sha1"], "bytes": ii["size"],
        "url": ii["url"].split("?")[0], "thumb": (ii.get("thumburl") or "").split("?")[0], "page": ii["descriptionurl"],
        "name": plain(x.get("ObjectName")), "desc": plain(x.get("ImageDescription"))[:1500], "caption": caption, "depicts": depicts,
        "artist": plain(x.get("Artist"))[:300], "attribution": plain(x.get("Attribution"))[:300], "credit": plain(x.get("Credit"))[:300],
        "license": plain(x.get("LicenseShortName")), "licenseUrl": x.get("LicenseUrl") or None, "terms": plain(x.get("UsageTerms")),
        "cats": str(x.get("Categories") or ""), "date": plain(x.get("DateTimeOriginal") or x.get("DateTime"))[:80],
    }


FREE = re.compile(
    r"^(cc[ -]?by(?:[ -]sa)?(?:[ -]\d.*)?|pdm.*|cc[ -]?by(?:[ -]sa)? .*|cc[ -]?0.*|cc[ -]?zero.*|public domain.*|pd.*|no restrictions|godl[ -]?india|gfdl.*|fal|"
    r"free art licen[cs]e.*|ogl.*|open government licen[cs]e.*|attribution.*|cc sa .*|copyrighted free use)$",
    re.I,
)
NONFREE = re.compile(r"\b(nc|nd|noncommercial|non-commercial|fair use|non-free|no derivatives)\b", re.I)
# Sources we do not use even when somebody put a free licence on the copy at Commons.
OFF_LIMITS = re.compile(r"\bbcci\b|iplt20|getty|espn|cricinfo|hotstar|star sports|instagram|facebook|twitter\.com|pinterest|tata ipl|associated press|\bAFP\b|reuters", re.I)
TROUBLE = re.compile(
    r"deletion requests|for deletion|speedy deletion|copyright violation|missing permission|missing source|without a (?:license|source)|disputed copyright|no license|"
    r"license review failed|unfree flickr|copyvio",
    re.I,
)


def is_free(i) -> bool:
    lic = i.get("license") or ""
    origin = f"{i.get('artist')} | {i.get('credit')} | {i.get('attribution')}"
    if OFF_LIMITS.search(origin) or re.match(r"(IG|FB|WhatsApp|Screenshot)[ _-]", i.get("title") or "", re.I):
        return False
    if re.search(r"unknown author", origin, re.I) and re.search(r"youtu|shorts|internet|google", origin, re.I):
        return False  # nobody can have licensed it
    return bool(FREE.match(lic)) and not NONFREE.search(lic) and not TROUBLE.search(i.get("cats") or "")


def thumb(i, w: int) -> str:
    """Address of the standard thumbnail of that width."""
    base = i["url"].split("/wikipedia/commons/", 1)[1]
    name = base.rsplit("/", 1)[1]
    if len(unquote(name).encode()) > 160:
        name = "thumbnail." + name.rsplit(".", 1)[1]
    name += ".jpg" if name.lower().endswith((".tif", ".tiff")) else ""
    lossy = "lossy-page1-" if i["mime"] == "image/tiff" else ""
    return f"https://thumb.wikimedia.org/wikipedia/commons/thumb/{base}/{lossy}{w}px-{name}"


def rendition(i, width: int):
    """(address, width): the largest standard thumbnail up to SCAN for looking at a picture, the
    smallest sufficient one for a crop, and the original only when no thumbnail is wide enough."""
    fits = [w for w in WIDTHS if w < i["w"]]
    if width == SCAN:
        fits = [w for w in fits if w <= SCAN][-1:]
    else:
        fits = [w for w in fits if w * 1.15 >= width][:1]
    if fits:
        return thumb(i, fits[0]), fits[0]
    return i["url"], i["w"]


def on_disk(i, width: int) -> Path | None:
    """The smallest rendition we already have that is wide enough."""
    got = sorted((int(f.stem.rsplit("-", 1)[1]), f) for f in (CACHE / "img").glob(f"{i['sha1'][:16]}-*") if f.suffix != ".part")
    return next((f for w, f in got if w >= min(width, i["w"])), None)


def download(i, width: int = SCAN) -> Path | None:
    f = on_disk(i, 480 if width == SCAN else width)
    if f:
        return f
    url, w = rendition(i, width)
    ext = ".png" if url.lower().endswith(".png") else ".webp" if url.lower().endswith(".webp") else ".jpg"
    r = request(THUMBS if "/thumb/" in url else MEDIA, url)
    if r.status_code != 200 or not r.headers.get("content-type", "").startswith("image/"):
        log(f"  ! {r.status_code} for {i['title'][:80]}")
        return None
    f = CACHE / "img" / f"{i['sha1'][:16]}-{w}{ext}"
    tmp = f.with_suffix(".part")
    tmp.write_bytes(r.content)
    tmp.replace(f)
    return f


# ─────────────────────────────────────────────────────────── who is on a file

JUNK = re.compile(
    r"\b(logo|flag|map|kit|icon|signature|autograph|graph|chart|stamp|scorecard|score ?board|statue|wax|painting|sketch|drawing|wagon ?wheel|stadium|sculpture|"
    r"figurine|cartoon|caricature|illustration|mural|poster|bobblehead|coin|plaque|tussauds?|artwork|svg|house|restaurant|car|bat signed|signed bat)\b",
    re.I,
)
CRICKET = re.compile(
    r"cricket|\bipl\b|indian premier|\bt20|twenty ?20|\bodi\b|\btest (?:match|series|team)|\bworld cup|big bash|\bbbl\b|\bcpl\b|\bbpl\b|\bpsl\b|\bbatt(?:ing|er|sman)|\bbowl(?:ing|er|s)\b|\bwicket|"
    r"royal challengers|super kings|knight riders|mumbai indians|sunrisers|daredevils|delhi capitals|kings xi|punjab kings|rajasthan royals|super giants|gujarat titans|"
    r"deccan chargers|pune warriors|kochi tuskers|gujarat lions|supergiant|\bmcc\b|\becb\b|\bbcci\b|county ground|sussex|surrey|essex|\bkent\b|lancashire|yorkshire|"
    r"nottinghamshire|hampshire|somerset|worcestershire|warwickshire|glamorgan|durham|middlesex|leicestershire|derbyshire|gloucestershire|northamptonshire|the oval|lord's|old trafford|"
    r"trent bridge|edgbaston|headingley|\bscg\b|\bmcg\b|\bwaca\b|\bgabba\b|adelaide strikers|perth scorchers|sydney sixers|sydney thunder|melbourne stars|melbourne renegades|"
    r"hobart hurricanes|brisbane heat|ranji|black ?caps|proteas|baggy|arjuna award|men in blue|champions trophy|the ashes|"
    r"\bvs? (?:india|australia|england|pakistan|south africa|new zealand|sri lanka|bangladesh|west indies|zimbabwe|afghanistan|ireland)",
    re.I,
)
NOT_CRICKET = re.compile(r"\b(football(?:er)?|hockey|kabaddi|wrestl\w+|boxer|boxing|politician|minister of|mla\b|actor|actress|singer|film|badminton|tennis|basketball|rugby|athletics|olympic)\b", re.I)


def spellings(p, meta):
    """Ways this player's name is written, two words or more."""
    out = []
    for n in [*p["names"], *(meta.get(p["id"], {}).get("alias") or [])]:
        k = fold(n)
        if len(k.split()) >= 2 and len(k) >= 6 and k not in out:
            out.append(k)
    return out


def named_in(text: str, names) -> bool:
    t = f" {fold(text)} "
    return any(f" {n} " in t for n in names)


def candidates():
    """Every known file that some source ties to a player: {player id: {title: set of sources}}."""
    ps, meta, info = players(), load(CACHE / "meta.json", {}), files()
    hits, use = load(CACHE / "hits.json", {}), overrides()["use"]
    out = {p["id"]: OrderedDict() for p in ps}
    by_qid, by_cat, by_name = defaultdict(list), defaultdict(list), defaultdict(list)
    for p in ps:
        i = p["id"]
        for t in [*meta.get(i, {}).get("p18", []), *[ftitle(x) for x in p.get("images") or []]]:
            out[i].setdefault(t, set()).add("p18")
        for t in infobox_images(p.get("lead")):
            out[i].setdefault(t, set()).add("infobox")
        if p.get("qid"):
            by_qid[p["qid"]].append(i)
        for c in meta.get(i, {}).get("cats", []):
            by_cat[fold(c)].append(i)
        for n in spellings(p, meta):
            by_name[n].append(i)
        if use.get(i, {}).get("file"):
            out[i].setdefault(ftitle(use[i]["file"]), set()).add("eye")
    longest = max((len(n.split()) for n in by_name), default=2)
    for t, i in info.items():
        if i.get("missing"):
            continue
        for q in i.get("depicts", []):
            for pid in by_qid.get(q, []):
                out[pid].setdefault(t, set()).add("depicts")
        for c in i["cats"].split("|"):
            for pid in by_cat.get(fold(c), []):
                out[pid].setdefault(t, set()).add("category")
        for src, ids in hits.get(t, {}).items():
            for pid in ids:
                if pid in out:
                    out[pid].setdefault(t, set()).add(src)
        words = fold(f"{i['title']} | {i['name']} | {i['desc']} | {i['caption']}").split()
        seen = set()
        for n in range(2, longest + 1):
            for k in range(len(words) - n + 1):
                for pid in by_name.get(" ".join(words[k : k + n]), []):
                    if pid not in seen:
                        seen.add(pid)
                        out[pid].setdefault(t, set()).add("named")
    return ps, meta, info, out


def shortlist(p, cand, info, names, limit):
    """Free, plausible files for one player, best evidence first."""
    o = overrides()
    ban = {ftitle(x) for x in o["ban"].get(p["id"], [])}
    rows = []
    for t, src in cand.items():
        i = info.get(t)
        if not i or i.get("missing") or not is_free(i) or not i["mime"].startswith("image/") or "svg" in i["mime"] or "gif" in i["mime"]:
            continue
        if i["title"] in ban or t in ban or min(i["w"], i["h"]) < 100:
            continue
        text = f"{i['title']} . {i['name']} . {i['desc']} . {i['caption']}"
        in_title, in_text = named_in(i["title"], names), named_in(text, names)
        cricket = bool(CRICKET.search(text) or CRICKET.search(i["cats"]))
        trusted = bool(src & {"p18", "infobox", "eye"})
        if not trusted:
            if JUNK.search(re.sub(IMAGE_EXT, "", i["title"])):
                continue
            if not src & {"depicts", "category"}:  # only the name (or another wiki) links them
                if not in_text or not cricket or (NOT_CRICKET.search(text) and not re.search(r"cricketer", text, re.I)):
                    continue
        year = re.search(r"(20[012]\d)", i["date"]) or re.search(r"(20[012]\d)", i["title"])
        year = int(year.group(1)) if year else None
        s = 40 * ("eye" in src) + 24 * ("p18" in src) + 24 * ("infobox" in src) + 12 * ("depicts" in src) + 9 * ("category" in src)
        s += 14 if in_title else 5 if in_text else 0
        s += 9 * bool(re.search(r"crop", i["title"], re.I)) + 3 * (i["h"] > i["w"])
        s -= 9 * bool(re.search(r"\b(and|with|team|squad|group|versus|vs|v|players)\b", fold(i["title"])))
        s -= 7 * bool(re.search(r"\bbat(ting|s)\b|\bhelmet|\bdrives?\b|\bcrease\b|\bwicket", i["title"], re.I))
        s += (min(max(year - 2008, 0), 17) / 17 * 8) if year else 0
        rows.append({"score": s, "file": t, "src": sorted(src), "title": in_title, "text": in_text, "cricket": cricket, "trusted": trusted, "year": year})
    rows.sort(key=lambda r: -r["score"])
    seen, out = set(), []
    for r in rows:
        k = info[r["file"]]["sha1"]
        if k not in seen:
            seen.add(k)
            out.append(r)
    return out[:limit]


# ───────────────────────────────────────────────────────────────────── gather


def infobox_images(lead):
    """File names in the image fields of an English Wikipedia infobox."""
    out = []
    for m in re.finditer(r"\|\s*(?:image|image1|image2|photo)\s*=[ \t]*([^\n]+)", re.split(r"\n\}\}\s*\n", lead or "", maxsplit=1)[0], flags=re.I):
        v = re.sub(r"<!--.*?-->", "", m.group(1)).strip()
        g = re.search(r"(?:File|Image)\s*[:=]\s*([^|\]\}\n]+)", v, flags=re.I)
        v = (g.group(1) if g else v.split("|")[0]).strip()
        if IMAGE_EXT.search(v):
            out.append(ftitle(v))
    return out


def identities():
    """Wikidata entities: current P18, Commons category, other spellings, articles elsewhere."""
    f = CACHE / "meta.json"
    ps, meta = players(), load(f, {})
    old = [p["qid"] for p in ps if p.get("qid") and p["id"] not in overrides()["identity"]]
    new = [p["qid"] for p in ps if p.get("qid") and p["id"] in overrides()["identity"]]
    ent = {}
    for ids in chunks(old, 50) + chunks(new, 50):
        d = api("www.wikidata.org", action="wbgetentities", ids="|".join(ids), props="labels|aliases|descriptions|claims|sitelinks", languages="en|en-gb|en-in|hi|mul")
        ent.update(d.get("entities", {}))

    def claim(e, prop):
        cl = [c for c in e.get("claims", {}).get(prop, []) if c.get("rank") != "deprecated" and c["mainsnak"].get("datavalue")]
        cl.sort(key=lambda c: c["rank"] != "preferred")
        return [c["mainsnak"]["datavalue"]["value"] for c in cl]

    for p in ps:
        e = ent.get(p.get("qid") or "", {})
        sl = e.get("sitelinks", {})
        cats = [c for c in [p.get("category"), *claim(e, "P373")] if c]
        if sl.get("commonswiki", {}).get("title", "").startswith("Category:"):
            cats.append(sl["commonswiki"]["title"][9:])
        meta[p["id"]] = {
            "cats": list(dict.fromkeys([*cats, *meta.get(p["id"], {}).get("cats", [])])),
            "p18": [ftitle(t) for t in claim(e, "P18") if IMAGE_EXT.search(t)],
            "alias": [a["value"] for la in e.get("aliases", {}).values() for a in la if re.search(r"[A-Za-z]{2}", a["value"])],
            "desc": e.get("descriptions", {}).get("en", {}).get("value", ""),
            "links": {s[:-4].replace("_", "-") + ".wikipedia.org": x["title"] for s, x in sl.items() if s.endswith("wiki") and s not in ("commonswiki", "specieswiki", "metawiki", "wikidatawiki", "enwiki")},
        }
    save(f, meta)
    return ps, meta


def found(titles_by_player, src):
    """Remember that `src` returned these files for these players."""
    hits = load(CACHE / "hits.json", {})
    for pid, titles in titles_by_player.items():
        for t in titles:
            ids = hits.setdefault(t, {}).setdefault(src, [])
            if pid not in ids:
                ids.append(pid)
    save(CACHE / "hits.json", hits)


def search_files(q, limit=500, pages=1):
    out, off = [], 0
    for _ in range(pages):
        d = api(COMMONS, list="search", srnamespace=6, srlimit=limit, srsearch=q, srinfo="", srprop="", **({"sroffset": off} if off else {}))
        out += [ftitle(x["title"]) for x in d["query"]["search"] if IMAGE_EXT.search(x["title"])]
        off = d.get("continue", {}).get("sroffset")
        if not off:
            break
    return out


def interesting(titles):
    return [t for t in dict.fromkeys(titles) if not JUNK.search(re.sub(IMAGE_EXT, "", t))]


def without_photo():
    picks = load(CACHE / "picks.json", {})
    skip = overrides()["skip"]
    return [p for p in players() if p["id"] not in picks and p["id"] not in skip]


def pass_core(ps, meta):
    learn([t for p in ps for t in [*meta[p["id"]]["p18"], *[ftitle(x) for x in p.get("images") or []], *infobox_images(p.get("lead"))]], "core")


def pass_depicts(ps, meta):
    titles = []
    for part in chunks([p for p in ps if p.get("qid")], 40):
        titles += search_files("haswbstatement:" + "|".join("P180=" + p["qid"] for p in part), pages=4)
    learn(interesting(titles), "depicts")


def pass_category(ps, meta):
    # Categories Wikidata does not link are guessed by name and must prove themselves: linked
    # to this very player, or sitting among cricketers without a namesake in our list.
    guess = defaultdict(list)
    for p in ps:
        if not meta[p["id"]]["cats"]:
            for n in dict.fromkeys([p["full"], *p["names"][1:3], *meta[p["id"]]["alias"][:2]]):
                for c in (n, f"{n} (cricketer)"):
                    if not re.search(r"[|\[\]{}<>#]", c):
                        guess[c].append(p)
    more = 0
    for ts in chunks(guess, 50):
        d = api(COMMONS, prop="pageprops|categories", cllimit="max", titles="|".join("Category:" + t for t in ts))
        for pg in d.get("query", {}).get("pages", []):
            if pg.get("missing") or pg.get("invalid"):
                continue
            t, item = pg["title"][9:], pg.get("pageprops", {}).get("wikibase_item")
            among = any(re.search(r"cricket", c["title"], re.I) for c in pg.get("categories", []))
            for p in guess.get(t, []):
                if (item and item == p.get("qid")) or (among and len(guess[t]) == 1):
                    meta[p["id"]]["cats"].append(t)
                    more += 1
    save(CACHE / "meta.json", meta)
    log(f"  {more} categories found by name")
    titles = []
    for part in chunks(dict.fromkeys(c for p in ps for c in meta[p["id"]]["cats"] if '"' not in c), 30):
        titles += search_files('incategory:"' + "|".join(part) + '"', pages=4)
    learn(interesting(titles), "category")


def pass_name(ps, meta):
    """File titles that contain the player's full name, one light query per spelling, current
    players first. (Quoted phrases and ORs are the first thing Commons sheds when it is busy.)"""
    todo = without_photo()
    log(f"  {len(todo)} players still without a photo")
    for k, part in enumerate(chunks(todo, 40)):
        titles = []
        for p in part:
            names = [n for n in spellings(p, meta) if len(n.split()) <= 3]
            for n in names[: 3 if p["recent"] or p["m"] >= 50 else 1]:
                try:
                    hits = search_files(" ".join("intitle:" + w for w in n.split()), 60)
                    titles += [t for t in hits if named_in(t, [n])]
                except Exception as e:  # noqa: BLE001
                    log(f"  ! title search {n}: {e}")
        learn(interesting(titles), "name")
        log(f"  title search: {min((k + 1) * 40, len(todo))}/{len(todo)} players")


def pass_wikis(ps, meta):
    """Optional: one Wikipedia after the other, only for players still without a photo."""
    by_host = defaultdict(dict)
    for p in without_photo():
        for h, t in meta[p["id"]].get("links", {}).items():
            by_host[h][t] = p["id"]
    got = defaultdict(list)
    for h, m in sorted(by_host.items(), key=lambda x: -len(x[1])):
        for ts in chunks(m, 50):
            try:
                d = api(h, prop="pageimages", piprop="name", pilicense="any", pilimit=50, titles="|".join(ts))
            except Exception as e:  # noqa: BLE001
                log(f"  ! {h}: {e}")
                continue
            for pg in d.get("query", {}).get("pages", []):
                if pg.get("pageimage") and m.get(pg["title"]) and IMAGE_EXT.search(pg["pageimage"]):
                    got[m[pg["title"]]].append(ftitle(pg["pageimage"]))
    found(got, "otherwiki")
    learn(interesting(t for ts in got.values() for t in ts), "wikis")


PASSES = OrderedDict(core=pass_core, depicts=pass_depicts, category=pass_category, name=pass_name, wikis=pass_wikis)


def gather(only, limit):
    """Lookups in one thread, downloads in another: different hosts, different budgets."""
    import socket

    one = socket.socket()  # a second copy would double the request rate; the port frees itself on exit
    try:
        one.bind(("127.0.0.1", 47613))
    except OSError:
        return log("gather: already running")
    ps, meta = identities()
    busy = threading.Event()
    busy.set()

    def look():
        try:
            for name in only:
                log(f"gather: {name}")
                PASSES[name](ps, meta)
                log(f"gather: {name} done")
        except Exception as e:  # noqa: BLE001
            log(f"  ! pass stopped: {type(e).__name__} {e}")
        finally:
            busy.clear()

    def fetch(originals, batch):
        while True:
            looking = busy.is_set()
            if pull(limit, originals, batch) == 0:
                if not looking:
                    return
                time.sleep(20)

    ts = [threading.Thread(target=look), threading.Thread(target=fetch, args=(False, 30)), threading.Thread(target=fetch, args=(True, 3))]
    for t in ts:
        t.start()
    for t in ts:
        t.join()
    log("gather: done")


def on_disk_ids():
    return {f.name.split("-")[0] for f in (CACHE / "img").iterdir() if f.suffix != ".part"}


def wanted(limit):
    """What to download next: a usable photo for everybody first, then a choice of them."""
    ps, meta, info, cands = candidates()
    faces, bad, have = load(CACHE / "faces.json", {}), set(load(CACHE / "failed.json", [])), on_disk_ids()
    tiers = [[], [], []]
    for p in ps:
        rows = shortlist(p, cands[p["id"]], info, spellings(p, meta), limit)
        shas = [info[r["file"]]["sha1"] for r in rows]
        left = [info[r["file"]] for r, k in zip(rows, shas) if k not in faces and k not in bad and k[:16] not in have]
        if not left:
            continue
        waiting = sum(k not in faces and k[:16] in have for k in shas)
        done = [r for r, k in zip(rows, shas) if k in faces]
        best = max((v["q"] for v in (rate(r, info[r["file"]], faces[info[r["file"]]["sha1"]]) for r in done) if v), default=None)
        if best is None:
            tiers[1 if waiting else 0].append(left[0])
        elif best < 62:
            tiers[1].append(left[0])
        elif len(done) + waiting < (5 if p["recent"] or p["m"] >= 75 else 2):
            tiers[2].append(left[0])
    return list(OrderedDict((i["sha1"], i) for t in tiers for i in t).values()), [len(t) for t in tiers]


def pull(limit, originals, batch):
    """Download the next few files: standard thumbnails, or (slowly, on its own) originals."""
    info = {i["sha1"]: i for i in files().values() if not i.get("missing")}
    jobs = [(info[k], w) for k, w in load(CACHE / "needs.json", {}).items() if k in info and not on_disk(info[k], int(w / 1.3))]
    todo, n = wanted(limit)
    jobs += [(i, SCAN) for i in todo]
    bad = set(load(CACHE / "failed.json", []))
    jobs = [j for j in jobs if j[0]["sha1"] not in bad and ("/thumb/" not in rendition(*j)[0]) == originals][:batch]
    if jobs and not originals:
        log(f"  files wanted: {n[0]} for players without a photo, {n[1]} for weak ones, {n[2]} for choice")
    for i, w in jobs:
        try:
            ok = download(i, w)
        except Exception as e:  # noqa: BLE001
            log(f"  ! {i['title'][:70]}: {type(e).__name__} {e}")
            ok = None
        if not ok:
            with _files_lock:
                save(CACHE / "failed.json", [*load(CACHE / "failed.json", []), i["sha1"]])
    return len(jobs)


def scan_all(seconds):
    """Find faces in everything downloaded since last time, for at most `seconds`."""
    end, faces, new = time.time() + seconds, load(CACHE / "faces.json", {}), 0
    todo = OrderedDict()
    for i in files().values():
        if not i.get("missing") and i["sha1"] not in faces:
            todo[i["sha1"][:16]] = i["sha1"]
    for f in sorted((CACHE / "img").iterdir()):
        sha = todo.get(f.name.split("-")[0])
        if not sha or sha in faces or f.suffix == ".part":
            continue
        if time.time() > end:
            break
        try:
            faces[sha] = scan(f)
        except Exception as e:  # noqa: BLE001
            log(f"  ! cannot read {f.name}: {e}")
            faces[sha] = {"w": 1, "h": 1, "faces": []}
        new += 1
    save(CACHE / "faces.json", faces, None)
    log(f"scan: {new} new, {len(faces)} in all")


# ────────────────────────────────────────────────────────────────────── faces


def read(path: Path) -> Image.Image:
    """Upright sRGB picture."""
    im = Image.open(path)
    im = ImageOps.exif_transpose(im)
    icc = im.info.get("icc_profile")
    if icc and im.mode in ("RGB", "CMYK", "L"):
        try:
            import io

            im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile("sRGB"), outputMode="RGB")
        except (ImageCms.PyCMSError, OSError, ValueError):
            pass
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
        bg.alpha_composite(im)
        im = bg
    return im.convert("RGB")


def detector(side):
    import cv2

    if not MODEL.exists():
        MODEL.write_bytes(requests.get(MODEL_URL, headers={"User-Agent": UA}, timeout=60).content)
    if not hasattr(_tls, "yunet"):
        _tls.yunet = {}
    if side not in _tls.yunet:
        _tls.yunet[side] = cv2.FaceDetectorYN.create(str(MODEL), "", (side, side), 0.55, 0.3, 500)
    return _tls.yunet[side]


def scan(path: Path):
    """Faces in a picture at three sizes, merged. Boxes are shares of the picture's width and height."""
    import cv2  # only here: lookups and downloads stay small

    cv2.setNumThreads(2)
    im = cv2.cvtColor(np.asarray(read(path)), cv2.COLOR_RGB2BGR)
    h, w = im.shape[:2]
    grey = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    raw = []
    for side in (320, 640, 1280):
        s = side / max(h, w)
        if s > 1.6:
            continue
        small = cv2.resize(im, (min(side, round(w * s)), min(side, round(h * s))), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
        square = np.zeros((side, side, 3), np.uint8)
        square[: small.shape[0], : small.shape[1]] = small
        _, got = detector(side).detect(square)
        for r in got if got is not None else []:
            raw.append([float(v) / s for v in r[:14]] + [float(r[14])])
    raw.sort(key=lambda r: -r[14])
    keep = []
    for r in raw:
        x, y, fw, fh = r[:4]
        if fh < 10 or fw < 8:
            continue
        for k in keep:
            ix = max(0, min(x + fw, k[0] + k[2]) - max(x, k[0]))
            iy = max(0, min(y + fh, k[1] + k[3]) - max(y, k[1]))
            if ix * iy > 0.4 * min(fw * fh, k[2] * k[3]):
                break
        else:
            keep.append(r)
    out = []
    for r in keep:
        x, y, fw, fh = r[:4]
        x0, y0, x1, y1 = max(0, int(x)), max(0, int(y)), min(w, int(x + fw)), min(h, int(y + fh))
        if x1 - x0 < 8 or y1 - y0 < 8:
            continue
        patch = cv2.resize(grey[y0:y1, x0:x1], (120, 150), interpolation=cv2.INTER_AREA if fh > 150 else cv2.INTER_CUBIC)
        out.append({
            "box": [round(x / w, 5), round(y / h, 5), round(fw / w, 5), round(fh / h, 5)],
            "lm": [round(v / (w if k % 2 == 0 else h), 5) for k, v in enumerate(r[4:14])],
            "score": round(r[14], 3), "sharp": round(float(cv2.Laplacian(patch, cv2.CV_64F).var()), 1), "light": round(float(patch.mean()), 1),
        })
    return {"w": w, "h": h, "faces": out}


def pose(f, w, h):
    """(sideways turn, tilt in degrees) from the five landmarks; 0 is straight at the camera."""
    lm = f["lm"]
    rx, ry, lx, ly, nx = lm[0] * w, lm[1] * h, lm[2] * w, lm[3] * h, lm[4] * w
    gap = math.hypot(lx - rx, ly - ry) or 1.0
    turn = abs((nx - (rx + lx) / 2) / gap)
    narrow = max(0.0, 0.42 - gap / (f["box"][2] * w)) * 2
    return turn + narrow, abs(math.degrees(math.atan2(ly - ry, lx - rx)))


def main_face(fs, w, h):
    """The largest face, with a little weight for being central and clear."""
    best, second = None, 0.0
    ranked = sorted(fs, key=lambda f: -(f["box"][3] * h * (0.4 + 0.6 * f["score"]) * (1 - 0.3 * abs(f["box"][0] + f["box"][2] / 2 - 0.5))))
    if ranked:
        best = ranked[0]
        second = max((f["box"][3] * f["score"] for f in ranked[1:]), default=0.0) / (best["box"][3] * best["score"])
    return best, second


# ────────────────────────────────────────────────────────────────────── crops


def frame(f, w, h, tight=0.0):
    """Crop rectangle (x, y, width, height) in picture pixels for a face, plus the padding it needs.

    Ideal: face 38% of the frame, centred, eyes 39% from the top. When the picture has no room
    for that, tighten first, then slide, and only then ask for a strip of padding."""
    fx, fy, fw, fh = f["box"][0] * w, f["box"][1] * h, f["box"][2] * w, f["box"][3] * h
    eye = (f["lm"][1] + f["lm"][3]) / 2 * h
    eye = min(max(eye, fy + 0.25 * fh), fy + 0.55 * fh)
    cx = 0.65 * (fx + fw / 2) + 0.35 * (f["lm"][0] + f["lm"][2]) / 2 * w
    # Hair and caps reach above the detected box: this much must stay in the picture if it exists.
    crown = max(0.0, fy - 0.34 * fh)
    want = FACE + tight
    share, e, dx = _GRID
    ch = fh / share
    cw = ch * W / H
    x, y = cx - cw / 2 + dx * cw, eye - e * ch
    left, right, top, bottom = (np.maximum(0, v) for v in (-x / cw, (x + cw - w) / cw, -y / ch, (y + ch - h) / ch))
    cost = np.abs(share - want) * np.where(share > want, 22, 45) + np.abs(e - EYES) * 30 + np.abs(dx) * 32
    cost = cost + (left + right + top + 1.6 * bottom) * 130 + np.where((y > crown) & (y > 0), (y - crown) / ch * 60, 0)
    k = int(np.argmin(cost))
    return float(cost[k]), tuple(float(v[k]) for v in (x, y, cw, ch)), [float(v[k]) for v in (left, right, top, bottom)]


_GRID = tuple(g.ravel() for g in np.meshgrid(np.arange(0.34, 0.76, 0.01), np.arange(0.33, 0.475, 0.0125), np.array([0, -0.04, 0.04, -0.08, 0.08, -0.12, 0.12]), indexing="ij"))


def render(im: Image.Image, rect):
    """Cut the rectangle out (repeating edge pixels where it leaves the picture) and resize to 480x600."""
    x, y, cw, ch = rect
    l, t, r, b = math.floor(x), math.floor(y), math.ceil(x + cw), math.ceil(y + ch)
    pl, pt, pr, pb = max(0, -l), max(0, -t), max(0, r - im.width), max(0, b - im.height)
    part = im.crop((max(0, l), max(0, t), min(im.width, r), min(im.height, b)))
    if pl or pt or pr or pb:
        part = Image.fromarray(np.pad(np.asarray(part), ((pt, pb), (pl, pr), (0, 0)), mode="edge"))
    box = (x - l, y - t, x - l + cw, y - t + ch)
    return part.resize((W, H), Image.LANCZOS, box=box, reducing_gap=3.0)


def write(im: Image.Image, path: Path, quality, limit=46_000):
    path.parent.mkdir(parents=True, exist_ok=True)
    for q in (quality, quality - 4, quality - 8, quality - 12, quality - 16):
        tmp = path.with_suffix(".tmp")
        im.save(tmp, "WEBP", quality=q, method=6)
        if tmp.stat().st_size <= limit or q <= quality - 16:
            break
    for i in range(8):
        try:
            tmp.replace(path)
            return
        except PermissionError:
            time.sleep(0.15 * (i + 1))
    tmp.replace(path)


# ────────────────────────────────────────────────────────────────────── build


UNSURE: dict[str, float] = {}


def rate(r, i, s):
    """Score one shortlisted file by what the camera caught. None when it cannot be used."""
    w, h = s["w"], s["h"]
    f, second = main_face(s["faces"], w, h)
    if not f:
        return None
    px = f["box"][3] * i["h"]  # face height in the original
    cropped = bool(re.search(r"crop", i["title"], re.I))
    if px < 48 or f["score"] < 0.6:
        return None
    if second > 0.62:  # two people of the same size: somebody has to read the caption first ("use" + "at")
        if r["trusted"]:
            UNSURE.setdefault(i["title"], round(second, 2))
        return None
    turn, tilt = pose(f, w, h)
    cost, rect, over = frame(f, w, h)
    q = 30 * min(1.0, max(0.0, math.log(px / 55) / math.log(260 / 55)))
    q += 15 * (1 - min(1.0, turn / 0.65)) + 5 * (1 - min(1.0, tilt / 30))
    q += 9 * min(1.0, math.log10(max(f["sharp"], 1)) / 2.7) + 8 * (f["score"] - 0.6) / 0.4
    q -= min(14, cost * 0.7)
    q -= 10 * max(0.0, second - 0.45) / 0.55 * (0.5 if cropped else 1)
    q += 7 * ("p18" in r["src"]) + 6 * ("infobox" in r["src"]) + 3 * ("depicts" in r["src"]) + 4 * r["title"] + 4 * r["cricket"]
    q += (min(max(r["year"] - 2008, 0), 17) / 17 * 7) if r["year"] else 1.5
    q -= 6 * bool(re.search(r"\bbat(ting|s)\b|\bhelmet|\bdrives?\b|\bcrease\b", i["title"], re.I))
    q -= 6 if f["light"] < 45 else 0
    return {**r, "q": round(q, 1), "px": round(px), "second": round(second, 2), "turn": round(turn, 2), "over": round(sum(over), 3), "face": f}


def rank():
    """Usable files per player, best first."""
    ps, meta, info, cands = candidates()
    faces, out = load(CACHE / "faces.json", {}), {}
    for p in ps:
        rows = []
        for r in shortlist(p, cands[p["id"]], info, spellings(p, meta), 40):
            s = faces.get(info[r["file"]]["sha1"])
            v = rate(r, info[r["file"]], s) if s else None
            if v:
                rows.append(v)
        rows.sort(key=lambda r: -r["q"])
        out[p["id"]] = rows
    return ps, info, faces, out


def credit(i):
    author = i["artist"] or i["attribution"] or i["credit"] or "Unknown author"
    author = re.sub(r"\s*\(\s*talk\s*(?:[·|•]\s*contribs?)?\s*\)", "", author, flags=re.I)
    title = re.sub(IMAGE_EXT, "", i["title"])
    url = i["licenseUrl"]
    if url and url.startswith("//"):
        url = "https:" + url
    return {"title": title, "author": author[:160], "license": i["license"], "licenseUrl": url, "source": i["page"]}


NEEDS: dict[str, int] = {}  # file -> width a sharp crop asks for


def cut(i, spec, s):
    """Portrait for one player from file `i`; returns (image, facts about the crop)."""
    ow, oh = i["w"], i["h"]
    if spec.get("crop"):  # [left, top, width] as shares of the picture's width, height, width
        l, t, cw = spec["crop"]
        rect = (l * ow, t * oh, cw * ow, cw * ow * H / W)
        need, over = 1.0, [0]
    else:
        fs = s["faces"]
        if spec.get("at"):  # a point inside the wanted face
            ax, ay = spec["at"]
            fs = sorted(fs, key=lambda f: math.hypot((f["box"][0] + f["box"][2] / 2 - ax) * ow, (f["box"][1] + f["box"][3] / 2 - ay) * oh))
            f = fs[0]
        else:
            f, _ = main_face(fs, s["w"], s["h"])
        _, rect, over = frame(f, ow, oh, spec.get("tight", 0.0))
    # Rendition large enough that the crop is not blown up when more pixels exist
    want = min(ow, math.ceil(ow * W / rect[2]))
    path = on_disk(i, int(want / 1.3))
    if not path:
        with _files_lock:
            NEEDS[i["sha1"]] = want
        path = max((CACHE / "img").glob(f"{i['sha1'][:16]}-*"), key=lambda f: int(f.stem.rsplit("-", 1)[1]))
    im = read(path)
    k = im.width / ow
    ky = im.height / oh
    rect = (rect[0] * k, rect[1] * ky, rect[2] * k, rect[3] * ky)
    return render(im, rect), {"zoom": round(W / rect[2], 2), "over": round(sum(over), 3)}


def build(ids=None):
    ps, info, faces, ranked = rank()
    o, picks, credits = overrides(), {}, {}
    old = load(CACHE / "picks.json", {})
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "s").mkdir(exist_ok=True)

    def one(p):
        i = p["id"]
        if i in o["skip"]:
            return i, None
        u, rows = o["use"].get(i), ranked[i]
        if u and u.get("file"):
            t = ftitle(u["file"])
            f = info.get(t)
            if not f or f.get("missing") or not is_free(f):
                log(f"  ! {p['full']}: chosen file is unknown or not free: {t}")
                return i, None
            row = next((r for r in rows if r["file"] == t), {"file": t, "src": ["eye"], "q": 0, "px": 0, "second": 0, "turn": 0, "title": None, "text": None, "cricket": None, "year": None})
            spec = u
        elif rows:
            row, spec = rows[0], {}
        else:
            return i, None
        f = info[row["file"]]
        s = faces.get(f["sha1"])
        have = sorted(x.name for x in (CACHE / "img").glob(f"{f['sha1'][:16]}-*"))
        if not s or not have:
            NEEDS.setdefault(f["sha1"], min(SCAN, f["w"]))
            log(f"  {p['full']}: {f['title'][:60]} is not downloaded or scanned yet")
            return i, None
        key = hashlib.sha1(json.dumps([f["sha1"], have, spec, W, H, FACE, EYES, 7], sort_keys=True).encode()).hexdigest()
        out, small = OUT / f"{i}.webp", OUT / "s" / f"{i}.webp"
        if old.get(i, {}).get("key") == key and out.exists() and small.exists():
            geo = old[i]["geo"]
        else:
            im, geo = cut(f, spec, s)
            write(im, out, 80)
            write(im.resize((120, 150), Image.LANCZOS), small, 78)
        return i, {"key": key, "geo": geo, "file": row["file"], "src": row["src"], "q": row["q"], "px": row["px"], "second": row["second"], "turn": row["turn"], "alts": len(rows), "by": "eye" if u else "auto", "credit": credit(f)}

    with cf.ThreadPoolExecutor(3) as ex:
        jobs = {ex.submit(one, p): p for p in ps if not ids or p["id"] in ids}
        for j in cf.as_completed(jobs):
            try:
                i, r = j.result()
                if r:
                    credits[i] = r.pop("credit")
                    picks[i] = r
            except Exception as e:  # noqa: BLE001
                log(f"  ! {jobs[j]['full']}: {type(e).__name__} {e}")
    save(CACHE / "needs.json", {**load(CACHE / "needs.json", {}), **NEEDS})
    if ids:
        picks = {**old, **picks}
        credits = {**load(CREDITS, {}), **credits}
    else:
        for f in [*OUT.glob("*.webp"), *(OUT / "s").glob("*.webp")]:  # photos we no longer stand behind
            if f.stem not in picks:
                f.unlink()
    for t, second in UNSURE.items():
        if not any(ftitle(u.get("file", "")) == t for u in o["use"].values()):
            log(f"  several faces, needs a decision: {t} ({second})")
    order = [p["id"] for p in ps if p["id"] in picks]
    save(CACHE / "picks.json", {i: picks[i] for i in order})
    CREDITS.parent.mkdir(exist_ok=True)
    save(CREDITS, {i: credits[i] for i in order if i in credits})
    log(f"build: {len(picks)} portraits, {sum(f.stat().st_size for f in OUT.glob('*.webp')) / 1e6:.1f} MB + {sum(f.stat().st_size for f in (OUT / 's').glob('*.webp')) / 1e6:.1f} MB small")


# ───────────────────────────────────────────────────────────── checking by eye


def font(size):
    for f in ("arial.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def brief(src):
    """w Wikidata, i infobox, d depicts, c category, n named in title or text, o other wiki, e chosen by eye."""
    return "".join({"p18": "w", "infobox": "i", "otherwiki": "o"}.get(s, s[0]) for s in src)


def paste_grid(cells, path: Path, cols, tw, th, label=30):
    """cells: [(image, line 1, line 2)]"""
    rows = math.ceil(len(cells) / cols)
    sheet = Image.new("RGB", (cols * (tw + 6), rows * (th + label + 4)), "white")
    d, f1, f2 = ImageDraw.Draw(sheet), font(13), font(10)
    for n, (im, a, b) in enumerate(cells):
        x, y = (n % cols) * (tw + 6) + 3, (n // cols) * (th + label + 4) + 2
        if im:
            sheet.paste(im.resize((tw, th), Image.LANCZOS), (x, y))
        d.text((x, y + th + 1), a[: tw // 7 + 3], fill="black", font=f1)
        d.text((x, y + th + 16), b[: tw // 5 + 2], fill="#666", font=f2)
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path, quality=88)


def sheets(only=None):
    """Every finished portrait, 8x6 per sheet, with the evidence in a text file next to it."""
    ps, picks, info = players(), load(CACHE / "picks.json", {}), files()
    for f in (CACHE / "sheets").glob("photos-*"):
        f.unlink()
    todo = [p for p in ps if p["id"] in picks and (not only or p["id"] in only)]
    for n, part in enumerate(chunks(todo, 48), 1):
        cells, lines = [], []
        for k, p in enumerate(part, 1):
            r = picks[p["id"]]
            i = info[r["file"]]
            cells.append((Image.open(OUT / f"{p['id']}.webp"), f"{k} {p['full']}", f"{brief(r['src'])} {r['px']}px x{r['geo']['zoom']} alt{r['alts']}{' EYE' if r['by'] == 'eye' else ''}"))
            lines.append(f"{k:2} {p['id']} {p['full']} [{p['m']} m, {p['first']}-{p['last']}] {'/'.join(r['src'])} px{r['px']} 2nd{r['second']} alts{r['alts']} | {i['title']} | {i['date'][:30]} | {i['desc'][:260]}")
        paste_grid(cells, CACHE / "sheets" / f"photos-{n:02}.jpg", 8, 150, 188)
        (CACHE / "sheets" / f"photos-{n:02}.txt").write_text("\n".join(lines), "utf-8")
    log(f"sheets: {math.ceil(len(todo) / 48)} for {len(todo)} portraits")


def choices(ids, name="choice", per=8):
    """The best few files for some players side by side, to pick from by eye."""
    ps, info, faces, ranked = rank()
    byid, picks = {p["id"]: p for p in ps}, load(CACHE / "picks.json", {})
    cells, lines = [], []
    for i in ids:
        rows = ranked[i][:per]
        for k in range(per):
            if k >= len(rows):
                cells.append((None, "", ""))
                continue
            f = info[rows[k]["file"]]
            try:
                im, geo = cut(f, {}, faces[f["sha1"]])
            except Exception as e:  # noqa: BLE001
                cells.append((None, "failed", str(e)[:20]))
                continue
            mark = "*" if picks.get(i, {}).get("file") == rows[k]["file"] else ""
            cells.append((im, f"{k}{mark} {byid[i]['full']}", f"{brief(rows[k]['src'])} {rows[k]['px']}px {f['date'][:4]}"))
            lines.append(f"{byid[i]['full']} {i} #{k}{mark} q{rows[k]['q']} {'/'.join(rows[k]['src'])} px{rows[k]['px']} 2nd{rows[k]['second']} turn{rows[k]['turn']} {f['date'][:12]} | {f['title']} | {f['desc'][:160]}")
    for n, part in enumerate(chunks(cells, per * 6), 1):
        paste_grid(part, CACHE / "sheets" / f"{name}-{n:02}.jpg", per, 150, 188)
    (CACHE / "sheets" / f"{name}.txt").write_text("\n".join(lines), "utf-8")
    log(f"choices: {math.ceil(len(cells) / (per * 6))} sheets for {len(ids)} players")


# ───────────────────────────────────────────────────────────────────── report


def report():
    ps, picks, o = players(), load(CACHE / "picks.json", {}), overrides()
    have = [p for p in ps if p["id"] in picks and (OUT / f"{p['id']}.webp").exists()]
    recent = [p for p in ps if p["recent"]]
    order = ("p18", "infobox", "depicts", "category", "otherwiki", "named", "eye")
    src = Counter(next(s for s in order if s in picks[p["id"]]["src"]) for p in have)
    size = [(OUT / f"{p['id']}.webp").stat().st_size for p in have]
    print(f"photos {len(have)}/{len(ps)}   2024-2026: {sum(p['id'] in picks for p in recent)}/{len(recent)}")
    for m in (150, 100, 50, 25, 10):
        g = [p for p in ps if p["m"] >= m]
        print(f"  {m}+ matches: {sum(p['id'] in picks for p in g)}/{len(g)}")
    print("best source per photo:", dict(src))
    print(f"size {sum(size) / 1e6:.1f} MB, median {sorted(size)[len(size) // 2] / 1000:.0f} KB, largest {max(size) / 1000:.0f} KB" if size else "")
    print("licences:", dict(Counter(c["license"] for c in load(CREDITS, {}).values()).most_common(12)))
    print("left out on purpose:", {next(p["full"] for p in ps if p["id"] == i): why for i, why in o["skip"].items()})
    for m, label in ((100, "100+ matches"), (50, "50-99 matches")):
        print(f"no photo, {label}:", ", ".join(f"{p['full']} ({p['m']})" for p in sorted(ps, key=lambda p: -p["m"]) if p["id"] not in picks and m <= p["m"] < (100 if m == 50 else 999)))
    print("no photo, 2024-2026:", ", ".join(p["full"] for p in recent if p["id"] not in picks))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("step", choices=["gather", "scan", "build", "sheets", "choices", "report"])
    ap.add_argument("ids", nargs="*", help="player ids (build, sheets, choices)")
    ap.add_argument("--only", default="core,depicts,category,name", help="gather passes, comma separated")
    ap.add_argument("--limit", type=int, default=12, help="gather: files to look at per player")
    ap.add_argument("--seconds", type=int, default=50, help="scan: stop after this long")
    ap.add_argument("--name", default="choice", help="choices: name of the sheet")
    a = ap.parse_args()
    if a.step == "gather":
        gather([x for x in a.only.split(",") if x], a.limit)
    elif a.step == "scan":
        scan_all(a.seconds)
    elif a.step == "build":
        build(set(a.ids))
    elif a.step == "sheets":
        sheets(set(a.ids))
    elif a.step == "choices":
        choices(a.ids, a.name)
    else:
        report()


if __name__ == "__main__":
    main()
