import { Crest, PaddleMark } from "@/components/ui/Crest";
import type { TeamId } from "@/lib/types";

const FRONT: TeamId[] = ["MI", "KKR", "RCB"];
const BACK: TeamId[] = ["DC", "SRH", "GT", "RR"];

/** Four facets a side, lit from the left like everything else in this world. */
export function Trophy({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 260" className={className} aria-hidden focusable="false">
      <path d="M44 34H14v34l24 34 24 6v-16l-16-6-16-22V50h14z" fill="#c8862a" />
      <path d="M156 34h30v34l-24 34-24 6v-16l16-6 16-22V50h-14z" fill="#8f5a18" />
      <path d="M38 14h44l4 128-26-22z" fill="#ffd98a" />
      <path d="M82 14h36l-4 128H86z" fill="#f4b843" />
      <path d="M118 14h44l-22 106-26 22z" fill="#c8862a" />
      <path d="M38 14 60 4h80l22 10z" fill="#fff0c9" />
      <path d="M86 142h14v58H78z" fill="#f4b843" />
      <path d="M100 142h14l8 58h-22z" fill="#a86c1e" />
      <path d="M62 200h38v18H54z" fill="#ffd98a" />
      <path d="M100 200h38l8 18h-46z" fill="#c8862a" />
      <path d="M46 218h54v42H40z" fill="#2a313d" />
      <path d="M100 218h54l6 42h-60z" fill="#12161d" />
    </svg>
  );
}

/** What climbs out of a card until its rendered picture exists: the kit's own crests, paddle and a trophy. */
export function StepFigure({ kind }: { kind: "franchise" | "paddle" | "season" }) {
  if (kind === "paddle") return <PaddleMark team="CSK" size={360} className="absolute bottom-[-14%] left-[52%] h-[112%] w-auto -translate-x-1/2 rotate-[9deg]" />;
  if (kind === "season") return <Trophy className="absolute bottom-0 left-[68%] h-[96%] w-auto -translate-x-1/2" />;
  return (
    <div className="absolute inset-x-0 bottom-[29%] top-[2%]">
      {BACK.map((t, i) => (
        <span key={t} className="absolute inset-y-0 w-0" style={{ left: `${22 + i * 20}%` }}>
          <Crest team={t} title={false} size={120} className="absolute top-[2%] h-[52%] w-auto max-w-none -translate-x-1/2" />
        </span>
      ))}
      {FRONT.map((t, i) => (
        <span key={t} className="absolute inset-y-0 w-0" style={{ left: `${32 + i * 20}%` }}>
          <Crest team={t} title={false} size={160} className="absolute bottom-0 h-[66%] w-auto max-w-none -translate-x-1/2" />
        </span>
      ))}
    </div>
  );
}
