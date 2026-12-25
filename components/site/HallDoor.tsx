import { HallBackdrop } from "@/components/ui/HallBackdrop";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { art } from "./art";
import { DemoStage } from "./DemoStage";
import { JoinCode } from "./JoinCode";
import s from "./site.module.css";

/** Out of the daylight and into the auction hall: the same frame, after dark. */
export function HallDoor() {
  const hall = art("hall.webp");
  return (
    <section aria-labelledby="hall-title" className={cx(s.door, "relative mx-3 mt-28 sm:mx-5 sm:mt-44")}>
      <Icon name="gavel" size={26} className="absolute left-1/2 top-1.5 z-10 -translate-x-1/2 text-ink" />
      <div className="hall hero-frame relative isolate [contain:paint]">
        <HallBackdrop />
        {hall && (
          <picture>
            <img src={hall} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-10 size-full object-cover opacity-40" />
          </picture>
        )}
        <div className="mx-auto max-w-[92rem] px-3 pb-24 pt-24 sm:px-10 lg:pb-28 lg:pt-32">
          <div className="grid items-end gap-x-16 gap-y-10 px-2 sm:px-0 lg:grid-cols-[1.25fr_1fr]">
            <div>
            <h2 id="hall-title" className="text-[clamp(2.6rem,5vw,4.75rem)] leading-[0.96] tracking-[-0.02em]">
              Then the hall doors close
            </h2>
            <p className="mt-5 max-w-[38rem] text-lg text-haze">
              Ten tables, one hammer. Every bid resets the clock, so nothing is yours until the room goes quiet. The auction below is ten AI
              managers bidding for real, and you can take a table in the next one.
            </p>
            </div>
            <div className="max-w-[30rem] lg:justify-self-end">
              <JoinCode />
            </div>
          </div>
          <div className="mt-14">
            <DemoStage />
          </div>
        </div>
      </div>
    </section>
  );
}
