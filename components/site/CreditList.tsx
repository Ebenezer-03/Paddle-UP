"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useMore } from "./useMore";

/** name, slug, author, index of the licence, where the original is */
export type CreditRow = [string, string, string, number, string];
export interface Licence {
  name: string;
  url: string | null;
}

const plain = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const link = "underline decoration-ghost decoration-2 underline-offset-4 hover:decoration-ink";

export function CreditList({ rows, licences }: { rows: CreditRow[]; licences: Licence[] }) {
  const [q, setQ] = useState("");
  const wanted = plain(useDeferredValue(q).trim());
  const found = useMemo(() => rows.filter((r) => plain(`${r[0]} ${r[2]} ${licences[r[3]].name}`).includes(wanted)), [rows, licences, wanted]);
  const { shown, more, sentinel } = useMore(wanted, found.length, 60);
  return (
    <div>
      <label className="edge flex max-w-[34rem] items-center gap-3 px-4 cut-tr-12 cut-bl-12 [--edge-w:2px] [--edge:var(--color-ink)] [--fill:var(--color-paper)] focus-within:[--edge:var(--color-violet)]">
        <Icon name="search" size={20} className="shrink-0" />
        <span className="sr-only">Search the photo credits</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Player, photographer or licence" className="h-14 w-full min-w-0 bg-transparent text-lg outline-none placeholder:text-slate" />
      </label>
      <p role="status" className="mt-4 text-slate">
        {found.length === 1 ? "1 photo" : `${found.length} photos`}
      </p>
      <ul className="mt-3 border-t-2 border-ink">
        {found.slice(0, shown).map(([name, slug, author, licence, file]) => (
          <li key={slug} className="grid gap-x-6 border-b border-ghost py-2.5 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_9rem_6rem] sm:items-center">
            <Link href={`/players/${slug}`} prefetch={false} className="py-1 font-display text-lg font-semibold underline-offset-4 hover:underline">
              {name}
            </Link>
            <span className="min-w-0 break-words text-slate">{author}</span>
            <span className="py-1">
              {licences[licence].url ? (
                <a href={licences[licence].url} className={link}>
                  {licences[licence].name}
                </a>
              ) : (
                licences[licence].name
              )}
            </span>
            <a href={file} className={`${link} py-1`} aria-label={`Original photo of ${name}`}>
              Original
            </a>
          </li>
        ))}
      </ul>
      {shown < found.length && (
        <div ref={sentinel} key={shown} className="mt-6">
          <button type="button" onClick={more} className={`${link} h-11 font-display font-semibold`}>
            Show more photos
          </button>
        </div>
      )}
    </div>
  );
}
