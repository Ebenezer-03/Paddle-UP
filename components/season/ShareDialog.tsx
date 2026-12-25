"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Crest } from "@/components/ui/Crest";
import { Dialog } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/Toaster";
import { money, signed } from "@/lib/format";
import { player } from "@/lib/players";
import { TEAMS } from "@/lib/teams";
import type { TeamId } from "@/lib/types";
import type { SeasonBook } from "./book";
import { finishOf, finishText, scoreText } from "./facts";

export function shareText(book: SeasonBook, mine: TeamId | null): string {
  const { result } = book;
  const final = result.matches[result.matches.length - 1];
  const lines = [`${TEAMS[result.champion].name} won our Paddle Up season, beating ${TEAMS[result.runnerUp].name} ${final.margin} in the final.`];
  if (mine) {
    const row = result.table.find((r) => r.team === mine);
    lines.push(`I ran ${TEAMS[mine].name}: ${finishText(finishOf(book, mine)).toLowerCase()}, ${row?.w} wins from ${row?.p}.`);
  }
  const { bargain } = result.awards;
  if (bargain) lines.push(`Best bargain: ${player(bargain.id).name} at ${money(bargain.price)} for ${bargain.team}.`);
  return lines.join("\n");
}

const W = 1080;
const H = 1350;

/** next/font hides the family names behind variables. */
const family = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "sans-serif";

async function crestImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", "480");
  copy.setAttribute("height", "560");
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await img.decode();
  return img;
}

async function paint(cv: HTMLCanvasElement, book: SeasonBook, mine: TeamId | null, crests: HTMLElement) {
  const c = cv.getContext("2d");
  if (!c) return;
  const { result } = book;
  const champ = TEAMS[result.champion];
  const final = result.matches[result.matches.length - 1];
  const [stencil, display, sans] = [family("--ff-stencil"), `${family("--ff-chakra")}, ${family("--ff-chakra-ext")}`, `${family("--ff-saira")}, ${family("--ff-saira-ext")}`];
  await Promise.all([document.fonts.load(`100px ${stencil}`), document.fonts.load(`700 60px ${display}`, "₹A"), document.fonts.load(`500 30px ${sans}`)]);
  const images = new Map<string, HTMLImageElement>();
  await Promise.all([...crests.querySelectorAll<SVGSVGElement>("svg")].map(async (s, i) => images.set(book.teams[i], await crestImage(s))));

  c.fillStyle = "#0c0a1d";
  c.fillRect(0, 0, W, H);
  // A stage light in the champions' colour, cut in facets.
  const facets: [string, number, number[]][] = [[champ.color, 1, [0, 0, W, 0, W, 430, 640, 560, 0, 470]], ["#000000", 0.14, [540, 0, W, 0, W, 430, 640, 560]], ["#ffffff", 0.1, [0, 0, 330, 0, 120, 484, 0, 470]]];
  for (const [fill, alpha, p] of facets) {
    c.globalAlpha = alpha;
    c.fillStyle = fill;
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.fill();
  }
  c.globalAlpha = 1;
  const text = (s: string, x: number, y: number, font: string, fill: string, align: CanvasTextAlign = "left", max?: number) => {
    c.font = font;
    c.fillStyle = fill;
    c.textAlign = align;
    c.fillText(s, x, y, max);
  };
  c.font = `200px ${stencil}`;
  const size = Math.floor((200 * (W - 100)) / c.measureText("CHAMPIONS").width);
  text("CHAMPIONS", W / 2, 60 + size * 0.75, `${size}px ${stencil}`, champ.ink, "center");
  const badge = images.get(champ.id);
  if (badge) c.drawImage(badge, W / 2 - 129, 270, 258, 301);
  text(champ.name, W / 2, 650, `700 62px ${display}`, "#f4f2ff", "center", W - 100);
  text(`beat ${TEAMS[result.runnerUp].name} ${final.margin}`, W / 2, 702, `500 34px ${sans}`, "#a49fc9", "center", W - 100);
  text(final.innings.map((i) => `${i.team} ${scoreText(i)}`).join("   "), W / 2, 756, `700 38px ${display}`, "#f4f2ff", "center");

  const rows = result.table.slice(0, 6);
  if (mine && !rows.some((r) => r.team === mine)) rows[5] = result.table.find((r) => r.team === mine) ?? rows[5];
  rows.forEach((r, i) => {
    const y = 806 + i * 62;
    if (r.team === mine) {
      c.fillStyle = "#1e1a3d";
      c.fillRect(60, y, W - 120, 62);
      c.fillStyle = TEAMS[r.team].glow;
      c.fillRect(60, y, 6, 62);
    }
    c.fillStyle = "#302a5c";
    c.fillRect(60, y, W - 120, 2);
    text(String(result.table.indexOf(r) + 1), 112, y + 43, `700 32px ${display}`, "#a49fc9", "center");
    const img = images.get(r.team);
    if (img) c.drawImage(img, 146, y + 8, 41, 48);
    text(TEAMS[r.team].name, 208, y + 42, `700 30px ${display}`, "#f4f2ff", "left", 470);
    text(`${r.w} won`, 790, y + 42, `500 28px ${sans}`, "#a49fc9", "right");
    text(signed(r.nrr), 915, y + 42, `500 28px ${sans}`, "#a49fc9", "right");
    text(String(r.pts), 1000, y + 44, `700 36px ${display}`, "#f4f2ff", "right");
  });
  const best = result.awards.mvp[0];
  if (best) text(`Most valuable player: ${player(best.id).name}, ${best.team}`, 60, 1238, `500 30px ${sans}`, "#f4f2ff", "left", W - 120);
  const buy = result.awards.bargain;
  if (buy) text(`Best bargain: ${player(buy.id).name}, ${money(buy.price)}`, 60, 1284, `500 30px ${sans}`, "#ffc247", "left", 660);
  text("PADDLE UP", W - 60, 1290, `48px ${stencil}`, "#b0a0ff", "right");
}

/** Text to send, and a picture that is only saved when somebody asks for it. */
export function ShareDialog({ open, onClose, book, mine }: { open: boolean; onClose: () => void; book: SeasonBook; mine: TeamId | null }) {
  return (
    <Dialog open={open} onClose={onClose} title="Share the result">
      {open && <Share book={book} mine={mine} />}
    </Dialog>
  );
}

function Share({ book, mine }: { book: SeasonBook; mine: TeamId | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const crests = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"drawing" | "ready" | "failed">("drawing");
  const text = shareText(book, mine);
  useEffect(() => {
    let gone = false;
    if (!canvas.current || !crests.current) return;
    paint(canvas.current, book, mine, crests.current).then(
      () => !gone && setState("ready"),
      (e: unknown) => {
        console.error("The result card could not be drawn", e);
        if (!gone) setState("failed");
      },
    );
    return () => {
      gone = true;
    };
  }, [book, mine]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text}\n${location.origin}`);
      toast("Result copied.", "good");
    } catch {
      toast("Your browser would not copy that. Select the text instead.", "bad");
    }
  };
  const send = async () => {
    try {
      await navigator.share({ title: "Paddle Up", text, url: location.origin });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) await copy();
    }
  };
  const save = () =>
    canvas.current?.toBlob((blob) => {
      if (!blob) return toast("The picture could not be made.", "bad");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `paddle-up-${book.result.champion.toLowerCase()}-champions.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }, "image/png");
  return (
    <div className="grid gap-5 sm:grid-cols-[14rem_1fr]">
      <canvas ref={canvas} width={W} height={H} role="img" aria-label={`Result card: ${TEAMS[book.result.champion].name}, champions`} className="mx-auto h-auto w-full max-w-56 bg-hall cut-tl-12 cut-br-12" />
      <div>
        <p className="select-text whitespace-pre-line leading-snug">{text}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {typeof navigator.share === "function" && <Button icon="share" onClick={send}>Share</Button>}
          <Button variant="line" icon="copy" onClick={copy}>Copy text</Button>
          <Button variant="line" icon="download" disabled={state !== "ready"} onClick={save}>Save picture</Button>
        </div>
        {state === "failed" && <p className="mt-3 text-sm text-stop">The picture could not be drawn in this browser. The text still works.</p>}
      </div>
      <div ref={crests} hidden>{book.teams.map((t) => <Crest key={t} team={t} size={56} />)}</div>
    </div>
  );
}
