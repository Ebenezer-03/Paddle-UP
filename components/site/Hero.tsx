import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Wordmark } from "@/components/ui/Logo";
import { cx } from "@/components/ui/cx";
import { art } from "./art";
import { Facets } from "./Facets";
import { HeroStage } from "./HeroStage";
import s from "./site.module.css";

export function Hero() {
  const [wide, tall] = [art("hero.webp"), art("hero-tall.webp")];
  return (
    <section aria-labelledby="wordmark" className={cx(s.hero, "relative mx-3 mt-3 text-white sm:mx-5 sm:mt-5")}>
      <div className={cx(s.ground, "hero-frame absolute inset-0")}>
        {wide ? (
          <picture>
            {tall && <source media="(max-aspect-ratio: 4/5)" srcSet={tall} />}
            <img src={wide} alt="" fetchPriority="high" decoding="async" className="absolute inset-0 size-full object-cover" />
          </picture>
        ) : (
          <>
            <Facets field="sky" seed="hero" cols={11} rows={5} className="absolute inset-x-0 top-0 h-[64%] w-full" />
            <Facets field="sand" seed="stand" cols={13} rows={2} className="absolute inset-x-0 bottom-0 h-[37%] w-full" />
          </>
        )}
        <HeroStage />
        <div className={cx(s.shade, "absolute inset-0")} />
      </div>
      <div className="relative flex h-full flex-col items-center justify-center px-5 pb-16 pt-14 text-center">
        <h1 id="wordmark" className={s.wordmark}>
          <Wordmark className="block font-normal leading-[0.86] max-sm:whitespace-pre-line" />
        </h1>
        <p className="mt-6 max-w-[34rem] text-lg font-medium sm:text-xl">Buy a side at auction. Win a season with it.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/play" variant="paper" size="lg">
            Play solo
          </ButtonLink>
          <ButtonLink href="/play?mode=room" variant="ink" size="lg">
            Play with friends
          </ButtonLink>
        </div>
      </div>
      <a href="#the-game" className="absolute inset-x-0 bottom-0 mx-auto flex w-44 flex-col items-center gap-0.5 pb-2 font-display text-[0.95rem] font-semibold sm:pb-3">
        Scroll down
        <Icon name="chevron-down" size={18} />
      </a>
    </section>
  );
}
