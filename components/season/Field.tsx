"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { makeRng } from "@/lib/rng";
import { TEAMS } from "@/lib/teams";
import type { SimMatch } from "@/lib/types";
import { prefersStill } from "./motion";
import { usePlayhead, usePlayheadFrame, type Playhead } from "./playhead";
import { BOWLER_END, fieldFor, ROPE, shotFor, STRIKER, type Shot, type Spot } from "./shots";
import { indexAt, type MatchSchedule } from "./timeline";

/** The camera looks down at an angle: depth is squeezed, height rises up the picture. */
const TILT = 0.76;
const VIEW = { w: 176, h: 136 };

// ───────────────────────────────────────────────────────── the ground, drawn once

const ring = (r: number, n: number, off = 0): Spot[] => Array.from({ length: n }, (_, i) => ({ x: Math.cos(((i + off) / n) * Math.PI * 2) * r, y: Math.sin(((i + off) / n) * Math.PI * 2) * r * TILT }));
const pts = (...s: Spot[]) => s.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

const Ground = memo(function Ground() {
  const { stands, crowd, grass } = useMemo(() => {
    const rng = makeRng(20260412);
    const N = 36;
    const rings = [78, 92, 112, 190].map((r, k) => ring(r, N, k % 2 ? 0.5 : 0));
    const tones = [["#2a2356", "#241e4c", "#312963"], ["#1d183f", "#221c49", "#191437"], ["#130f2b", "#161232", "#110d26"]];
    const stands = rings.slice(0, -1).flatMap((inner, k) => {
      const outer = rings[k + 1];
      return inner.flatMap((p, i) => {
        const q = inner[(i + 1) % N];
        const o = outer[(i + (k % 2 ? 1 : 0)) % N];
        const o2 = outer[(i + (k % 2 ? 2 : 1)) % N];
        const tone = () => tones[k][Math.floor(rng() * 3)];
        return [{ d: pts(p, q, o), fill: tone() }, { d: pts(q, o, o2), fill: tone() }];
      });
    });
    const shirts = ["#6f63b8", "#8d82d0", "#51468f", "#b9b1ea", "#453b80"];
    const crowd = Array.from({ length: 520 }, () => {
      const a = rng() * Math.PI * 2;
      const r = 80 + rng() * 29;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r * TILT, fill: shirts[Math.floor(rng() * shirts.length)] };
    });
    const G = 28;
    const mid = ring(40, G, 0.5);
    const out = ring(77, G);
    const centre = { x: 0, y: 0 };
    const grass = mid.flatMap((p, i) => {
      const q = mid[(i + 1) % G];
      const o = out[(i + 1) % G];
      const shade = () => (rng() - 0.5) * 0.16;
      return [{ d: pts(centre, p, q), k: shade() }, { d: pts(p, q, o), k: shade() }, { d: pts(p, out[i], o), k: shade() }];
    });
    return { stands, crowd, grass };
  }, []);
  return (
    <svg viewBox={`${-VIEW.w / 2} ${-VIEW.h / 2} ${VIEW.w} ${VIEW.h}`} className="absolute inset-0 size-full overflow-visible" aria-hidden focusable="false">
      <defs>
        <clipPath id="rope-clip"><ellipse rx={77} ry={77 * TILT} /></clipPath>
      </defs>
      {stands.map((s) => <polygon key={s.d} points={s.d} fill={s.fill} stroke={s.fill} strokeWidth=".3" />)}
      {crowd.map((c, i) => <rect key={i} x={c.x} y={c.y} width="1.1" height="1.1" fill={c.fill} />)}
      <g clipPath="url(#rope-clip)">
        <rect x="-80" y="-62" width="160" height="124" fill="#7c9d72" />
        {Array.from({ length: 8 }, (_, i) => <rect key={i} x={-80 + i * 20} y="-62" width="10" height="124" fill="#87a97c" />)}
        {grass.map((g) => <polygon key={g.d} points={g.d} fill={g.k > 0 ? "#fff" : "#10231a"} opacity={Math.abs(g.k)} />)}
      </g>
      <ellipse rx={ROPE} ry={ROPE * TILT} fill="none" stroke="#fff" strokeWidth=".9" />
      <ellipse rx={29} ry={29 * TILT} fill="none" stroke="#fff" strokeWidth=".35" strokeDasharray="1.6 1.6" opacity=".7" />
      <path d={`M-2 ${-11.5 * TILT}h4L2.500 ${11.5 * TILT}h-5z`} fill="#d9b98a" />
      <path d={`M0 ${-11.5 * TILT}h2L2.500 ${11.5 * TILT}H0z`} fill="#000" opacity=".07" />
      <path d={`M-3 ${-9 * TILT}h6M-3.300 ${9 * TILT}h6.600`} stroke="#fff" strokeWidth=".4" />
    </svg>
  );
});

// ─────────────────────────────────────────────────────────── fielders and flights

/** How long a quick ball stays on the grass as a trail. */
const TRAIL = 1500;
const QUICK = 420;

export function Field({ match, schedule, head, offset, className }: { match: SimMatch; schedule: MatchSchedule; head: Playhead; offset: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fielders move between balls, which is rare enough for React.
  const place = usePlayhead(head, (p) => {
    const t = p - offset;
    const inn = t >= schedule.chaseAt ? 1 : 0;
    const i = Math.max(0, indexAt(schedule.balls[inn], t));
    const e = match.innings[inn].events[i];
    return `${inn}:${e.over < 6 ? 0 : 1}:${fieldFor(e)[0].x > 0 ? "R" : "L"}:${i}`.split(":").slice(0, 3).join(":");
  });
  const [inn, ringed, hand] = place.split(":");
  const batting = match.innings[inn === "1" ? 1 : 0].team;
  const fielding = match.innings[inn === "1" ? 0 : 1].team;
  const field = useMemo(() => {
    const event = match.innings[inn === "1" ? 1 : 0].events.find((e) => (e.over < 6 ? "0" : "1") === ringed && (fieldFor(e)[0].x > 0 ? "R" : "L") === hand);
    return event ? fieldFor(event) : [];
  }, [match, inn, ringed, hand]);

  const shots = useMemo<[Shot[], Shot[]]>(() => [match.innings[0].events.map((_, i) => shotFor(match, 0, i)), match.innings[1].events.map((_, i) => shotFor(match, 1, i))], [match]);

  const draw = useCallback(
    (pos: number) => {
      const cv = canvas.current;
      const c = cv?.getContext("2d");
      if (!cv || !c || !size.w) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      const [w, h] = [Math.round(size.w * dpr), Math.round(size.h * dpr)];
      if (cv.width !== w || cv.height !== h) [cv.width, cv.height] = [w, h];
      const k = Math.min(w / VIEW.w, h / VIEW.h);
      c.setTransform(k, 0, 0, k, w / 2, h / 2);
      c.clearRect(-w / k, -h / k, (2 * w) / k, (2 * h) / k);
      const t = pos - offset;
      const n = t >= schedule.chaseAt ? 1 : 0;
      const at = schedule.balls[n];
      const last = indexAt(at, t);
      if (last < 0 || t >= schedule.resultAt) return;
      const glow = TEAMS[match.innings[n].team].glow;
      const still = prefersStill();
      for (let i = Math.max(0, last - 9); i <= last; i++) {
        const span = (at[i + 1] ?? (n ? schedule.resultAt : schedule.breakAt)) - at[i];
        // At real pace the bowler's delivery is part of the picture.
        const slow = span > 600;
        const flight = slow ? Math.min(span * 0.62, 1100) : QUICK;
        const p = still ? 1 : Math.min(1, (t - at[i]) / flight);
        const age = t - at[i] - flight;
        const fade = i === last && slow ? 1 : Math.max(0, 1 - Math.max(0, age) / TRAIL);
        if (fade > 0) drawBall(c, shots[n][i], slow ? p : 0.34 + p * 0.66, fade, glow, i === last);
      }
    },
    [match, schedule, offset, shots, size],
  );
  usePlayheadFrame(head, draw);

  return (
    <div ref={box} className={className}>
      <Ground />
      <svg viewBox={`${-VIEW.w / 2} ${-VIEW.h / 2} ${VIEW.w} ${VIEW.h}`} className="absolute inset-0 size-full overflow-visible" aria-hidden focusable="false">
        {[...field, { x: 0, y: STRIKER.y + 9 }, { x: 1.8, y: BOWLER_END.y - 4 }].map((s, i) => (
          <Man key={i} at={s} team={fielding} />
        ))}
        <Man at={{ x: -1.4, y: STRIKER.y }} team={batting} />
        <Man at={{ x: 3.4, y: BOWLER_END.y + 1 }} team={batting} />
      </svg>
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full" />
    </div>
  );
}

function Man({ at, team }: { at: Spot; team: SimMatch["home"] }) {
  const t = TEAMS[team];
  return (
    <g className="transition-transform duration-500" style={{ transform: `translate(${at.x}px, ${at.y * TILT}px)` }}>
      <ellipse cx=".7" cy=".9" rx="2.100" ry="1.200" fill="#000" opacity=".28" />
      <circle cy="-.5" r="1.750" fill={t.color} stroke="#fff" strokeWidth=".45" />
      <circle cy="-.9" r=".7" fill={t.ink} />
    </g>
  );
}

/** `p` runs 0 to 0.34 from the bowler's hand to the bat and on to 1 for the shot. */
function drawBall(c: CanvasRenderingContext2D, s: Shot, p: number, fade: number, glow: string, front: boolean) {
  const DELIVERY = 0.34;
  if (p < DELIVERY) {
    const q = p / DELIVERY;
    dot(c, 0, (BOWLER_END.y + (STRIKER.y - BOWLER_END.y) * q) * TILT - Math.abs(Math.cos(q * Math.PI * 1.3)) * 2, 1);
    return;
  }
  const q = (p - DELIVERY) / (1 - DELIVERY);
  const run = 1 - (1 - q) ** (s.air ? 1.5 : 2.4);
  const colour = s.kind === "out" ? "#ff6f7d" : s.kind === "four" || s.kind === "six" ? glow : "#ffffff";
  const big = s.kind === "four" || s.kind === "six" || s.kind === "out";
  const point = (u: number): [number, number, number] => {
    const x = STRIKER.x + (s.x - STRIKER.x) * u;
    const y = (STRIKER.y + (s.y - STRIKER.y) * u) * TILT;
    return [x, y, 4 * s.air * u * (1 - u) * 0.9];
  };
  const steps = s.air ? 18 : 1;
  if (s.air) {
    c.globalAlpha = fade * 0.22;
    c.strokeStyle = "#0b1a12";
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(STRIKER.x, STRIKER.y * TILT);
    const [sx, sy] = point(run);
    c.lineTo(sx, sy);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(STRIKER.x, STRIKER.y * TILT);
  for (let i = 1; i <= steps; i++) {
    const [x, y, z] = point((run * i) / steps);
    c.lineTo(x, y - z);
  }
  c.lineCap = "round";
  if (big) {
    c.globalAlpha = fade * 0.45;
    c.strokeStyle = "#0b1a12";
    c.lineWidth = 2.1;
    c.stroke();
  }
  c.globalAlpha = fade * (big ? 1 : 0.55);
  c.strokeStyle = colour;
  c.lineWidth = big ? 1.1 : 0.5;
  c.stroke();
  if (front) {
    const [x, y, z] = point(run);
    dot(c, x, y - z, 1 + z / 30);
  }
  c.globalAlpha = 1;
}

function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.globalAlpha = 1;
  c.fillStyle = "#fff";
  c.strokeStyle = "#1a1433";
  c.lineWidth = 0.35;
  c.beginPath();
  c.arc(x, y, r * 1.15, 0, Math.PI * 2);
  c.fill();
  c.stroke();
}
