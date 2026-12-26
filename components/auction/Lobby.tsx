"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Crest } from "@/components/ui/Crest";
import { Dialog } from "@/components/ui/Dialog";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { sfx } from "@/lib/audio";
import { FORMATS } from "@/lib/auction/config";
import { money } from "@/lib/format";
import { leaveRoom } from "@/lib/net/api";
import { TEAMS, TEAM_IDS } from "@/lib/teams";
import type { GameClient, GameState, TeamId } from "@/lib/types";
import { useAct } from "./BidControls";
import { ConfigForm, ConfigSummary } from "./ConfigForm";
import { FranchisePicker, type Holder } from "./FranchisePicker";
import { SetupFrame } from "./SetupFrame";
import { Talk } from "./Talk";
import { copyInvite } from "./invite";

/** Everybody finds a table, the host checks the rules, and the doors close. */
export function Lobby({ client }: { client: GameClient }) {
  const router = useRouter();
  const { act, busy } = useAct(client);
  const [rules, setRules] = useState(false);
  const [picks, setPicks] = useState(0);
  const state = client.state!;
  const { config, members } = state;
  const me = client.me;
  const code = state.code!;

  const holders: Partial<Record<TeamId, Holder>> = {};
  for (const m of members) if (m.team) holders[m.team] = { name: m.name, you: m.id === me?.id, ready: m.ready || m.id === state.hostId, online: m.online };
  const seated = members.filter((m) => m.team);
  const shown = me?.team ?? TEAM_IDS.find((t) => !holders[t]) ?? "CSK";
  const t = TEAMS[shown];
  const status = startStatus(state);

  return (
    <SetupFrame
      team={shown}
      raiseKey={picks}
      header={
        me && (
          <Button
            variant="quiet"
            size="sm"
            icon="door"
            onClick={async () => {
              await leaveRoom(code);
              router.push("/play?mode=room");
            }}
          >
            Leave Auction
          </Button>
        )
      }
      side={
        <>
          <p className="font-display text-2xl font-bold leading-tight lg:text-[2rem] lg:leading-[1.05]">{me?.team ? t.name : "Pick a table"}</p>
          <p className="mt-2 text-[0.95rem] leading-snug max-lg:hidden">{me?.team ? `${me.name} holds the paddle.` : "Your colours, your paddle, your purse. First come, first served."}</p>
        </>
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="text-base font-semibold text-haze">Room code</h1>
          <p className="font-display text-[2.6rem] font-bold leading-none tracking-[0.14em] sm:text-[3.4rem]">{code}</p>
        </div>
        <InviteButtons code={code} host={members.find((m) => m.id === state.hostId)?.name ?? "A friend"} />
      </div>

      <FranchisePicker
        className="mt-6"
        label={me ? "Pick a table" : "Tables"}
        value={me?.team ?? null}
        holders={holders}
        disabled={busy || !me}
        onPick={async (team) => {
          sfx.paddle(true, 100);
          if (await act({ type: "sit", team })) setPicks((n) => n + 1);
        }}
      />

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section aria-labelledby="people">
          <h2 id="people" className="text-lg">
            In the room <span className="font-sans text-base font-normal text-haze">{members.length}</span>
          </h2>
          <ul className="mt-2">
            {members.map((m) => (
              <li key={m.id} className={cx("flex min-h-11 items-center gap-3 border-b border-line/60", !m.online && "opacity-55")}>
                {m.team ? <Crest team={m.team} size={26} /> : <Icon name="eye" size={20} className="mx-[3px] text-haze" title="No table yet" />}
                <span className="min-w-0 flex-1 truncate font-medium">
                  {m.name}
                  {m.id === me?.id && <span className="ml-2 font-normal text-haze">you</span>}
                </span>
                {client.isHost && m.id !== me?.id && <Button size="sm" variant="line" disabled={busy} aria-label={`Kick Player: ${m.name}`} onClick={() => {
                  if (window.confirm("Remove " + m.name + " from this room?")) act({ type: "kick", member: m.id });
                }}>Kick Player</Button>}
                <span className={cx("text-sm", m.ready ? "text-go" : "text-haze")}>{!m.online ? "Away" : m.id === state.hostId ? "Host" : !m.team ? "Choosing" : m.ready ? "Ready" : "Not ready"}</span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="talk-title" className="flex min-h-56 flex-col">
          <h2 id="talk-title" className="text-lg">
            Table talk
          </h2>
          <Talk client={client} className="mt-2 max-h-72 flex-1" />
        </section>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-5">
        <p className="min-w-0 flex-1 basis-64 text-haze">
          <span className="font-display font-semibold text-chalk">{FORMATS[config.format].name}</span>: {money(config.purse)} each, {config.minSquad}-{config.maxSquad} players, {config.hammer} s hammer.{" "}
          <button type="button" onClick={() => setRules(true)} className="font-medium text-lilac underline underline-offset-4">
            {client.isHost ? "Change the rules" : "All the rules"}
          </button>
        </p>
        {client.isHost ? (
          <Button size="lg" icon="gavel" disabled={busy || !status.ok} onClick={() => act({ type: "start" })} className="max-sm:w-full">
            Start the auction
          </Button>
        ) : me ? (
          <Button size="lg" icon={me.ready ? "check" : "paddle"} variant={me.ready ? "line" : "violet"} disabled={busy || !me.team} onClick={() => act({ type: "ready", ready: !me.ready })} className="max-sm:w-full">
            {me.ready ? "Ready. Tap to undo" : "I am ready"}
          </Button>
        ) : null}
        <p role="status" className="basis-full text-[0.95rem] text-haze">
          {client.isHost ? status.text : me ? (seated.length ? "The host starts the auction when everybody is in." : "") : "You are watching from the door."}
        </p>
      </div>

      <Dialog open={rules} onClose={() => setRules(false)} title={client.isHost ? "Rules for this auction" : "What you are playing"} className="sm:w-full">
        {client.isHost ? <ConfigForm config={config} disabled={busy} onChange={(patch) => void act({ type: "configure", patch })} /> : <ConfigSummary config={config} />}
      </Dialog>
    </SetupFrame>
  );
}

/** Whether the host can start, and who the room is still waiting for. */
function startStatus({ members, config, hostId }: GameState): { ok: boolean; text: string } {
  const seated = members.filter((m) => m.team);
  const ai = config.aiFill ? Math.max(0, config.tables - seated.length) : 0;
  if (!config.aiFill && seated.length < 2) return { ok: false, text: "You need two people at the tables, or AI managers switched on." };
  const waiting = members.filter((m) => m.online && m.id !== hostId && !m.ready);
  if (waiting.length) {
    const names = waiting.slice(0, 3).map((m) => m.name);
    const rest = waiting.length - names.length;
    return { ok: true, text: `Still waiting for ${names.join(", ")}${rest > 0 ? ` and ${rest} more` : ""}. You can start without them.` };
  }
  const people = `${seated.length} ${seated.length === 1 ? "person" : "people"}`;
  return { ok: true, text: ai ? `${people} and ${ai} AI ${ai === 1 ? "manager" : "managers"} will be at the tables.` : `${people} at the tables. Everybody is ready.` };
}

function InviteButtons({ code, host }: { code: string; host: string }) {
  const share = async () => {
    try {
      await navigator.share({ title: "Paddle Up", text: `${host} has saved you a table at the auction. Room ${code}.`, url: `${location.origin}/room/${code}` });
    } catch {
      // Closed without sharing.
    }
  };
  return (
    <div className="flex gap-2">
      <Button icon="link" onClick={() => copyInvite(code)}>
        Copy invite link
      </Button>
      {typeof navigator !== "undefined" && "share" in navigator && <IconButton icon="share" label="Share the invite" variant="line" onClick={share} />}
    </div>
  );
}
