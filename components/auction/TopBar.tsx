"use client";

import { leaveRoom } from "@/lib/net/api";
import { toast } from "@/components/ui/Toaster";
import Link from "next/link";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Switch } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { LogoMark } from "@/components/ui/Logo";
import { cx } from "@/components/ui/cx";
import { setSoundPrefs } from "@/lib/audio";
import { seatOf } from "@/lib/auction/rules";
import type { GameClient } from "@/lib/types";
import { useSoundPrefs } from "@/lib/useSound";
import { useAct } from "./BidControls";
import { copyInvite } from "./invite";

const SPEEDS = [1, 2, 4] as const;

/** Where we are in the auction, and every control that is not about the lot itself. */
export function TopBar({ client, onTeams, onTalk, unread }: { client: GameClient; onTeams: () => void; onTalk: () => void; unread: number }) {
  const [menu, setMenu] = useState(false);
  const sound = useSoundPrefs();
  const { act, busy } = useAct(client);
  const state = client.state!;
  const auction = state.auction!;
  const set = auction.sets[auction.cursor.set];
  const seat = seatOf(state, client.team);
  const paused = auction.pausedAt !== null;
  const done = auction.results.length;
  const total = Math.max(1, done + auction.remaining);
  const solo = client.solo;
  const canPause = client.isHost;

  return (
    <>
    <header className="relative z-20 flex h-14 items-center gap-3 px-3 lg:px-4">
      <Link href="/" aria-label="Paddle Up, home" className="shrink-0 text-lilac [--logo-cut:var(--color-hall)]">
        <LogoMark size={34} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2.5">
          <span className="truncate font-display text-lg font-bold leading-tight">{set?.name ?? "Auction"}</span>
          <span className="font-narrow hidden shrink-0 text-sm text-haze sm:inline">
            {auction.lot ? `Lot ${auction.lot.n}, ${Math.min(auction.cursor.index + 1, set?.players.length ?? 0)} of ${set?.players.length ?? 0} in the set` : `${set?.players.length ?? 0} players`}
          </span>
        </p>
        <div className="mt-1 h-1 max-w-md bg-raised" role="progressbar" aria-label="Auction progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((100 * done) / total)}>
          <div className="h-full origin-left bg-violet-hot transition-transform duration-500" style={{ transform: `scaleX(${done / total})` }} />
        </div>
      </div>

      {state.code && (
        <button type="button" onClick={() => copyInvite(state.code!)} className="hidden items-center gap-2 bg-raised px-3 py-2 font-display font-semibold tracking-[0.12em] transition-colors cut-tr-8 cut-bl-8 hover:bg-line md:flex" title="Copy the invite link">
          {state.code} <Icon name="copy" size={16} className="text-haze" />
        </button>
      )}
      {solo && (
        <>
          <div role="group" aria-label="Speed" className="hidden bg-raised p-1 cut-tr-8 cut-bl-8 sm:flex">
            {SPEEDS.map((s) => (
              <button key={s} type="button" aria-pressed={solo.speed === s} onClick={() => solo.setSpeed(s)} className={cx("h-8 min-w-9 px-2 font-display text-sm font-semibold transition-colors cut-6", solo.speed === s ? "bg-violet text-white" : "text-haze hover:text-chalk")}>
                {s}×
              </button>
            ))}
          </div>
          <Button size="sm" variant="line" icon="forward" onClick={solo.skipLot} disabled={paused} className="max-md:hidden!">
            Skip lot
          </Button>
        </>
      )}
      {canPause && <IconButton size="sm" icon={paused ? "play" : "pause"} label={paused ? "Resume the auction" : "Pause the auction"} variant={paused ? "gold" : "quiet"} disabled={busy} onClick={() => act({ type: paused ? "resume" : "pause" })} />}
      <IconButton size="sm" icon={sound.fx || sound.voice ? "sound-on" : "sound-off"} label={sound.fx || sound.voice ? "Mute (M)" : "Unmute (M)"} onClick={() => toggleSound(sound.fx || sound.voice)} />
      <IconButton size="sm" icon="users" label="All franchise tables (T)" onClick={onTeams} />
      {state.code && (
        <span className="relative">
          <IconButton size="sm" icon="chat" label={unread ? `Table talk, ${unread} new` : "Table talk"} onClick={onTalk} />
          {unread > 0 && <span aria-hidden className="absolute right-1 top-1 size-2.5 bg-gold cut-2" />}
        </span>
      )}
      <IconButton size="sm" icon="menu" label="Auction menu" onClick={() => setMenu(true)} />

      <Dialog open={menu} onClose={() => setMenu(false)} title="Auction menu">
        <div className="space-y-6">
          {seat && (
            <div className="space-y-4">
              <Switch label="Autopilot" hint="An AI manager bids for your table until you switch it off." checked={seat.autopilot} disabled={busy} onChange={(on) => act({ type: "autopilot", on })} />
              <Switch label="Done buying" hint="Sit out every lot from here. Handy when your squad is set and friends are still bidding." checked={seat.done} disabled={busy} onChange={(on) => act({ type: "done", on })} />
            </div>
          )}
          <div className="space-y-4 border-t border-line pt-6">
            <Switch label="Sound effects" checked={sound.fx} onChange={(fx) => setSoundPrefs({ fx })} />
            <Switch label="Auctioneer's voice" hint="Uses your browser's speech voices." checked={sound.voice} onChange={(voice) => setSoundPrefs({ voice })} />
          </div>
          {solo && (
            <div className="border-t border-line pt-6">
              <h3 className="text-lg">Hurry along</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="line" icon="forward" onClick={() => (solo.skipLot(), setMenu(false))}>
                  Skip this lot
                </Button>
                <Button variant="line" icon="forward" onClick={() => (solo.skipSet(), setMenu(false))}>
                  Skip to the next set
                </Button>
                <Button variant="line" icon="gavel" onClick={() => (solo.finishAuction(), setMenu(false))}>
                  Let the AI finish my auction
                </Button>
              </div>
              <p className="mt-2 text-sm text-haze">Skipping puts your paddle down unless autopilot is on.</p>
            </div>
          )}
          <div className="border-t border-line pt-6 text-sm text-haze">
            <p>
              Keys: <b className="text-chalk">Space</b> raise, <b className="text-chalk">P</b> paddle down, <b className="text-chalk">T</b> tables, <b className="text-chalk">M</b> mute.
            </p>
            <p className="mt-3">
              <Link href="/how-to-play" target="_blank" className="font-medium text-lilac underline underline-offset-4">
                Read the rules
              </Link>
            </p>
          </div>
        </div>
      </Dialog>
    </header>
    {state.code && client.me && (
      <section aria-label="Room players" className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-line bg-panel px-3 py-2 lg:px-4">
        <Button size="sm" variant="line" icon="door" onClick={async () => {
          const result = await leaveRoom(state.code!);
          if (result.ok) window.location.assign("/room/" + state.code);
          else toast(result.message);
        }}>Leave Auction</Button>
        <ul className="flex flex-wrap items-center gap-2">
          {state.members.map((member) => (
            <li key={member.id} className="flex items-center gap-2 rounded bg-raised px-2 py-1">
              <span className="break-all">{member.name}</span>
              {client.isHost && member.id !== client.me?.id && (
                <Button size="sm" variant="line" disabled={busy} aria-label={`Kick Player: ${member.name}`} onClick={() => {
                  if (window.confirm("Remove " + member.name + " from this room?")) act({ type: "kick", member: member.id });
                }}>Kick Player</Button>
              )}
            </li>
          ))}
        </ul>
      </section>
    )}
    </>
  );
}

export function toggleSound(on: boolean) {
  setSoundPrefs({ fx: !on, voice: !on });
}
