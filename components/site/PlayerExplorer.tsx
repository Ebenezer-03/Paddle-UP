"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { COUNTRIES, EMPTY, ERAS, ROLE_LABEL, ROLES, SORTS, figure, ratingOf, readQuery, search, unpack, writeQuery, type PackedRow, type PlayerRow, type Query } from "./explore";
import { Face } from "./Face";
import s from "./site.module.css";
import { useMore } from "./useMore";

const STEP = 36;

export interface ExplorerProps {
  players: PackedRow[];
  teams: { id: string; name: string }[];
}

export function PlayerExplorer(props: ExplorerProps) {
  const query = readQuery(useSearchParams());
  return <ExplorerView {...props} query={query} />;
}

const go = (query: Query) => window.history.replaceState(null, "", `/players${writeQuery(query)}`);

export function ExplorerView({ players, teams, query }: ExplorerProps & { query: Query }) {
  const box = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typing = useRef(0);
  const rows = useMemo(() => players.map(unpack), [players]);
  const key = writeQuery(query);
  const settled = useDeferredValue(key);
  const found = useMemo(() => search(rows, readQuery(new URLSearchParams(settled))), [rows, settled]);
  const { shown, more, sentinel } = useMore(settled, found.length, STEP);
  const set = (patch: Partial<Query>) => go({ ...query, q: box.current?.value.trim() ?? query.q, ...patch });

  // "/" jumps to the search box from anywhere on the page.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest("input, select, textarea, dialog")) return;
      e.preventDefault();
      box.current?.focus();
      box.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(typing.current);
    };
  }, []);

  const onArrow = (e: KeyboardEvent<HTMLUListElement>) => {
    const links = [...(list.current?.querySelectorAll<HTMLAnchorElement>("a") ?? [])];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (at < 0) return;
    const top = links[0].getBoundingClientRect().top;
    const across = links.findIndex((a) => a.getBoundingClientRect().top > top + 4);
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across < 0 ? 1 : across, ArrowUp: across < 0 ? -1 : -across }[e.key];
    if (!step) return;
    e.preventDefault();
    if (at + step < 0) box.current?.focus();
    else links[Math.min(links.length - 1, at + step)].focus();
  };

  const clear = () => {
    if (box.current) box.current.value = "";
    go(EMPTY);
  };

  return (
    <>
      <form role="search" onSubmit={(e) => e.preventDefault()} className="relative z-10 mx-auto -mt-9 max-w-[60rem] px-5 sm:-mt-11 sm:px-10">
        <label className="edge flex items-center gap-3 px-5 text-ink cut-tr-16 cut-bl-16 [--edge-w:3px] [--edge:var(--color-ink)] [--fill:var(--color-paper)] focus-within:[--edge:var(--color-violet)] sm:px-6">
          <Icon name="search" size={24} className="shrink-0" />
          <span className="sr-only">Search players by name</span>
          <input
            ref={box}
            type="search"
            name="q"
            defaultValue={query.q}
            placeholder="Search by name"
            autoComplete="off"
            spellCheck={false}
            onChange={() => {
              clearTimeout(typing.current);
              typing.current = window.setTimeout(() => set({}), 130);
            }}
            onKeyDown={(e) => {
              if (e.key !== "ArrowDown") return;
              e.preventDefault();
              list.current?.querySelector("a")?.focus();
            }}
            className="h-[4.25rem] w-full min-w-0 bg-transparent font-display text-xl font-semibold outline-none placeholder:text-slate sm:h-[5.25rem] sm:text-2xl"
          />
        </label>
      </form>

      <div className="mx-auto mt-8 max-w-[90rem] px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b-2 border-ink">
          <fieldset className="scroll-none -mb-0.5 min-w-0 max-w-full overflow-x-auto">
            <legend className="sr-only">Role</legend>
            <div className="flex gap-4 sm:gap-8">
              {ROLES.map((r) => (
                <label key={r.id} className="relative flex h-12 cursor-pointer items-center whitespace-nowrap border-b-[6px] border-transparent font-display text-[0.95rem] font-semibold text-slate sm:text-lg hover:text-ink has-checked:border-ink has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:-outline-offset-2">
                  <input type="radio" name="role" checked={query.role === r.id} onChange={() => set({ role: r.id })} className="absolute size-px opacity-0" />
                  {r.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid w-full grid-cols-2 gap-2 pb-3 sm:flex sm:w-auto sm:flex-wrap">
            <Pick label="Country" value={query.country} onChange={(country) => set({ country })} options={COUNTRIES} />
            <Pick label="Franchise" value={query.team} onChange={(team) => set({ team })} options={[{ id: "", label: "Any franchise" }, ...teams.map((t) => ({ id: t.id, label: t.name }))]} />
            <Pick label="Era" value={query.era} onChange={(era) => set({ era })} options={ERAS} />
            <Pick label="Sort by" value={query.sort} onChange={(sort) => set({ sort })} options={SORTS} />
          </div>
        </div>
        <div className="flex min-h-14 items-center justify-between gap-4 pt-3 text-slate">
          <p role="status">
            {found.length === 1 ? "1 player" : `${found.length} players`}
            <span className="max-sm:hidden">, rated on {query.era === "now" ? "current form" : "career-best level"}</span>
          </p>
          {key && (
            <Button variant="quiet" size="md" icon="close" onClick={clear}>
              Clear filters
            </Button>
          )}
        </div>

        {found.length ? (
          <ul ref={list} onKeyDown={onArrow} className="mt-2 grid gap-x-5 sm:mt-4 sm:grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] sm:gap-y-10 xl:gap-x-6">
            {found.slice(0, shown).map((p, i) => (
              <PlayerItem key={p.id} player={p} query={query} eager={i < 6} />
            ))}
          </ul>
        ) : (
          <div className="py-20 text-center">
            <p className="font-display text-3xl font-bold">Nobody fits that description</p>
            <p className="mt-2 text-slate">Check the spelling, or widen the filters.</p>
            <Button variant="ink" className="mt-6" onClick={clear}>
              Show everyone
            </Button>
          </div>
        )}
        {shown < found.length && (
          <div ref={sentinel} key={shown} className="mt-10 text-center">
            <Button variant="line" onClick={more}>
              Show more players
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

function PlayerItem({ player: p, query, eager }: { player: PlayerRow; query: Query; eager: boolean }) {
  return (
    <li className="max-sm:border-b max-sm:border-ghost">
      <Link
        href={`/players/${p.slug}`}
        prefetch={false}
        className="group grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-4 py-2.5 focus-visible:outline-offset-4 sm:block sm:py-0"
      >
        <span className={cx(s.card, "relative block aspect-[4/5] overflow-hidden bg-mist")}>
          <Face player={p} eager={eager} sizes="(width < 40rem) 40px, 220px" className="transition-transform duration-300 ease-out-quint sm:group-hover:scale-[1.04]" />
        </span>
        <span className="col-start-3 row-start-1 font-display text-2xl font-bold leading-none sm:relative sm:z-10 sm:-mt-9 sm:block sm:h-9 sm:pl-0.5 sm:pt-1.5 sm:text-[1.9rem]">
          <span className="sr-only">Rated </span>
          {ratingOf(p, query.era)}
        </span>
        <span className="col-start-2 row-start-1 block min-w-0 sm:mt-1.5">
          <span className="block truncate font-display text-lg font-bold leading-tight underline-offset-4 group-hover:underline sm:whitespace-normal">{p.name}</span>
          <span className="block truncate text-[0.95rem] leading-snug text-slate">
            {ROLE_LABEL[p.role]}, {p.teams.at(-1)}
          </span>
          <span className="nums block truncate text-[0.95rem] leading-snug text-slate">{figure(p, query.sort)}</span>
        </span>
      </Link>
    </li>
  );
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (id: string) => void; options: readonly { id: string; label: string }[] }): ReactNode {
  return (
    <label className={cx("relative flex h-11 min-w-0 items-center cut-tr-10 cut-bl-10 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2", value ? "bg-ink text-white" : "bg-mist text-ink")}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-full w-full cursor-pointer appearance-none truncate bg-transparent pl-4 pr-10 font-display text-[0.95rem] font-semibold outline-none sm:max-w-[14rem]">
        {options.map((o) => (
          <option key={o.id} value={o.id} className="bg-white text-ink">
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chevron-down" size={16} className="pointer-events-none absolute right-3.5" />
    </label>
  );
}
