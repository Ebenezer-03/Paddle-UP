"use client";

import { useEffect, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Crest } from "@/components/ui/Crest";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { EMOTES } from "@/lib/auction/rules";
import { TEAMS } from "@/lib/teams";
import type { GameClient } from "@/lib/types";
import { useAct } from "./BidControls";
import { emoteText } from "./TeamPlates";

/** Table talk: short messages and one-tap lines, private to the room. */
export function Talk({ client, className }: { client: GameClient; className?: string }) {
  const { act, busy } = useAct(client);
  const [text, setText] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const talk = client.state!.talk;
  const last = talk.at(-1)?.id;

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [last]);

  return (
    <div className={cx("flex min-h-0 flex-col", className)}>
      <ol ref={list} aria-label="Messages" aria-live="polite" className="scroll-quiet min-h-24 flex-1 space-y-2.5 overflow-y-auto pr-1">
        {!talk.length && <li className="text-haze">Nobody has said anything yet.</li>}
        {talk.map((m) => (
          <li key={m.id} className="flex gap-2.5">
            {m.team ? <Crest team={m.team} size={22} className="mt-0.5 shrink-0" /> : <Icon name="eye" size={18} className="mt-1 shrink-0 text-haze" title="Spectator" />}
            <p className="min-w-0 break-words leading-snug">
              <span className="font-display font-semibold" style={{ color: m.team ? TEAMS[m.team].glow : "var(--color-haze)" }}>
                {m.from}
              </span>{" "}
              {m.kind === "emote" ? <em className="text-haze">{emoteText(m.text)}</em> : m.text}
            </p>
          </li>
        ))}
      </ol>
      {client.me && (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {EMOTES.map((e) => (
              <Button key={e} size="sm" variant="line" className="h-8! px-2.5! text-sm!" disabled={busy} onClick={() => act({ type: "talk", kind: "emote", text: e })}>
                {emoteText(e)}
              </Button>
            ))}
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const t = text.trim();
              if (t && (await act({ type: "talk", kind: "text", text: t }))) setText("");
            }}
          >
            <label className="sr-only" htmlFor="talk">
              Say something to the room
            </label>
            <input
              id="talk"
              value={text}
              maxLength={160}
              autoComplete="off"
              onChange={(e) => setText(e.target.value)}
              placeholder="Say something"
              className="h-11 min-w-0 flex-1 bg-raised px-3 outline-none placeholder:text-haze/80 cut-tr-10 cut-bl-10 focus-visible:bg-line"
            />
            <IconButton icon="send" label="Send" variant="violet" type="submit" disabled={busy || !text.trim()} />
          </form>
        </>
      )}
    </div>
  );
}
