"use client";

import { Suspense, use, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { SquadTable } from "@/components/auction/SquadTable";
import { describe, headline } from "@/components/auction/lotText";
import { useClock } from "@/components/auction/useClock";
import { Button } from "@/components/ui/Button";
import { Crest } from "@/components/ui/Crest";
import { Segmented } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { PlayerPhoto } from "@/components/ui/PlayerPhoto";
import { Rating } from "@/components/ui/Rating";
import { Tabs } from "@/components/ui/Tabs";
import { toast } from "@/components/ui/Toaster";
import { cx } from "@/components/ui/cx";
import { money } from "@/lib/format";
import { player, ratings } from "@/lib/players";
import { canBowl } from "@/lib/sim/rules";
import { TEAMS } from "@/lib/teams";
import type { GameClient, GameState, Lineup, Signing, TeamId } from "@/lib/types";
import { Face, Frame } from "./bits";
import { joinWords } from "./facts";
import { Hall, HallBar, HallWait } from "./HallBar";
import { causeOf, EMPTY, moveTo, nameBowler, sameLineup, settleBowlers, swap, type Cause } from "./lineupEdit";
import { LineupRow } from "./LineupRow";
import { useGlide } from "./motion";
import { bowlText, captainText, RecordPanel, rowText } from "./Records";
import { loadSim, retrySim, type Sim } from "./sim";
import { useRowDrag } from "./useRowDrag";

/** Between the last hammer and the first ball: name your XI. */
export default function LineupScreen({ client }: { client: GameClient }) {
  const [, retry] = useState(0);
  const { state, team } = client;
  const auction = state?.auction;
  if (!state || !auction) return <HallWait title="Fetching your team sheet" />;
  if (!team || !auction.books[team]) return <Watching client={client} state={state} />;
  return (
    <Suspense fallback={<HallWait title="Fetching your team sheet" />}>
      <Selection
        client={client}
        state={state}
        team={team}
        squad={auction.books[team].squad}
        source={loadSim()}
        onRetry={() => {
          retrySim();
          retry((n) => n + 1);
        }}
      />
    </Suspense>
  );
}

const PLANS_BAT: { value: Lineup["bat"]; label: string; hint: string }[] = [
  { value: "anchor", label: "Anchor", hint: "Look after your wickets. Fewer fall, and fewer fours and sixes come." },
  { value: "balanced", label: "Balanced", hint: "Every batter plays their usual game." },
  { value: "attack", label: "Attack", hint: "Go for the boundary all innings. More fours and sixes, more wickets lost." },
];
const PLANS_BOWL: { value: Lineup["bowl"]; label: string; hint: string }[] = [
  { value: "contain", label: "Contain", hint: "Defend the boundary. Fewer fours and sixes given away, fewer wickets taken." },
  { value: "balanced", label: "Balanced", hint: "Every bowler bowls their usual overs." },
  { value: "strike", label: "Strike", hint: "Bowl for wickets. More of them, and more fours and sixes too." },
];

function Selection({ client, state, team, squad, source, onRetry }: { client: GameClient; state: GameState; team: TeamId; squad: Signing[]; source: Promise<Sim | null>; onRetry: () => void }) {
  const sim = use(source);
  return sim ? <Editor client={client} state={state} team={team} squad={squad} sim={sim} /> : <HallWait title="The team sheet did not load" retry={onRetry} />;
}

function Editor({ client, state, team, squad, sim }: { client: GameClient; state: GameState; team: TeamId; squad: Signing[]; sim: Sim }) {
  const { era, blind } = state.config;
  const ids = useMemo(() => squad.map((s) => s.player), [squad]);
  const settled = (l: Lineup) => settleBowlers(l, sim.suggestBowlers(l.impact ? [...l.xi, l.impact] : l.xi, l.keeper, era));
  const [lineup, putLineup] = useState<Lineup>(() => settled(state.lineups[team] ?? sim.autoLineup(ids, era)));
  const setLineup = (l: Lineup) => putLineup(settled(l));
  const [picked, setPicked] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const refocus = useRef<string | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const t = TEAMS[team];

  const handedIn = state.lineups[team];
  const saved = sameLineup(handedIn, lineup);
  const price = useMemo(() => new Map(squad.map((s) => [s.player, s.price])), [squad]);
  const problems = useMemo(() => sim.checkLineup(lineup, ids), [sim, lineup, ids]);
  const twelve = useMemo(() => (lineup.impact ? [...lineup.xi, lineup.impact] : lineup.xi), [lineup.xi, lineup.impact]);
  const power = useMemo(() => sim.strength(twelve, era), [sim, twelve, era]);
  const bench = ids.filter((id) => !twelve.includes(id)).sort((a, b) => (blind ? 0 : ratings(player(b), era).ovr - ratings(player(a), era).ovr) || (price.get(b) ?? 0) - (price.get(a) ?? 0));
  const by = (cause: Cause) => problems.filter((p) => causeOf(p) === cause);
  const overseas = lineup.xi.filter((id) => player(id).overseas).length;
  const name = (id: string) => (id === EMPTY ? "the empty impact place" : player(id).name);

  useGlide(board, [...lineup.xi, lineup.impact, ...bench].join());
  // Moving a node in the document drops its focus.
  useLayoutEffect(() => {
    if (refocus.current) board.current?.querySelector<HTMLElement>(`[data-pick="${refocus.current}"]`)?.focus({ preventScroll: true });
    refocus.current = null;
  }, [lineup]);

  const exchange = (a: string, b: string) => {
    const swapped = swap(lineup, a, b);
    const next = settled(swapped);
    setPicked(null);
    if (swapped === lineup) return setSaid("That place cannot be left empty.");
    setLineup(next);
    const extra = [next.captain !== lineup.captain && `${name(next.captain)} takes the armband`, next.keeper !== lineup.keeper && `${name(next.keeper)} takes the gloves`, String([next.newBall, next.death]) !== String([lineup.newBall, lineup.death]) && "the named bowlers have changed"].filter((x): x is string => !!x);
    setSaid(`${name(a)} and ${name(b)} change places. ${extra.length ? `${joinWords(extra)}.` : ""}`);
    if (extra.length) toast(`${joinWords(extra).replace(/^t/, "T")}.`);
  };
  const reorder = (id: string, to: number) => {
    const next = moveTo(lineup, id, to);
    if (next === lineup) return;
    setLineup(next);
    setSaid(`${name(id)} bats at ${next.xi.indexOf(id) + 1}.`);
  };
  const { drag, ghost, onPointerDown, wasDrag } = useRowDrag((id, over) => {
    const to = lineup.xi.indexOf(over);
    if (to >= 0 && lineup.xi.includes(id)) reorder(id, to);
    else exchange(id, over);
    setPicked(null);
  });

  const onClick = (e: MouseEvent) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-pick]")?.dataset.pick;
    if (!id || wasDrag()) return;
    if (!picked) {
      if (id === EMPTY) return setSaid("Pick a player from the bench, then this place.");
      setPicked(id);
      setSaid(`${name(id)} picked up. Choose who he swaps with${lineup.xi.includes(id) ? ", or press up and down to move him" : ""}.`);
    } else if (picked === id) {
      setPicked(null);
      setSaid(`${name(id)} put down.`);
    } else exchange(picked, id);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-pick]");
    if (e.key === "Escape" && picked) {
      setPicked(null);
      return setSaid("Put down.");
    }
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!el || !step) return;
    e.preventDefault();
    const id = el.dataset.pick ?? "";
    const at = lineup.xi.indexOf(id);
    if (picked === id && at >= 0) {
      refocus.current = id;
      return reorder(id, at + step);
    }
    const all = [...(board.current?.querySelectorAll<HTMLElement>("[data-pick]") ?? [])];
    all[all.indexOf(el) + step]?.focus();
  };

  const submit = async (start: boolean) => {
    setBusy(true);
    let result = saved ? ({ ok: true } as const) : await client.send({ type: "lineup", lineup });
    // Handing in the last side starts the season by itself; the host can also stop waiting.
    if (result.ok && start && client.mode === "room") {
      result = await client.send({ type: "begin-season" });
      if (!result.ok && result.error === "wrong-stage") result = { ok: true };
    } else if (result.ok && client.mode === "room") toast("Your XI is in. You can change it until the season starts.", "good");
    setBusy(false);
    if (!result.ok) toast(result.message, "bad");
  };

  const landing = (id: string): "above" | "below" | "swap" | null => {
    if (!drag || drag.over !== id) return null;
    const [from, to] = [lineup.xi.indexOf(drag.id), lineup.xi.indexOf(id)];
    return from >= 0 && to >= 0 ? (from < to ? "below" : "above") : "swap";
  };
  const row = (id: string, spot: number | null) => (
    <LineupRow
      key={id}
      id={id}
      spot={spot}
      era={era}
      blind={blind}
      note={blind || spot === null ? undefined : rowText(sim, id, spot)}
      price={price.get(id) ?? 0}
      captain={lineup.captain === id}
      keeper={lineup.keeper === id}
      picked={picked === id}
      inviting={picked !== null && picked !== id}
      landing={landing(id)}
      lifted={drag?.id === id}
      flagged={overseas > 4 && spot !== null}
    />
  );

  const shown = picked && picked !== EMPTY ? picked : lineup.captain;
  const others = state.seats.filter((s) => s.kind === "human");
  const waiting = others.filter((s) => s.team !== team && !s.autopilot && !state.lineups[s.team]);
  const solo = client.mode === "solo";

  return (
    <Hall>
      <HallBar title="Name your XI" note={<p className="truncate text-sm text-haze">{t.name}, {ids.length} players{state.lineupsEndAt !== null && <> · <Countdown client={client} end={state.lineupsEndAt} /></>}</p>}>
        {!solo && <Managers state={state} />}
      </HallBar>
      <main className="flex-1 px-3 pb-44 pt-1 sm:px-4 lg:pb-4">
        <Frame className="mx-auto max-w-[88rem] p-3 sm:p-6">
          <div ref={board} onClick={onClick} onKeyDown={onKeyDown} onPointerDown={onPointerDown} className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-6 lg:grid-cols-[13.5rem_minmax(0,1.15fr)_minmax(0,1fr)]">
            <Portrait id={shown} team={team} lineup={lineup} blind={blind} era={era} price={price.get(shown) ?? 0} onCaptain={() => setLineup({ ...lineup, captain: shown })} onKeeper={() => setLineup({ ...lineup, keeper: shown })}>
              {!blind && <RecordPanel sim={sim} id={shown} team={team} />}
            </Portrait>

            <section aria-labelledby="order">
              <div className="flex items-baseline justify-between gap-3 pb-2">
                <h2 id="order" className="text-xl">Batting order</h2>
                <p className={cx("font-narrow text-[0.95rem]", overseas > 4 ? "text-stop" : "text-haze")}>{overseas} of 4 overseas</p>
              </div>
              <Problems list={by("overseas")} />
              <ol className="divide-y divide-line/60 border-y border-line/60">{lineup.xi.map((id, i) => row(id, i + 1))}</ol>
              <h2 className="flex items-center gap-2 pb-2 pt-4 text-base">
                <Icon name="bolt" size={18} className="text-lilac" /> Impact player
                <span className="font-sans text-sm font-normal text-haze">comes on for the innings that suits him</span>
              </h2>
              <ul className="border-y border-line/60">
                {lineup.impact ? (
                  row(lineup.impact, null)
                ) : (
                  <li data-row={EMPTY}>
                    <button type="button" data-pick={EMPTY} className="h-12 w-full px-3 text-left text-haze">Nobody named. Pick from the bench, then tap here.</button>
                  </li>
                )}
              </ul>
              <Problems list={by("bowling")} />
              {!blind && (
                <details className="mt-4 border-y border-line/60 py-3 lg:hidden">
                  <summary className="cursor-pointer font-display font-semibold">{player(shown).name}: IPL record</summary>
                  <div className="pt-3"><RecordPanel sim={sim} id={shown} team={team} /></div>
                </details>
              )}
            </section>

            <div className="flex min-w-0 flex-col gap-6">
              <section aria-labelledby="bench">
                <h2 id="bench" className="pb-2 text-xl">
                  Bench <span className="font-sans text-sm font-normal text-haze">{bench.length ? "tap or drag to bring someone in" : "everybody is in"}</span>
                </h2>
                <ul className="scroll-quiet divide-y divide-line/60 border-y border-line/60 lg:max-h-[18.2rem] lg:overflow-y-auto">{bench.map((id) => row(id, null))}</ul>
              </section>
              <section aria-label="Leaders" className="grid grid-cols-2 items-start gap-3">
                <Choice label="Captain" value={lineup.captain} options={lineup.xi} onChange={(captain) => setLineup({ ...lineup, captain })} problems={by("captain")} note={blind ? undefined : captainText(sim, lineup.captain)} />
                <Choice label="Keeper" value={lineup.keeper} options={lineup.xi.filter((id) => player(id).keeper || id === lineup.keeper)} onChange={(keeper) => setLineup({ ...lineup, keeper })} problems={by("keeper")} />
              </section>
              {lineup.newBall && lineup.death && (
                <section aria-labelledby="bowlers">
                  <h2 id="bowlers" className="text-xl">Bowlers</h2>
                  <p className="pb-3 text-sm text-haze">Name them for the overs that decide matches. The captain shares out the rest.</p>
                  <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4">
                    {([["newBall", 0, "1st over", 0], ["newBall", 1, "2nd over", 0], ["death", 1, "17th and 19th overs", 2], ["death", 0, "18th and 20th overs", 2]] as const).map(([job, at, label, phase]) => {
                      const pair = lineup[job]!;
                      return (
                        <Choice
                          key={label}
                          label={label}
                          value={pair[at]}
                          options={twelve.filter((id) => id !== lineup.keeper && canBowl(player(id)))}
                          onChange={(id) => setLineup({ ...lineup, [job]: nameBowler(pair, at, id) })}
                          problems={[]}
                          note={blind ? undefined : bowlText(sim, pair[at], phase)}
                        />
                      );
                    })}
                  </div>
                </section>
              )}
              <section aria-label="Match plans" className="grid gap-4">
                <Segmented label="With the bat" value={lineup.bat} options={PLANS_BAT} onChange={(bat) => setLineup({ ...lineup, bat })} />
                <Segmented label="With the ball" value={lineup.bowl} options={PLANS_BOWL} onChange={(bowl) => setLineup({ ...lineup, bowl })} />
              </section>
            </div>
          </div>

          {/* Under the thumb on phones, along the foot of the sheet on a desk. */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 lg:static lg:mt-5 lg:bg-transparent lg:px-0 lg:pb-0 lg:pt-4">
            {picked && picked !== EMPTY ? (
              <div className="mb-2 flex items-center gap-2 lg:hidden">
                <p className="min-w-0 flex-1 truncate text-sm">
                  <b className="font-semibold">{player(picked).short}</b>: tap who he swaps with
                </p>
                <Button size="sm" variant="line" onClick={() => setPicked(null)}>Cancel</Button>
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <Power value={power} hidden={blind} />
              <div className="order-last min-w-0 basis-full lg:order-none lg:flex-1 lg:basis-0" role="status">
                {problems.length ? (
                  <p className="flex items-start gap-2 text-sm text-stop">
                    <Icon name="warning" size={17} className="mt-px shrink-0" />
                    <span>{problems[0]}{problems.length > 1 && ` And ${problems.length - 1} more.`}</span>
                  </p>
                ) : (
                  <p className="text-sm text-haze">
                    {solo ? "The season starts as soon as you hand this in." : waiting.length ? `Still picking: ${joinWords(waiting.map((s) => s.name))}. The season starts when everybody is in.` : saved ? "Everybody is in." : "Everybody else is in. Yours starts the season."}
                  </p>
                )}
              </div>
              <div className="ml-auto flex gap-2">
                {!solo && (
                  <Button variant={saved ? "line" : "violet"} icon={saved ? "check" : undefined} disabled={busy || saved || problems.length > 0} onClick={() => submit(false)}>
                    {saved ? "XI is in" : handedIn ? "Update my XI" : "Hand in my XI"}
                  </Button>
                )}
                {(solo || client.isHost) && (
                  <Button variant={solo || saved ? "violet" : "line"} iconEnd="arrow-right" disabled={busy || problems.length > 0} onClick={() => submit(true)}>
                    Start the season
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Frame>
      </main>
      <p className="sr-only" role="status">{said}</p>
      {drag && (
        <div ref={ghost} aria-hidden className="pointer-events-none fixed left-0 top-0 z-50 flex items-center gap-2.5 bg-violet py-1.5 pl-1.5 pr-4 text-white cut-tr-10 cut-bl-10">
          <Face id={drag.id} />
          <span className="font-medium">{player(drag.id).name}</span>
        </div>
      )}
    </Hall>
  );
}

function Portrait({ id, team, lineup, era, blind, price, onCaptain, onKeeper, children }: { id: string; team: TeamId; lineup: Lineup; era: GameState["config"]["era"]; blind: boolean; price: number; onCaptain: () => void; onKeeper: () => void; children: ReactNode }) {
  const p = player(id);
  const inXi = lineup.xi.includes(id);
  return (
    <aside aria-label="Selected player" className="hidden lg:block">
      {/* Steps over the frame's corner. */}
      <div className="relative -ml-6 -mt-10 w-58">
        <div key={id} className="aspect-4/5 animate-fade overflow-hidden bg-raised cut-tl-24 cut-br-24">
          <PlayerPhoto player={p} alt={`Portrait of ${p.name}`} eager />
        </div>
        <Rating value={blind ? null : ratings(p, era).ovr} size="lg" className="absolute -right-2 bottom-5" />
        <Crest team={team} size={56} title={false} className="absolute bottom-3 left-3" />
      </div>
      <h2 className="mt-4 text-2xl">{p.name}</h2>
      <p className="mt-1 text-sm leading-snug text-haze">{describe(p)}, {p.country}</p>
      <p className="mt-1 font-display font-semibold text-gold">{money(price)}</p>
      <dl className="font-narrow mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3">
        {headline(p).map((h) => (
          <div key={h.label}>
            <dt className="text-[0.8125rem] leading-tight text-haze">{h.label}</dt>
            <dd className="text-lg font-semibold leading-tight">{h.value}</dd>
          </div>
        ))}
      </dl>
      {children && <div className="mt-3 border-t border-line pt-3">{children}</div>}
      {inXi && (
        <div className="mt-4 grid gap-2">
          <Button size="sm" variant="line" disabled={lineup.captain === id} onClick={onCaptain}>{lineup.captain === id ? "Captain" : "Make captain"}</Button>
          {p.keeper && <Button size="sm" variant="line" disabled={lineup.keeper === id} onClick={onKeeper}>{lineup.keeper === id ? "Keeping wicket" : "Give him the gloves"}</Button>}
        </div>
      )}
    </aside>
  );
}

function Problems({ list }: { list: string[] }) {
  return list.map((p) => (
    <p key={p} className="flex items-start gap-1.5 py-1.5 text-sm text-stop">
      <Icon name="warning" size={16} className="mt-0.5 shrink-0" /> {p}
    </p>
  ));
}

function Choice({ label, value, options, onChange, problems, note }: { label: string; value: string; options: string[]; onChange: (id: string) => void; problems: string[]; note?: string }) {
  return (
    <div className="min-w-0">
      <label className="block font-display text-[0.95rem] font-semibold">
        {label}
        <span className="relative mt-2 block">
          <select value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-full appearance-none truncate bg-raised pl-3 pr-8 font-sans font-medium text-chalk cut-tr-10 cut-bl-10 focus-visible:outline-lilac">
            {options.map((id) => (
              <option key={id} value={id}>{player(id).name}</option>
            ))}
          </select>
          <Icon name="chevron-down" size={16} className="pointer-events-none absolute right-3 top-3.5 text-haze" />
        </span>
      </label>
      {note && <p className="font-narrow pt-1.5 text-[0.9rem] leading-snug text-haze">{note}</p>}
      <Problems list={problems} />
    </div>
  );
}

function Power({ value, hidden }: { value: { bat: number; bowl: number; overall: number }; hidden: boolean }) {
  if (hidden) return <p className="text-sm text-haze">Ratings stay hidden until the season is over.</p>;
  return (
    <dl aria-label="Strength of these twelve" className="flex items-end gap-5">
      {([["Side", value.overall], ["Batting", value.bat], ["Bowling", value.bowl]] as const).map(([k, v], i) => (
        <div key={k}>
          <dt className="text-[0.8125rem] leading-none text-haze">{k}</dt>
          <dd className={cx("mt-1 font-display font-bold leading-none", i ? "text-xl" : "text-3xl")}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Countdown({ client, end }: { client: GameClient; end: number }) {
  const left = Math.max(0, Math.ceil((end - useClock(client, 250)) / 1000));
  return <span role="timer" className={cx("nums", left <= 20 && "font-semibold text-stop")}>season starts in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}

/** Which people have handed a side in. */
function Managers({ state }: { state: GameState }) {
  return (
    <ul aria-label="Managers" className="hidden items-center gap-4 md:flex">
      {state.seats.filter((s) => s.kind === "human").map((s) => {
        const ready = !!state.lineups[s.team];
        return (
          <li key={s.team} className="flex items-center gap-2">
            <Crest team={s.team} size={30} title={false} />
            <span className="text-sm leading-tight">
              <span className="block font-semibold">{s.name}</span>
              <span className={cx("flex items-center gap-1", ready ? "text-go" : "text-haze")}>
                {ready && <Icon name="check" size={13} />} {ready ? "Ready" : s.autopilot ? "On autopilot" : "Picking"}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** For anybody without a table: read the squads while the managers pick. */
function Watching({ client, state }: { client: GameClient; state: GameState }) {
  const [team, setTeam] = useState<TeamId>(state.seats[0].team);
  const book = state.auction?.books[team];
  const seat = state.seats.find((s) => s.team === team);
  const humans = state.seats.filter((s) => s.kind === "human");
  const ready = humans.filter((s) => state.lineups[s.team]).length;
  return (
    <Hall>
      <HallBar title="Managers are naming their sides" note={<p className="text-sm text-haze">{ready} of {humans.length} in{state.lineupsEndAt !== null && <> · <Countdown client={client} end={state.lineupsEndAt} /></>}</p>}>
        <Managers state={state} />
      </HallBar>
      <main className="flex-1 px-3 pb-8 sm:px-4">
        <Frame className="mx-auto max-w-4xl p-4 sm:p-8">
          <Tabs label="Franchises" value={team} onChange={setTeam} items={state.seats.map((s) => ({ id: s.team, label: s.team }))}>
            <div className="flex items-center gap-4 py-5">
              <Crest team={team} size={64} title={false} />
              <div>
                <h2 className="text-2xl">{TEAMS[team].name}</h2>
                <p className="text-haze">{seat?.name}, {book?.squad.length} players, {money(book?.purse ?? 0)} left</p>
              </div>
            </div>
            {book && <SquadTable book={book} config={state.config} />}
          </Tabs>
        </Frame>
      </main>
    </Hall>
  );
}
