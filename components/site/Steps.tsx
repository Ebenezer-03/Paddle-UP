import Link from "next/link";
import { cx } from "@/components/ui/cx";
import { art } from "./art";
import { StepFigure } from "./StepFigure";
import s from "./site.module.css";

const STEPS = [
  {
    href: "/play",
    art: "franchise",
    title: "Take a franchise",
    line: "Pick one of ten tables. Friends or AI managers sit down at the rest.",
  },
  {
    href: "/how-to-play#bidding",
    art: "paddle",
    title: "Raise the paddle",
    line: "Open at the base price, climb the ladder, and know when to let him go.",
  },
  {
    href: "/how-to-play#season",
    art: "season",
    title: "Win the season",
    line: "Name your XI and follow every ball to the final.",
  },
] as const;

/** Three plates with a figure climbing out of each one. The middle plate runs the full height of its card. */
export function Steps() {
  return (
    <section aria-label="How a game goes" className="px-3 sm:px-5">
      <ol className="mx-auto grid max-w-[96rem] gap-x-6 gap-y-14 md:grid-cols-3 md:gap-x-4 xl:gap-x-6">
        {STEPS.map((step, i) => {
          const whole = i === 1;
          const picture = art(`card-${step.art}.webp`);
          return (
            <li key={step.href} className={cx(s.step, "group relative max-md:mx-auto max-md:w-full max-md:max-w-[27rem]")}>
              <div aria-hidden className={cx(whole ? s.plateFull : s.plate, "absolute inset-x-0 top-[calc(var(--pic)*0.3)] bg-mist", whole ? "bottom-0" : "h-[calc(var(--pic)*0.7)]")} />
              <div aria-hidden className="relative h-(--pic) overflow-hidden">
                <div className={cx(s.figure, "absolute inset-0")}>
                  {picture ? (
                    <picture>
                      <img src={picture} alt="" loading="lazy" decoding="async" className="size-full object-contain object-bottom" />
                    </picture>
                  ) : (
                    <StepFigure kind={step.art} />
                  )}
                </div>
                <div className={cx(s.notch, "absolute bottom-0 left-0 h-[5.25rem] w-[68%]", whole ? "bg-mist" : "bg-paper")} />
              </div>
              <div className={cx("relative -mt-[4.1rem] px-5 sm:px-6", whole ? "pb-14" : "pb-4")}>
                <h3 className="max-w-[9ch] text-[clamp(2rem,2.9vw,2.75rem)] leading-[0.98] tracking-[-0.015em]">
                  <Link href={step.href} className="after:absolute after:inset-0">
                    {step.title}
                  </Link>
                </h3>
                <p className="mt-3 max-w-[23rem] text-[1.05rem] text-slate">{step.line}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
