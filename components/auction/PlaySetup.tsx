"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Segmented, TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Toaster } from "@/components/ui/Toaster";
import { sfx } from "@/lib/audio";
import { applyConfig, defaultConfig } from "@/lib/auction/config";
import { createRoom, warmRooms } from "@/lib/net/api";
import { useManagerName } from "@/lib/net/profile";
import { CODE_LENGTH, NAME_MAX, cleanName, typeCode } from "@/lib/net/text";
import { useSoloGame } from "@/lib/net/useSoloGame";
import { TEAMS } from "@/lib/teams";
import type { GameConfig, TeamId } from "@/lib/types";
import { ConfigForm } from "./ConfigForm";
import { FranchisePicker } from "./FranchisePicker";
import { SetupFrame } from "./SetupFrame";

type Mode = "solo" | "room";

const MODES: { value: Mode; label: string }[] = [
  { value: "solo", label: "Against AI managers" },
  { value: "room", label: "With friends" },
];

/** Everything decided before the first lot: who you are, which table, which rules. */
export function PlaySetup({ initialMode, initialTeam }: { initialMode: Mode; initialTeam: TeamId | null }) {
  const router = useRouter();
  const solo = useSoloGame();
  const [mode, setMode] = useState(initialMode);
  const [team, setTeam] = useState<TeamId>(initialTeam ?? "CSK");
  const [picks, setPicks] = useState(0);
  const [configs, setConfigs] = useState<Record<Mode, GameConfig>>(() => ({ solo: defaultConfig("solo"), room: defaultConfig("room") }));
  const [remembered, rememberName] = useManagerName();
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const name = typed ?? remembered;
  const t = TEAMS[team];

  // A sleeping database takes a second to wake. Do that while the format is still being chosen.
  useEffect(() => {
    if (mode === "room") warmRooms();
  }, [mode]);

  const pick = (next: TeamId) => {
    setTeam(next);
    setPicks((n) => n + 1);
    sfx.paddle(true, 100);
  };

  const startSolo = () => {
    if (cleanName(name)) rememberName(name);
    solo.start(configs.solo, team, cleanName(name) || "You");
    router.push("/auction");
  };

  const openRoom = async () => {
    const clean = cleanName(name);
    if (!clean) {
      setError("Tell your friends who is hosting.");
      return;
    }
    setBusy(true);
    setError(null);
    rememberName(clean);
    const made = await createRoom({ name: clean, config: configs.room });
    if (made.ok) router.push(`/room/${made.code}`);
    else {
      setBusy(false);
      setError(made.message);
    }
  };

  return (
    <>
      <SetupFrame
        team={team}
        raiseKey={picks}
        header={
          <ButtonLink href="/how-to-play" variant="quiet" size="sm" icon="info">
            How to play
          </ButtonLink>
        }
        side={
          mode === "solo" ? (
            <>
              <p className="font-display text-2xl font-bold leading-tight lg:text-[2rem] lg:leading-[1.05]">{t.name}</p>
              <p className="mt-2 text-[0.95rem] leading-snug max-lg:hidden">{t.creed}</p>
            </>
          ) : (
            <>
              <p className="font-display text-2xl font-bold leading-tight lg:text-[2rem] lg:leading-[1.05]">Bring your own rivals</p>
              <p className="mt-2 text-[0.95rem] leading-snug max-lg:hidden">Share one link. Up to ten of you bid live, and nobody needs an account.</p>
            </>
          )
        }
      >
        <h1 className="text-[2rem] sm:text-[2.5rem]">{mode === "solo" ? "Take your table" : "Open a private room"}</h1>

        <Segmented label="Who are you playing?" hideLabel value={mode} options={MODES} onChange={(m) => (setMode(m), setError(null))} className="mt-5" />

        <form
          className="mt-6 space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (mode === "solo") startSolo();
            else void openRoom();
          }}
        >
          {mode === "solo" && <FranchisePicker label="Your franchise" value={team} onPick={pick} />}
          <ConfigForm config={configs[mode]} onChange={(patch) => setConfigs((c) => ({ ...c, [mode]: applyConfig(c[mode], patch) }))} />
          <TextField
              label={mode === "solo" ? "Manager's name (optional)" : "Your name"}
              value={name}
              maxLength={NAME_MAX * 2}
              autoComplete="nickname"
              spellCheck={false}
              onChange={(e) => (setTyped(e.target.value), setError(null))}
              placeholder="As friends know you"
              className="max-w-md"
            />
          <div className="sticky bottom-0 z-20 -mx-3 border-t border-line bg-panel px-4 py-4 sm:-mx-5 sm:px-6 lg:-ml-8 lg:-mr-7 lg:px-8">
            <Button type="submit" size="lg" icon={mode === "solo" ? "gavel" : "door"} disabled={busy} className="w-full">
              {mode === "solo" ? "Start the auction" : busy ? "Opening the room" : "Open the room"}
            </Button>
          </div>
          {error && (
            <p role="alert" className="flex items-center gap-2 text-stop">
              <Icon name="warning" size={18} /> {error}
            </p>
          )}
        </form>

        {mode === "solo" && solo.hasSaved && (
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 bg-raised p-4 cut-tr-14 cut-bl-14">
            <Icon name="clock" size={22} className="text-lilac" />
            <p className="min-w-0 flex-1 basis-52">You left an auction running. It waited for you.</p>
            <Button variant="line" onClick={() => (solo.resume(), router.push("/auction"))}>
              Go back to it
            </Button>
          </div>
        )}
        {mode === "room" && <JoinByCode onJoin={(code) => router.push(`/room/${code}`)} />}
      </SetupFrame>
      <Toaster />
    </>
  );
}

function JoinByCode({ onJoin }: { onJoin: (code: string) => void }) {
  const [code, setCode] = useState("");
  return (
    <form
      className="mt-6 flex flex-wrap items-end gap-3 bg-raised/60 p-4 cut-tr-14 cut-bl-14"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === CODE_LENGTH) onJoin(code);
      }}
    >
      <TextField label="Been invited? Enter the code" value={code} onChange={(e) => setCode(typeCode(e.target.value))} placeholder="KRTWB" autoComplete="off" spellCheck={false} className="min-w-48 flex-1 [&_input]:font-display [&_input]:text-lg [&_input]:tracking-[0.2em]" />
      <Button type="submit" variant="line" disabled={code.length !== CODE_LENGTH}>
        Join that room
      </Button>
    </form>
  );
}
