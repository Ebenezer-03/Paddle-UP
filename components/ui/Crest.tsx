import { TEAMS, franchise } from "@/lib/teams";
import type { DefunctTeamId, TeamId } from "@/lib/types";
import type { ReactNode } from "react";

/**
 * Original crests. Each one is a landmark or a craft of the franchise's city, cut from flat
 * facets: a lighthouse, an arch, a kite, a bridge. They deliberately borrow nothing from the
 * real franchise logos.
 */
const MOTIF: Record<TeamId, (ink: string, accent: string) => ReactNode> = {
  // Marina lighthouse and surf
  CSK: (i, a) => (
    <>
      <path d="M20 13 7 9v9zM28 13l13-4v9z" fill={a} />
      <path d="M20 9h8l1.500 6h-11zM21 16h6l2 17H19z" fill={i} />
      <path d="M22 5h4l2 4h-8z" fill={i} />
      <path d="M8 36l5.300 4 5.400-4 5.300 4 5.300-4 5.400 4 5.300-4v4.500L34.700 45l-5.400-4-5.300 4-5.300-4-5.400 4z" fill={a} />
    </>
  ),
  // India Gate
  DC: (i, a) => (
    <>
      <path d="M17 7h14l2 4H15z" fill={a} />
      <path d="M10 12h28v5H10z" fill={i} />
      <path d="M12 18h24v24h-6V30l-3-4.500h-6L18 30v12h-6z" fill={i} />
      <path d="M22 34h4v8h-4z" fill={a} />
    </>
  ),
  // Uttarayan kite
  GT: (i, a) => (
    <>
      <path d="M24 5v17H10z" fill={i} />
      <path d="M24 5v17h14z" fill={a} />
      <path d="M24 38V22H10z" fill={a} />
      <path d="M24 38V22h14z" fill={i} />
      <path d="M24 38l5 4-6 3 4 5" fill="none" stroke={i} strokeWidth="2.200" />
    </>
  ),
  // Howrah Bridge
  KKR: (i, a) => (
    <>
      <path d="M5 33 14 12l10 11 10-11 9 21" fill="none" stroke={i} strokeWidth="3" />
      <path d="M14 12v24M34 12v24M24 23v11M9.500 23v11M38.500 23v11M19 18v16M29 18v16" stroke={a} strokeWidth="2" />
      <path d="M4 33h40v4.500H4z" fill={i} />
    </>
  ),
  // Rumi Darwaza
  LSG: (i, a) => (
    <>
      <path d="M8 41V26l4-9 6-6 6-3 6 3 6 6 4 9v15h-8V29l-3-5-5-2-5 2-3 5v12z" fill={i} />
      <path d="M24 8v14M18 11l1 12M30 11l-1 12M12 17l5 9M36 17l-5 9" stroke={a} strokeWidth="2" />
      <path d="M21 32h6v9h-6z" fill={a} />
    </>
  ),
  // Sea Link
  MI: (i, a) => (
    <>
      <path d="M24 9 6 34M24 14 12 34M24 19l-6 15M24 9l18 25M24 14l12 20M24 19l6 15" stroke={a} strokeWidth="1.800" />
      <path d="M22.500 5h3l6 37h-4L24 20l-3.500 22h-4z" fill={i} />
      <path d="M4 33h40v4H4z" fill={i} />
    </>
  ),
  // Wheat
  PBKS: (i, a) => (
    <>
      <path d="M23 20h2v26h-2z" fill={a} />
      <path d="M24 4l4 6-4 6-4-6z" fill={i} />
      <path d="M22 18l-8-6 1 9 7 5zM26 18l8-6-1 9-7 5z" fill={i} />
      <path d="M22 28l-9-6 1 9 8 5zM26 28l9-6-1 9-8 5z" fill={i} />
      <path d="M22 38l-8-5 2 8 6 3zM26 38l8-5-2 8-6 3z" fill={a} />
    </>
  ),
  // Vidhana Soudha
  RCB: (i, a) => (
    <>
      <path d="M23 4h2v5h-2z" fill={a} />
      <path d="M15 19l2.500-6L24 9l6.500 4 2.500 6z" fill={i} />
      <path d="M8 20h32v4H8z" fill={a} />
      <path d="M10 25h4v12h-4zM17 25h4v12h-4zM27 25h4v12h-4zM34 25h4v12h-4z" fill={i} />
      <path d="M6 38h36v4H6z" fill={i} />
    </>
  ),
  // Hawa Mahal
  RR: (i, a) => (
    <>
      <path d="M21 15v-5l3-4 3 4v5z" fill={a} />
      <path d="M13 25v-5l3-4 3 4v5zM29 25v-5l3-4 3 4v5z" fill={i} />
      <path d="M21 25v-5l3-4 3 4v5z" fill={i} />
      <path d="M6 36v-6l3-4 3 4v6zM13.500 36v-6l3-4 3 4v6zM28.500 36v-6l3-4 3 4v6zM36 36v-6l3-4 3 4v6z" fill={i} />
      <path d="M21 36v-6l3-4 3 4v6z" fill={a} />
      <path d="M6 38h36v4H6z" fill={i} />
    </>
  ),
  // Charminar
  SRH: (i, a) => (
    <>
      <path d="M9 13l3-7 3 7zM33 13l3-7 3 7z" fill={a} />
      <path d="M9.500 14h5v28h-5zM33.500 14h5v28h-5z" fill={i} />
      <path d="M16 20h16v6H16z" fill={a} />
      <path d="M16 27h16v15h-3.500v-7L24 30l-4.500 5v7H16z" fill={i} />
    </>
  ),
};

const SHIELD = "M6 0h36l6 6v33L24 56 0 39V6z";

export function Crest({ team, size = 40, className, title }: { team: TeamId | DefunctTeamId; size?: number; className?: string; title?: string | false }) {
  const f = franchise(team);
  const live = team in TEAMS ? TEAMS[team as TeamId] : null;
  const name = title === undefined ? f.name : title;
  return (
    <svg viewBox="0 0 48 56" width={(size * 48) / 56} height={size} className={className} role={name ? "img" : undefined} aria-label={name || undefined} aria-hidden={name ? undefined : true} focusable="false">
      <path d={SHIELD} fill={f.color} />
      <path d="M24 0h18l6 6v33L24 56z" fill="#000" opacity=".12" />
      <path d="M6.800 2h34.400L46 6.800v31.200L24 53.600 2 38V6.800z" fill="none" stroke={live?.accent ?? f.ink} strokeOpacity=".55" strokeWidth="1.500" />
      {live ? (
        <g transform="translate(3.600 4) scale(.85)">{MOTIF[live.id](live.ink, live.accent)}</g>
      ) : (
        <text x="24" y="31" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="700" fontSize="15" fill={f.ink}>
          {f.id}
        </text>
      )}
    </svg>
  );
}

/** The team paddle: what a table raises. `up` tilts it into the air. */
export function PaddleMark({ team, size = 40, className }: { team: TeamId; size?: number; className?: string }) {
  const t = TEAMS[team];
  return (
    <svg viewBox="0 0 44 60" width={(size * 44) / 60} height={size} className={className} aria-hidden focusable="false">
      <path d="M18 38h8v18l-2 4h-4l-2-4z" fill="#8a5a33" />
      <path d="M22 38h4v18l-2 4h-2z" fill="#6e4524" />
      <path d="M7 1h30l6 6v26l-6 6H7l-6-6V7z" fill={t.color} />
      <path d="M22 1h15l6 6v26l-6 6H22z" fill="#000" opacity=".1" />
      <path d="M8.500 4h27L40 8.500v23L35.500 36h-27L4 31.500v-23z" fill="none" stroke={t.ink} strokeOpacity=".5" strokeWidth="1.500" />
      <text x="22" y="25.500" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="700" fontSize={t.id.length > 3 ? 12 : 15} fill={t.ink}>
        {t.id}
      </text>
    </svg>
  );
}
