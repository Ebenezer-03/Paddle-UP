"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent, type RefObject } from "react";
import { Tabs } from "@/components/ui/Tabs";
import { TEAMS } from "@/lib/teams";
import type { BallEvent, SimMatch } from "@/lib/types";
import { useSeason } from "./context";
import { scoreText } from "./facts";
import { usePlayhead, usePlayheadFrame, type Playhead } from "./playhead";
import { indexAt, type MatchSchedule } from "./timeline";

/**
 * The side batting first is always the quiet line and the chase carries its team colour, because several
 * franchise colours cannot be told apart. Nothing beyond the ball being shown is ever drawn.
 */
const FIRST = "#a49fc9";

interface ChartProps {
  match: SimMatch;
  schedule: MatchSchedule;
  head: Playhead;
  offset: number;
}

function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, set] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => set({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** Last ball of each innings whose outcome is known, -1 before it starts. */
export function useKnown({ schedule, head, offset }: Omit<ChartProps, "match">): [number, number] {
  const a = usePlayhead(head, (p) => indexAt(schedule.known[0], p - offset));
  const b = usePlayhead(head, (p) => indexAt(schedule.known[1], p - offset));
  return [a, b];
}

/** Overs gone after a ball, for the x axis. */
const gone = (e: BallEvent) => e.over + Math.min(6, e.ball) / 6;

function perOver(events: BallEvent[], upTo: number): { runs: number; wickets: number }[] {
  const out: { runs: number; wickets: number }[] = [];
  for (let i = 0; i <= upTo; i++) {
    const e = events[i];
    const cell = (out[e.over] ??= { runs: 0, wickets: 0 });
    cell.runs += e.runs + e.extras;
    if (e.wicket) cell.wickets++;
  }
  return out;
}

const PAD = { l: 30, r: 8, t: 10, b: 20 };

export function Charts(props: ChartProps) {
  const [tab, setTab] = useState<"worm" | "overs" | "table">("worm");
  const known = useKnown(props);
  const [one, two] = props.match.innings;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Tabs label="Scoring" value={tab} onChange={setTab} items={[{ id: "worm", label: "Worm" }, { id: "overs", label: "Runs an over" }, { id: "table", label: "Over by over" }]} />
      <p className="mt-2 flex gap-5 text-sm">
        {[one, two].map((inn, i) => (
          <span key={i} className="flex items-center gap-2">
            <span aria-hidden className="h-[3px] w-5" style={{ background: i ? TEAMS[inn.team].glow : FIRST }} /> {TEAMS[inn.team].city}
          </span>
        ))}
      </p>
      <div className="mt-1 h-44 min-h-0 flex-1 lg:h-auto">
        {tab === "worm" ? <Worm {...props} known={known} /> : tab === "overs" ? <Overs match={props.match} known={known} /> : <OverTable match={props.match} known={known} />}
      </div>
    </div>
  );
}

function Worm({ match, schedule, head, offset, known }: ChartProps & { known: [number, number] }) {
  const box = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(box);
  const clip = useId();
  const reveal = useRef<(SVGRectElement | null)[]>([null, null]);
  const [hover, setHover] = useState<number | null>(null);
  const shown = match.innings.map((inn, i) => (known[i] >= 0 ? inn.events[known[i]].score : 0));
  // The scale only grows when a score needs it, so it never gives the total away.
  const top = Math.max(...shown) > 188 ? (Math.max(...shown) > 238 ? 320 : 250) : 200;
  const x = useCallback((o: number) => PAD.l + (o / 20) * (w - PAD.l - PAD.r), [w]);
  const y = useCallback((r: number) => h - PAD.b - (r / top) * (h - PAD.t - PAD.b), [h, top]);
  const paths = useMemo(() => match.innings.map((inn) => `M${x(0)} ${y(0)}${inn.events.map((e) => `L${x(gone(e)).toFixed(1)} ${y(e.score).toFixed(1)}`).join("")}`), [match, x, y]);
  const draw = useCallback(
    (pos: number) => {
      match.innings.forEach((inn, i) => {
        const at = indexAt(schedule.known[i], pos - offset);
        reveal.current[i]?.setAttribute("width", String(at < 0 ? 0 : x(gone(inn.events[at])) + 0.5));
      });
    },
    [match, schedule, offset, x],
  );
  usePlayheadFrame(head, draw);
  const at = (over: number, i: number) => {
    const end = match.innings[i].events.findLastIndex((e, k) => k <= known[i] && e.over < over);
    const current = known[i] >= 0 ? match.innings[i].events[known[i]] : null;
    return end >= 0 && current && gone(current) >= over - 0.999 ? match.innings[i].events[end] : null;
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.min(20, Math.max(1, Math.round(((e.clientX - r.left - PAD.l) / (w - PAD.l - PAD.r)) * 20))));
  };
  return (
    <div ref={box} className="relative size-full">
      {w > 0 && (
        <svg width={w} height={h} onPointerMove={move} onPointerLeave={() => setHover(null)} role="img" aria-label="Runs scored, ball by ball. The Over by over tab has the numbers." className="font-narrow block touch-pan-y text-xs">
          {match.innings.map((_, i) => (
            <clipPath key={i} id={`${clip}${i}`}><rect ref={(el) => { reveal.current[i] = el; }} x="0" y="0" height={h} width="0" /></clipPath>
          ))}
          <Grid w={w} x={x} y={y} ticks={top === 320 ? [0, 100, 200, 300] : [0, 50, 100, 150, 200, 250].filter((v) => v <= top)} h={h} />
          {hover !== null && <path d={`M${x(hover)} ${PAD.t}V${h - PAD.b}`} stroke="#a49fc9" strokeWidth="1" />}
          {match.innings.map((inn, i) => {
            const colour = i ? TEAMS[inn.team].glow : FIRST;
            return (
              <g key={i} clipPath={`url(#${clip}${i})`}>
                <path d={paths[i]} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                {inn.events.slice(0, known[i] + 1).filter((e) => e.wicket).map((e) => (
                  <circle key={e.wickets} cx={x(gone(e))} cy={y(e.score)} r="4" fill={colour} stroke="#15122c" strokeWidth="2" />
                ))}
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && <Readout x={x(hover)} w={w} title={`After ${hover} overs`} rows={match.innings.flatMap((inn, i) => { const e = at(hover, i); return e ? [{ colour: i ? TEAMS[inn.team].glow : FIRST, value: scoreText({ runs: e.score, wickets: e.wickets }), name: inn.team }] : []; })} />}
    </div>
  );
}

function Grid({ w, h, x, y, ticks }: { w: number; h: number; x: (o: number) => number; y: (r: number) => number; ticks: number[] }) {
  return (
    <g>
      {ticks.map((t) => (
        <g key={t}>
          <path d={`M${PAD.l} ${y(t)}H${w - PAD.r}`} stroke="#302a5c" strokeWidth="1" />
          <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fill="#a49fc9">{t}</text>
        </g>
      ))}
      {[5, 10, 15, 20].map((o) => (
        <text key={o} x={x(o)} y={h - 5} textAnchor={o === 20 ? "end" : "middle"} fill="#a49fc9">{o}{o === 20 && " overs"}</text>
      ))}
    </g>
  );
}

function Readout({ x, w, title, rows }: { x: number; w: number; title: string; rows: { colour: string; value: string; name: string }[] }) {
  return (
    <div className="font-narrow pointer-events-none absolute top-1 z-10 bg-raised px-3 py-2 text-sm cut-tr-8 cut-bl-8" style={x > w / 2 ? { right: w - x + 10 } : { left: x + 10 }}>
      <p className="text-haze">{title}</p>
      {rows.length ? rows.map((r) => (
        <p key={r.name} className="flex items-center gap-2"><span className="h-0.5 w-3" style={{ background: r.colour }} /><b className="font-semibold">{r.value}</b> <span className="text-haze">{r.name}</span></p>
      )) : <p>Not bowled yet</p>}
    </div>
  );
}

function Overs({ match, known }: { match: SimMatch; known: [number, number] }) {
  const box = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(box);
  const [hover, setHover] = useState<number | null>(null);
  const data = match.innings.map((inn, i) => perOver(inn.events, known[i]));
  const most = Math.max(24, ...data.flat().map((d) => d?.runs ?? 0));
  const x = (o: number) => PAD.l + (o / 20) * (w - PAD.l - PAD.r);
  const y = (r: number) => h - PAD.b - (r / most) * (h - PAD.t - PAD.b);
  const slot = (w - PAD.l - PAD.r) / 20;
  const bar = Math.max(3, Math.min(12, slot / 2 - 2));
  return (
    <div ref={box} className="relative size-full">
      {w > 0 && (
        <svg width={w} height={h} role="img" aria-label="Runs in each over. The Over by over tab has the numbers." className="font-narrow block text-xs" onPointerLeave={() => setHover(null)}>
          <Grid w={w} h={h} x={x} y={y} ticks={[0, 10, 20, 30].filter((v) => v <= most)} />
          {data.map((list, i) =>
            list.map((d, o) => {
              const cx = x(o) + slot / 2 + (i ? 1 : -1 - bar);
              const colour = i ? TEAMS[match.innings[i].team].glow : FIRST;
              const tall = y(0) - y(d.runs);
              return (
                <g key={`${i}-${o}`}>
                  {tall > 0 && <path d={`M${cx} ${y(0)}v${-Math.max(0, tall - 3)}q0-3 3-3h${bar - 6 > 0 ? bar - 6 : 0}q3 0 3 3v${Math.max(0, tall - 3)}z`} fill={colour} />}
                  {Array.from({ length: d.wickets }, (_, k) => <circle key={k} cx={cx + bar / 2} cy={y(d.runs) - 7 - k * 9} r="3.500" fill="#f4f2ff" />)}
                </g>
              );
            }),
          )}
          {Array.from({ length: 20 }, (_, o) => <rect key={o} x={x(o)} y={0} width={slot} height={h - PAD.b} fill="#fff" opacity={hover === o ? 0.06 : 0} onPointerEnter={() => setHover(o)} />)}
        </svg>
      )}
      {hover !== null && <Readout x={x(hover + 0.5)} w={w} title={`Over ${hover + 1}`} rows={data.flatMap((list, i) => (list[hover] ? [{ colour: i ? TEAMS[match.innings[i].team].glow : FIRST, value: `${list[hover].runs}${list[hover].wickets ? `, ${list[hover].wickets} out` : ""}`, name: match.innings[i].team }] : []))} />}
    </div>
  );
}

function OverTable({ match, known }: { match: SimMatch; known: [number, number] }) {
  const data = match.innings.map((inn, i) => perOver(inn.events, known[i]));
  const score = match.innings.map((_, i) => data[i].reduce<number[]>((sums, d) => [...sums, (sums.at(-1) ?? 0) + d.runs], []));
  return (
    <div className="scroll-quiet h-full overflow-y-auto" tabIndex={0} role="region" aria-label="Over by over">
      <table className="font-narrow w-full text-[0.95rem]">
        <thead className="sticky top-0 bg-panel text-sm text-haze">
          <tr>
            <th scope="col" className="py-1.5 text-left font-medium">Over</th>
            {match.innings.map((inn) => <th key={inn.team} scope="colgroup" colSpan={2} className="py-1.5 text-right font-medium">{inn.team} runs, total</th>)}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: Math.max(data[0].length, data[1].length) }, (_, o) => (
            <tr key={o} className="border-t border-line/60">
              <th scope="row" className="py-1 text-left font-normal text-haze">{o + 1}</th>
              {data.map((list, i) => [
                <td key={`${i}r`} className="text-right">{list[o] ? `${list[o].runs}${list[o].wickets ? ` (${list[o].wickets}w)` : ""}` : ""}</td>,
                <td key={`${i}t`} className="w-14 text-right font-semibold">{list[o] ? score[i][o] : ""}</td>,
              ])}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Who is winning, ball by ball. Above the middle line it is the side batting second. */
export function WinCurve({ match, schedule, head, offset }: ChartProps) {
  const { sim } = useSeason().book;
  const box = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(box);
  const clip = useId();
  const reveal = useRef<SVGRectElement>(null);
  const known = useKnown({ schedule, head, offset });
  const [one, two] = match.innings;
  const odds = useMemo(() => match.innings.map((inn, i) => inn.events.map((_, k) => sim.winChance(match, i as 0 | 1, k))), [match, sim]);
  const pad = 8;
  const x = useCallback((i: number, e: BallEvent) => ((i + gone(e) / 20) / 2) * w, [w]);
  const line = useMemo(() => {
    const y = (p: number) => pad + (1 - p) * (h - 2 * pad);
    return `M0 ${h / 2}${match.innings.flatMap((inn, i) => inn.events.map((e, k) => `L${x(i, e).toFixed(1)} ${y(odds[i][k]).toFixed(1)}`)).join("")}`;
  }, [match, odds, x, h]);
  const draw = useCallback(
    (pos: number) => {
      const t = pos - offset;
      const n = t >= schedule.chaseAt ? 1 : 0;
      const at = indexAt(schedule.known[n], t);
      reveal.current?.setAttribute("width", String(at < 0 ? (n * w) / 2 : x(n, match.innings[n].events[at])));
    },
    [match, schedule, offset, x, w],
  );
  usePlayheadFrame(head, draw);
  const n = known[1] >= 0 ? 1 : 0;
  const now = known[n] >= 0 ? odds[n][known[n]] : 0.5;
  const ahead = now >= 0.5 ? two : one;
  const share = Math.round(Math.max(now, 1 - now) * 100);
  const last = (n ? match.innings[1] : one).events[Math.max(0, known[n])];
  const endX = match.innings[1].events.at(-1);
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-display text-[0.95rem] font-semibold">Win chance</span>
        <span className="font-display text-lg font-bold">{TEAMS[ahead.team].name.replace(/^Royal Challengers /, "")} {share}%</span>
      </p>
      <div className="mt-1 flex gap-3">
        <div className="font-narrow flex w-9 flex-col justify-between text-sm text-haze"><span>{two.team}</span><span>{one.team}</span></div>
        <div ref={box} className="relative h-20 flex-1">
          {w > 0 && (
            <svg width={w} height={h} role="img" aria-label={`Win chance: ${ahead.team} ${share}%`} className="block">
              <defs>
                <clipPath id={clip}><rect ref={reveal} width="0" height={h} /></clipPath>
                <clipPath id={`${clip}t`}><rect width={w} height={h / 2} /></clipPath>
                <clipPath id={`${clip}b`}><rect y={h / 2} width={w} height={h / 2} /></clipPath>
              </defs>
              <path d={`M0 ${pad}H${w}M0 ${h - pad}H${w}`} stroke="#302a5c" />
              <path d={`M0 ${h / 2}H${w}`} stroke="#a49fc9" strokeWidth="1.500" strokeDasharray="6 4" opacity=".7" />
              <path d={`M${w / 2} ${pad}V${h - pad}`} stroke="#302a5c" />
              <g clipPath={`url(#${clip})`}>
                {[two, one].map((s, i) => (
                  <g key={s.team} clipPath={`url(#${clip}${i ? "b" : "t"})`}>
                    <path d={`${line}L${endX ? x(1, endX) : w} ${h / 2}Z`} fill={TEAMS[s.team].glow} opacity=".22" />
                  </g>
                ))}
                <path d={line} fill="none" stroke="#f4f2ff" strokeWidth="2" strokeLinejoin="round" />
              </g>
              {known[0] >= 0 && <circle cx={Math.min(w - 5, Math.max(5, x(n, last)))} cy={pad + (1 - now) * (h - 2 * pad)} r="4.500" fill="#f4f2ff" stroke="#15122c" strokeWidth="2" />}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
}
