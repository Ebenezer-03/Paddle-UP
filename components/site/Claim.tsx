import type { CSSProperties } from "react";
import s from "./site.module.css";

const LINE = "Sit at a franchise's table. Spend the purse against friends or AI managers. Then a ball-by-ball season decides who bought best.";

export function Claim() {
  const words = LINE.replace("'", "\u2019").split(" ");
  return (
    <section id="the-game" aria-label="What the game is" className={`${s.claim} px-4 pb-24 pt-28 sm:pb-36 sm:pt-40`}>
      <h2 className="mx-auto max-w-[70rem] text-center text-[clamp(2.35rem,6.3vw,6rem)] leading-[1] tracking-[-0.025em]">
        {words.map((w, i) => (
          <span key={i} className={s.word} style={{ "--i": i / (words.length - 1) } as CSSProperties}>
            {w}{" "}
          </span>
        ))}
      </h2>
    </section>
  );
}
