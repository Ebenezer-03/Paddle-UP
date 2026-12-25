#!/usr/bin/env python3
"""
Step 2b - published headshots for the players 2-photos.py found no free photograph of.

    python -I scripts/data/2-headshots.py            build everything that is missing
    python -I scripts/data/2-headshots.py <id> ...   rebuild these players

scripts/data/headshots.json says which file shows whom. Every entry was matched on an id or on the
name printed next to the picture at its source, never on what somebody looks like. These pictures
are NOT freely licensed: they belong to the publisher named in `credit`, and data/credits.json
says so. Run this after 2-photos.py, which clears out every portrait it did not make itself.

Cut-outs are laid on a plain studio backdrop; nothing about the person is retouched.

Needs: requests, numpy, pillow, opencv-python(-headless) 4.8 or newer.
Cache: .cache/ipl/headshots/<id>
"""
from __future__ import annotations

import importlib.util
import io
import json
import sys
from pathlib import Path

import numpy as np
import requests
from PIL import Image

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("photos", HERE / "2-photos.py")
photos = importlib.util.module_from_spec(spec)
spec.loader.exec_module(photos)

ROOT, OUT, CREDITS, W, H = photos.ROOT, photos.OUT, photos.CREDITS, photos.W, photos.H
CACHE = ROOT / ".cache" / "ipl" / "headshots"
PLAYERS = ROOT / "data" / "players.json"
SIDE = 640  # the detector looks at a square this big


def fetch(pid: str, url: str) -> Image.Image:
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / pid
    if not path.exists():
        r = requests.get(url, headers={"User-Agent": photos.UA}, timeout=60)
        r.raise_for_status()
        path.write_bytes(r.content)
    im = Image.open(io.BytesIO(path.read_bytes()))
    return im.convert("RGBA")


def backdrop(w: int, h: int) -> Image.Image:
    """Soft grey paper, lit from behind the head."""
    y, x = np.mgrid[0:h, 0:w]
    d = np.clip(np.hypot((x / w - 0.5) * 0.9, y / h - 0.36) / 0.8, 0, 1)[..., None]
    rgb = np.array([233, 236, 242]) * (1 - d) + np.array([164, 173, 190]) * d
    return Image.fromarray(rgb.round().astype("uint8"), "RGB").convert("RGBA")


def face(im: Image.Image):
    """(x, y, w, h, eye line, middle) of the main face in picture pixels."""
    k = SIDE / max(im.size)
    small = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    page = Image.new("RGB", (SIDE, SIDE), (200, 205, 214))
    page.paste(small, (0, 0), small)
    _, found = photos.detector(SIDE).detect(np.asarray(page)[:, :, ::-1].copy())
    if found is None:
        return None
    f = max(found, key=lambda r: r[2] * r[3] * r[14]) / k
    return f[0], f[1], f[2], f[3], (f[5] + f[7]) / 2, 0.65 * (f[0] + f[2] / 2) + 0.35 * (f[4] + f[6]) / 2


def portrait(im: Image.Image, region=None) -> Image.Image | None:
    """The same framing as the photographs, tightened only as far as the foot of the picture asks.
    `region` (left, top, right, bottom as shares) says where to look when others are in the picture."""
    l, t, r, b = region or (0, 0, 1, 1)
    f = face(im.crop((round(l * im.width), round(t * im.height), round(r * im.width), round(b * im.height))))
    if f is None:
        return None
    _, _, _, fh, eye, mid = f
    eye, mid = eye + round(t * im.height), mid + round(l * im.width)
    best = None
    for share in np.arange(photos.FACE, 0.74, 0.01):
        for line in np.arange(photos.EYES, 0.5, 0.01):
            ch = fh / share
            foot = max(0.0, eye - line * ch + ch - im.height) / ch
            cost = foot * 200 + (share - photos.FACE) * 20 + (line - photos.EYES) * 30
            if best is None or cost < best[0]:
                best = (cost, ch, eye - line * ch)
    _, ch, y = best
    cw = ch * W / H
    x = mid - cw / 2
    if im.getextrema()[3][0] > 250:  # an ordinary photograph: stay inside it as far as possible
        cw = min(cw, im.width, im.height * W / H)
        ch = cw * H / W
        x, y = min(max(0, x), im.width - cw), min(max(0, y), im.height - ch)
    cut = im.transform((W * 2, H * 2), Image.Transform.EXTENT, (x, y, x + cw, y + ch), Image.Resampling.BICUBIC).resize((W, H), Image.LANCZOS)
    return Image.alpha_composite(backdrop(W, H), cut).convert("RGB")


def main():
    wanted = set(sys.argv[1:])
    shots = photos.load(HERE / "headshots.json", {})
    credits, players = photos.load(CREDITS, {}), photos.load(PLAYERS)
    free = {i for i, c in credits.items() if i not in shots}
    bad = []
    for pid, s in shots.items():
        out, small = OUT / f"{pid}.webp", OUT / "s" / f"{pid}.webp"
        if pid in free or (pid not in wanted if wanted else out.exists() and pid in credits):
            continue
        im = portrait(fetch(pid, s["image"]), s.get("region"))
        if im is None:
            bad.append(pid)
            continue
        photos.write(im, out, 80)
        photos.write(im.resize((120, 150), Image.LANCZOS), small, 78)
        credits[pid] = {"title": "Published headshot", "author": s["credit"], "license": "All rights reserved", "licenseUrl": None, "source": s["source"]}
    order = [p["id"] for p in players]
    photos.save(CREDITS, {i: credits[i] for i in order if i in credits})
    for p in players:
        p["photo"] = p["id"] in credits
    PLAYERS.write_text(json.dumps(players, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"{len(credits)} of {len(players)} players have a portrait")
    if bad:
        print("no face found:", ", ".join(bad))


if __name__ == "__main__":
    main()
