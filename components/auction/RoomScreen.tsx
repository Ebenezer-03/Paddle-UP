"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Crest } from "@/components/ui/Crest";
import { toast } from "@/components/ui/Toaster";
import { TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { joinRoom } from "@/lib/net/api";
import { useManagerName } from "@/lib/net/profile";
import { NAME_MAX, cleanName } from "@/lib/net/text";
import { useRoomGame } from "@/lib/net/useRoomGame";
import type { GameState } from "@/lib/types";
import { ConfigSummary } from "./ConfigForm";
import { GameScreen } from "./GameScreen";
import { HallNotice } from "./HallNotice";

/** A room by its code: find it, ask who you are, then hand over to the game. */
export function RoomScreen({ code }: { code: string }) {
  const client = useRoomGame(code);
  const router = useRouter();
  const [watching, setWatching] = useState(false);

  if (client.status === "missing")
    return (
      <HallNotice
        title="No room with that code"
        actions={
          <>
            <ButtonLink href="/play?mode=room" icon="door">
              Open a new room
            </ButtonLink>
            <ButtonLink href="/play" variant="line">
              Play the AI managers
            </ButtonLink>
          </>
        }
      >
        <p>
          We looked for <b className="font-display tracking-[0.12em] text-chalk">{code}</b>. Rooms close a while after the last person leaves, so ask your host for a fresh link.
        </p>
      </HallNotice>
    );
  if (client.status === "error")
    return (
      <HallNotice
        title="We can't reach the room"
        actions={
          <Button icon="refresh" onClick={() => router.refresh()}>
            Try again
          </Button>
        }
      >
        <p>Your place is safe. Check your connection and this page will find the room again by itself.</p>
      </HallNotice>
    );
  if (!client.state) return <HallNotice busy title="Finding the room" />;
  if (!client.me && !watching) return <JoinRoom code={code} state={client.state} onWatch={() => setWatching(true)} />;
  const available = client.state.seats.filter((s) => s.kind === "ai");
  return <>
    {client.me && !client.team && client.state.stage === "auction" && available.length > 0 && (
      <section className="hall flex flex-wrap items-center gap-2 p-3" aria-label="Available teams">
        <strong>Take a team</strong>
        {available.map((seat) => <Button key={seat.team} size="sm" onClick={async () => {
          const result = await client.send({ type: "sit", team: seat.team });
          if (!result.ok) toast(result.message);
        }}>{seat.team}</Button>)}
      </section>
    )}
    <GameScreen client={client} />
  </>;
}

function JoinRoom({ code, state, onWatch }: { code: string; state: GameState; onWatch: () => void }) {
  const [remembered, rememberName] = useManagerName();
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = typed ?? remembered;
  const host = state.members.find((m) => m.id === state.hostId)?.name ?? "A friend";
  const open = state.stage === "lobby";
  const taken = state.members.filter((m) => m.team);

  return (
    <HallNotice title={open ? `${host} saved you a table` : "This auction has started"}>
      <p className="text-haze">
        {open ? "Say who you are, then pick your franchise. No account, no download." : "Join to reclaim your table, take an available team, or watch with friends."}
      </p>
      {taken.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-base">
          {taken.map((m) => (
            <span key={m.id} className="flex items-center gap-2 text-chalk">
              <Crest team={m.team!} size={24} /> {m.name}
            </span>
          ))}
        </p>
      )}
      <form
        className="mt-7 flex flex-wrap items-start gap-3 text-base"
        onSubmit={async (e) => {
          e.preventDefault();
          const clean = cleanName(name);
          if (!clean) {
            setError("Enter a name so the others know who is bidding.");
            return;
          }
          setBusy(true);
          setError(null);
          rememberName(clean);
          const r = await joinRoom(code, clean);
          if (!r.ok) {
            setBusy(false);
            setError(r.message);
          }
        }}
      >
        <TextField label="Your name" hideLabel placeholder="Your name" value={name} maxLength={NAME_MAX * 2} autoComplete="nickname" spellCheck={false} error={error ?? undefined} onChange={(e) => (setTyped(e.target.value), setError(null))} className="min-w-56 flex-1" />
        <Button type="submit" size="lg" icon="door" disabled={busy} className="h-12!">
          {busy ? "Coming in" : "Join the room"}
        </Button>
      </form>
      <button type="button" onClick={onWatch} className="mt-4 flex min-h-11 items-center gap-2 text-base font-medium text-lilac underline underline-offset-4">
        <Icon name="eye" size={18} /> Just watch, without a name
      </button>
      {open && (
        <details className="mt-4 text-base">
          <summary className="min-h-11 font-display font-semibold text-chalk">What you are playing</summary>
          <ConfigSummary config={state.config} />
        </details>
      )}
    </HallNotice>
  );
}
