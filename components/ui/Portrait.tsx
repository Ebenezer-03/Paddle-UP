import { hash, makeRng } from "@/lib/rng";
import type { Player } from "@/lib/types";

/**
 * Stand-in for players with no freely licensed photo: a faceted, helmeted cricketer in his
 * country's colours. The face is behind the grille on purpose. We never invent a likeness.
 */
const KIT: Record<string, [shirt: string, trim: string]> = {
  IND: ["#1f6fd1", "#ff9f3d"],
  AUS: ["#e9b91b", "#0b6b3a"],
  ENG: ["#22367c", "#e2313a"],
  WI: ["#7b1535", "#f3b61f"],
  SA: ["#0f7a4b", "#f7c325"],
  NZ: ["#23272e", "#aab3bd"],
  SL: ["#16408f", "#f6b71c"],
  PAK: ["#0d6b3c", "#dfe9e2"],
  BAN: ["#0c7a4d", "#e0313b"],
  AFG: ["#1561b8", "#d62b36"],
  ZIM: ["#c8202f", "#f5cf2c"],
  NEP: ["#c02a3a", "#23479a"],
  NED: ["#e8731c", "#1b2f6b"],
};
const FIELD = ["#7f9b78", "#c09470", "#6f8ca3", "#83709c", "#bd9f57", "#5f9a98", "#a8736d"];

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// [points, base lightness]
const SHELL: [string, number][] = [
  ["240,96 168,122 200,190", 0.16],
  ["240,96 312,122 280,190", 0.02],
  ["240,96 200,190 280,190", 0.24],
  ["168,122 122,182 200,190", 0.05],
  ["312,122 358,182 280,190", -0.1],
  ["122,182 106,268 170,252", -0.04],
  ["122,182 200,190 170,252", 0.1],
  ["358,182 374,268 310,252", -0.24],
  ["358,182 280,190 310,252", -0.12],
  ["200,190 280,190 240,246", 0.14],
  ["200,190 170,252 240,246", 0.06],
  ["280,190 310,252 240,246", -0.06],
];
const PEAK: [string, number][] = [
  ["92,276 170,250 240,244 240,284", -0.12],
  ["388,276 310,250 240,244 240,284", -0.3],
  ["92,276 240,284 118,302", -0.4],
  ["388,276 240,284 362,302", -0.5],
];
const EARS: [string, number][] = [
  ["106,268 118,302 122,372 150,392 146,300", -0.16],
  ["374,268 362,302 358,372 330,392 334,300", -0.34],
];
const SHIRT: [string, number][] = [
  ["190,486 240,556 150,600 110,520", 0.08],
  ["290,486 240,556 330,600 370,520", -0.12],
  ["110,520 150,600 60,600", -0.02],
  ["110,520 60,600 20,600 48,548", 0.14],
  ["370,520 330,600 420,600", -0.2],
  ["370,520 420,600 460,600 432,548", -0.06],
  ["240,556 150,600 330,600", -0.05],
];

export function Portrait({ player, className, label }: { player: Pick<Player, "id" | "cc" | "short" | "name">; className?: string; label?: string }) {
  const rng = makeRng(hash(player.id, "portrait"));
  const [shirt, trim] = KIT[player.cc] ?? ["#4b5a70", "#c9cdd4"];
  const field = FIELD[Math.floor(rng() * FIELD.length)];
  const flip = rng() > 0.5;
  const tri = (list: [string, number][], base: string) => list.map(([p, k]) => <polygon key={p} points={p} fill={shade(base, k + (rng() - 0.5) * 0.08)} stroke={shade(base, k)} strokeWidth="1" strokeLinejoin="round" />);
  const initials = player.name.split(/\s+/).map((w) => w[0]).filter((c) => /\p{Lu}/u.test(c ?? "")).slice(0, 3).join("");
  return (
    <svg viewBox="0 0 480 600" className={className} preserveAspectRatio="xMidYMid slice" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      <rect width="480" height="600" fill={field} />
      <path d={flip ? "M0 0h300L90 600H0z" : "M480 0H180l210 600h90z"} fill="#fff" opacity=".09" />
      <path d={flip ? "M480 230v370H250z" : "M0 230v370h230z"} fill="#000" opacity=".08" />
      <g transform={flip ? "translate(480 0) scale(-1 1)" : undefined}>
        <polygon points="196,430 284,430 296,506 240,552 184,506" fill="#2a2734" />
        {tri(SHIRT, shirt)}
        <polygon points="190,486 178,500 240,574 240,552" fill={trim} />
        <polygon points="290,486 302,500 240,574 240,552" fill={shade(trim, -0.25)} />
        <polygon points="146,296 240,284 334,296 330,392 292,446 240,464 188,446 150,392" fill="#1d1a29" />
        <polygon points="146,296 240,284 240,464 188,446 150,392" fill="#282436" />
        <polygon points="176,330 240,322 240,404 206,416 180,384" fill="#332e45" />
        {tri(SHELL, shirt)}
        <polygon points="226,97 254,97 262,246 218,246" fill={trim} opacity=".9" />
        {tri(PEAK, shirt)}
        {tri(EARS, shirt)}
        <g fill="none" stroke="#c7ccd6" strokeWidth="6" strokeLinejoin="round">
          <path d="M134 334l106 14 106-14M136 366l104 16 104-16M146 398l94 20 94-20" />
          <path d="M240 330v92M188 326l6 82M292 326l-6 82" strokeWidth="4.500" stroke="#9aa1af" />
        </g>
      </g>
      <text x={flip ? 158 : 322} y="592" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="700" fontSize="34" fill={trim}>
        {initials}
      </text>
    </svg>
  );
}
