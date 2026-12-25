import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { LadderTry } from "@/components/site/LadderTry";
import { PageFrame, pageTitle } from "@/components/site/PageFrame";
import { pageMeta } from "@/components/site/seo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Trophy } from "@/components/site/StepFigure";
import { ButtonLink } from "@/components/ui/Button";
import { PaddleMark } from "@/components/ui/Crest";
import { Price } from "@/components/ui/Price";
import { cx } from "@/components/ui/cx";
import { FLOOR_PRICE, FORMATS } from "@/lib/auction/config";
import { climb } from "@/lib/auction/rules";
import type { TeamId } from "@/lib/types";

export const metadata: Metadata = pageMeta({
  title: "How to play",
  description: "The auction in two minutes: how a lot works, how the bid ladder climbs, what stops you bidding, how right to match works, and what happens once your squad is full.",
  path: "/how-to-play",
});

const RUNGS = Array.from({ length: 38 }, (_, i) => climb(FLOOR_PRICE, i));
const LADDER = [
  { step: 5, to: "up to ₹1 Cr" },
  { step: 10, to: "up to ₹2 Cr" },
  { step: 20, to: "up to ₹3 Cr" },
  { step: 25, to: "after that" },
];

/** The worked example for the purse, on Classic numbers. */
const PURSE = 600;
const SIGNED = 11;
const NEED = FORMATS.classic.config.minSquad;
const AFTER = NEED - SIGNED - 1;
const HELD = AFTER * FLOOR_PRICE;

function Part({ id, title, lead, children }: { id: string; title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mx-auto mt-24 max-w-[84rem] scroll-mt-8 px-4 sm:mt-36 sm:px-8">
      <h2 id={id} className="max-w-[15ch] scroll-mt-10 text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[0.95] tracking-[-0.02em]">
        {title}
      </h2>
      <p className="mt-5 max-w-[40rem] text-lg text-slate">{lead}</p>
      <div className="mt-10">{children}</div>
    </section>
  );
}

const CALL = [
  { width: "60%", label: "The floor is open", note: "Any table can bid. Every bid starts the clock again." },
  { width: "20%", label: "Going once", note: "40% of the clock is left." },
  { width: "20%", label: "Going twice", note: "20% is left. After this the hammer falls." },
];
const SHADES = ["bg-sky text-ink", "bg-sand text-ink", "bg-ember text-white"];

const RTM: { team: TeamId; who: string; says: ReactNode; does: string }[] = [
  { team: "RCB", who: "Bengaluru, the buyer", says: <Price lakh={800} />, does: "The hammer falls. They have bought a player who was with Mumbai last." },
  { team: "MI", who: "Mumbai, his old side", says: "Right to match", does: "They have 10 seconds to play a card, and they do." },
  { team: "RCB", who: "Bengaluru", says: <Price lakh={950} />, does: "The buyer gets one last raise, as high as they like." },
  { team: "MI", who: "Mumbai", says: "Matched", does: "They pay the new price and keep him. Had they let him go, the card would still be theirs." },
];

export default function HowToPlayPage() {
  return (
    <>
      <SiteHeader here="/how-to-play" />
      <main id="main">
        <PageFrame field="grass" seed="how-to-play" className="grid items-end gap-x-10 sm:pb-0 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="pb-20 sm:pb-28">
            <h1 className={pageTitle}>
              Two minutes, <br className="max-sm:hidden" />
              then bid
            </h1>
            <p className="mt-5 max-w-[34rem] text-lg sm:text-xl">
              You run one of ten franchises. Fill a squad from the auction without emptying your purse, then see how it does over a season.
            </p>
          </div>
          <div aria-hidden className="flex items-end gap-4 overflow-hidden max-lg:hidden">
            <PaddleMark team="KKR" size={250} className="-mb-10" />
            <PaddleMark team="CSK" size={390} className="-mb-14" />
            <PaddleMark team="LSG" size={290} className="-mb-16" />
          </div>
        </PageFrame>

        <Part id="lot" title="One player at a time" lead="Players come up in sets, the biggest names first. Each has a base price. The first paddle up takes it, and from then on the clock decides.">
          <ol className="flex flex-col gap-1 sm:flex-row">
            {CALL.map((c, i) => (
              <li key={c.label} className="sm:w-(--w)" style={{ "--w": c.width } as CSSProperties}>
                <p className={cx("flex h-16 items-center px-5 font-display text-xl font-bold sm:h-24", SHADES[i], i === 0 && "cut-bl-16", i === 2 && "cut-tr-16")}>{c.label}</p>
                <p className="max-w-[20rem] px-1 pb-4 pt-3 text-slate">{c.note}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-[40rem]">
            Putting your paddle down is not final. You can come back in until the hammer falls. Players nobody wanted return near the end, in a quicker round.
          </p>
        </Part>

        <Part id="bidding" title="The price climbs a ladder" lead="You never type a number. Each raise is the next rung, and the rungs get wider as the price goes up. There is one button, and it always offers the next one.">
          <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <LadderTry rungs={RUNGS} limit={23} />
            <div>
              <h3 className="text-2xl">How far each raise goes</h3>
              <dl className="mt-4 space-y-3">
                {LADDER.map((l) => (
                  <div key={l.step} className="grid grid-cols-[1fr_auto] items-center gap-4">
                    <dt className="order-2 w-28 text-slate">{l.to}</dt>
                    <dd className="flex h-11 items-center bg-mist pl-4 font-display text-xl font-bold cut-tr-10 cut-bl-10" style={{ width: `${34 + (l.step / 25) * 66}%` }}>
                      ₹{l.step} L
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-6 text-slate">
                Two paddles for the same price? The first to reach the auctioneer has it. The other pays nothing, and the button moves on to the next rung.
              </p>
            </div>
          </div>
        </Part>

        <Part
          id="limits"
          title="What can stop you"
          lead={`The auctioneer never lets you buy a side you cannot finish. ₹${FLOOR_PRICE} L is held back for every place you still have to fill, so your highest bid is always a little less than your purse.`}
        >
          <div className="max-w-[60rem]">
            <p className="font-display text-xl font-semibold">
              Say you have <Price lakh={PURSE} /> left and {SIGNED} players, and you need {NEED}
            </p>
            <div className="mt-4 flex gap-1 font-display font-bold">
              <p className="flex h-24 flex-col justify-center bg-ink px-5 text-white cut-bl-20" style={{ width: `${((PURSE - HELD) / PURSE) * 100}%` }}>
                <span className="font-sans text-[0.95rem] font-normal">Your highest bid</span>
                <Price lakh={PURSE - HELD} className="text-3xl" />
              </p>
              <p className="flex h-24 flex-1 flex-col justify-center bg-sand px-3 cut-tr-20 sm:px-5">
                <span className="font-sans text-[0.95rem] font-normal">Held</span>
                <Price lakh={HELD} className="text-xl sm:text-3xl" />
              </p>
            </div>
            <p className="mt-3 text-slate">
              This signing makes {SIGNED + 1}. The other {AFTER} places are {AFTER} times ₹{FLOOR_PRICE} L.
            </p>
          </div>
          <h3 className="mt-14 text-2xl">The limits in each format</h3>
          <div role="region" aria-label="Formats" tabIndex={0} className="scroll-quiet mt-3 max-w-[60rem] overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left">
              <thead>
                <tr className="border-b-2 border-ink">
                  {["Format", "Purse", "Squad", "Overseas", "Match cards", "Hammer"].map((h) => (
                    <th key={h} scope="col" className="py-2 pr-4 font-medium text-slate">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="nums font-display text-lg font-semibold">
                {Object.values(FORMATS).map(({ name, config: c }) => (
                  <tr key={name} className="border-b border-ghost">
                    <th scope="row" className="py-3.5 pr-4 text-2xl font-bold">
                      {name}
                    </th>
                    <td className="pr-4">
                      <Price lakh={c.purse} />
                    </td>
                    <td className="pr-4">
                      {c.minSquad} to {c.maxSquad}
                    </td>
                    <td className="pr-4">{c.maxOverseas} at most</td>
                    <td className="pr-4">{c.rtmCards || "None"}</td>
                    <td>{c.hammer} seconds</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-slate">Whoever hosts can change any of these.</p>
        </Part>

        <Part id="rtm" title="Right to match" lead="In Classic and Mega each table holds a card or two. It lets you keep a player who was yours last, even after someone else has bought him.">
          <ol className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {RTM.map((r, i) => (
              <li key={i} className={cx(i % 2 === 1 && "lg:translate-y-10")}>
                <div className="flex items-end gap-3">
                  <PaddleMark team={r.team} size={104} className="shrink-0" />
                  <p className="mb-9 flex min-h-14 flex-1 items-center bg-mist px-4 py-2 font-display text-xl font-bold leading-tight cut-tr-14 cut-bl-14">{r.says}</p>
                </div>
                <h3 className="mt-3 text-lg">{r.who}</h3>
                <p className="mt-1 text-slate">{r.does}</p>
              </li>
            ))}
          </ol>
        </Part>

        <Part id="season" title="Then the season is played" lead="When the last lot is gone, every manager names a side and the matches begin, ball by ball.">
          <div className="grid gap-x-16 gap-y-12 lg:grid-cols-2">
            <div>
              <h3 className="text-2xl">Name your XI</h3>
              <ul aria-hidden className="mt-5 grid max-w-[30rem] grid-cols-6 gap-1.5">
                {Array.from({ length: 12 }, (_, i) => (
                  <li key={i} className={cx("grid aspect-square place-items-center font-display text-xl font-bold cut-tr-10 cut-bl-10", i === 11 ? "bg-ember text-white" : i > 6 ? "bg-sand" : "bg-sky")}>
                    {i === 11 ? "IP" : i + 1}
                  </li>
                ))}
              </ul>
              <p className="mt-5 max-w-[32rem] text-slate">
                Eleven in batting order and an impact player, with a captain and a keeper. No more than four from overseas in the XI, and five bowling options across the twelve. Name
                who takes the new ball and who bowls at the death.
              </p>
              <p className="mt-3 max-w-[32rem] text-slate">
                IPL records decide what each choice is worth: where a man has batted, how he bowls in the last five overs, what he has done at the ground, and what his sides won when he was captain.
              </p>
            </div>
            <div>
              <h3 className="text-2xl">Win the play-offs</h3>
              <div className="mt-5 grid grid-cols-[1fr_1fr_auto] items-center gap-3 font-display font-bold">
                <div className="space-y-3">
                  <p className="bg-mist px-3 py-3 cut-bl-10 cut-tr-10">
                    Qualifier 1 <span className="block font-sans text-[0.95rem] font-normal text-slate">1st v 2nd</span>
                  </p>
                  <p className="bg-mist px-3 py-3 cut-bl-10 cut-tr-10">
                    Eliminator <span className="block font-sans text-[0.95rem] font-normal text-slate">3rd v 4th</span>
                  </p>
                </div>
                <p className="bg-mist px-3 py-3 cut-bl-10 cut-tr-10">
                  Qualifier 2 <span className="block font-sans text-[0.95rem] font-normal text-slate">Loser of the first, winner of the second</span>
                </p>
                <Trophy className="h-36 w-auto" />
              </div>
              <p className="mt-5 max-w-[34rem] text-slate">
                Ten sides play 14 league games each. Two points for a win, a Super Over if it is tied, net run rate if you finish level. With fewer sides the season is
                shorter, and with three or fewer the top two go straight to the final.
              </p>
            </div>
          </div>
          <div className="mt-16 flex flex-wrap items-center gap-3 border-t-2 border-ink pt-8">
            <p className="mr-auto font-display text-3xl font-bold">That is all of it</p>
            <ButtonLink href="/play" variant="ink" size="lg">
              Play solo
            </ButtonLink>
            <ButtonLink href="/play?mode=room" variant="line" size="lg">
              Play with friends
            </ButtonLink>
          </div>
        </Part>
      </main>
    </>
  );
}
