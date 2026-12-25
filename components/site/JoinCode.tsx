"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { previewRoom } from "@/lib/net/api";
import { CODE_LENGTH, isCode, typeCode } from "@/lib/net/text";

/** Five letters, or a pasted invite link, to a seat in that room. */
export function JoinCode() {
  const id = useId();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isCode(code)) {
      setProblem(code ? `A code has ${CODE_LENGTH} letters. You have ${code.length}.` : `Type the ${CODE_LENGTH} letters you were sent.`);
      return;
    }
    setBusy(true);
    const room = await previewRoom(code);
    if (room.ok) return router.push(`/room/${code}`);
    setBusy(false);
    setProblem(room.error === "missing" ? `There is no room called ${code}. Check the letters with whoever sent it.` : room.message);
  };

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor={id} className="font-display text-2xl font-bold">
        Got a code?
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="relative">
          <input
            id={id}
            value={code}
            onChange={(e) => {
              setCode(typeCode(e.target.value));
              setProblem(null);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={problem !== null}
            aria-describedby={`${id}-note`}
            className="absolute inset-0 z-10 w-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
          />
          <div aria-hidden className="flex gap-1.5">
            {Array.from({ length: CODE_LENGTH }, (_, i) => {
              const next = focused && i === Math.min(code.length, CODE_LENGTH - 1);
              return (
                <span
                  key={i}
                  className={cx(
                    "edge grid h-14 w-12 place-items-center font-display text-3xl font-bold cut-tr-10 cut-bl-10 [--edge-w:2px] [--fill:var(--color-hall)]",
                    problem ? "[--edge:var(--color-stop)]" : next ? "[--edge:var(--color-lilac)]" : "[--edge:#554c93]",
                  )}
                >
                  {code[i] ?? (next ? <span className="h-7 w-0.5 animate-pulse-line bg-lilac" /> : "")}
                </span>
              );
            })}
          </div>
        </div>
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? "Finding the room" : "Join the room"}
        </Button>
      </div>
      <p id={`${id}-note`} role="status" className={cx("mt-3 min-h-6 text-[0.95rem]", problem ? "text-stop" : "text-haze")}>
        {problem ?? "Five letters, or paste the whole link."}
      </p>
    </form>
  );
}
