"use client";

import { useId } from "react";
import { Segmented, Stepper, Switch } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/components/ui/cx";
import { FORMATS, LIMITS } from "@/lib/auction/config";
import { money } from "@/lib/format";
import { poolFor } from "@/lib/players";
import type { AiLevel, Era, FormatId, GameConfig } from "@/lib/types";

const FORMAT_IDS = Object.keys(FORMATS) as FormatId[];

const AI: { value: AiLevel; label: string; hint: string }[] = [
  { value: "rookie", label: "Rookie", hint: "They overpay for famous names and run out of money early." },
  { value: "pro", label: "Pro", hint: "They know what a player is worth and what their squad is missing." },
  { value: "shark", label: "Shark", hint: "They save, they bluff, and they bid you up when you look keen." },
];

/** The format's own numbers, unless the host has changed them. */
function facts(config: Pick<GameConfig, "purse" | "minSquad" | "maxSquad" | "hammer">) {
  return `${money(config.purse)}, ${config.minSquad}-${config.maxSquad} players, ${config.hammer} s hammer`;
}

/** Format, player pool, opposition, and every number underneath for those who want them. */
export function ConfigForm({ config, onChange, disabled }: { config: GameConfig; onChange: (patch: Partial<GameConfig>) => void; disabled?: boolean }) {
  const name = useId();
  const set = <K extends keyof GameConfig>(key: K) => (value: GameConfig[K]) => onChange({ [key]: value });
  const eras: { value: Era; label: string; hint: string }[] = [
    { value: "now", label: "Current players", hint: `${poolFor("now").length} players from the last three seasons, as they are today.` },
    { value: "peak", label: "All-time", hint: `Everyone since 2008, all ${poolFor("peak").length} of them, each at his best.` },
  ];
  return (
    <div className="space-y-5">
      <fieldset disabled={disabled} className="min-w-0">
        <legend className="mb-2 font-display text-[0.95rem] font-semibold">Format</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {FORMAT_IDS.map((id) => {
            const on = config.format === id;
            return (
              <label
                key={id}
                className={cx(
                  "edge block px-4 pb-3.5 pt-3 transition-colors cut-tr-14 cut-bl-14 has-focus-visible:outline-2 has-focus-visible:outline-offset-[-5px]",
                  on ? "[--edge-w:2px] [--edge:var(--color-lilac)] [--fill:var(--color-raised)]" : "hover:[--fill:var(--color-raised)]",
                  disabled ? "cursor-not-allowed" : "cursor-pointer",
                )}
              >
                <input type="radio" name={name} checked={on} onChange={() => onChange({ format: id })} className="absolute inset-0 cursor-[inherit] opacity-0" />
                <span className="flex items-center justify-between font-display text-lg font-bold">
                  {FORMATS[id].name}
                  {on && <Icon name="check" size={18} className="text-lilac" />}
                </span>
                <span className="font-narrow mt-0.5 block text-[0.95rem] font-medium leading-snug text-gold">{facts(on ? config : FORMATS[id].config)}</span>
                <span className="mt-1.5 block text-sm leading-snug text-haze">{FORMATS[id].blurb}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <Segmented label="Player pool" value={config.era} options={eras} onChange={set("era")} disabled={disabled} />
        <Segmented label="AI managers" value={config.aiLevel} options={AI} onChange={set("aiLevel")} disabled={disabled || !config.aiFill} />
      </div>

      <details className="group">
        <summary className="flex min-h-11 list-none items-center gap-2 font-display font-semibold text-lilac [&::-webkit-details-marker]:hidden">
          <Icon name="chevron-right" size={18} className="transition-transform group-open:rotate-90" />
          Change the rules
        </summary>
        <div className="mt-2 grid gap-x-10 gap-y-4 bg-raised/50 p-4 cut-tr-14 cut-bl-14 sm:grid-cols-2 sm:p-5 [&_button]:bg-panel">
          <Stepper label="Purse" value={config.purse} {...LIMITS.purse} format={money} onChange={set("purse")} disabled={disabled} />
          <Stepper label="Hammer" value={config.hammer} {...LIMITS.hammer} format={(v) => `${v} s`} onChange={set("hammer")} disabled={disabled} />
          <Stepper label="Smallest squad" value={config.minSquad} {...LIMITS.minSquad} onChange={set("minSquad")} disabled={disabled} />
          <Stepper label="Biggest squad" value={config.maxSquad} {...LIMITS.maxSquad} onChange={set("maxSquad")} disabled={disabled} />
          <Stepper label="Overseas limit" value={config.maxOverseas} {...LIMITS.maxOverseas} onChange={set("maxOverseas")} disabled={disabled} />
          <Stepper label="Right-to-match cards" value={config.rtmCards} {...LIMITS.rtmCards} onChange={set("rtmCards")} disabled={disabled} />
          <Stepper label="Tables in the room" value={config.tables} {...LIMITS.tables} onChange={set("tables")} disabled={disabled || !config.aiFill} />
          <div className="space-y-4 sm:col-span-2 sm:grid sm:grid-cols-2 sm:gap-x-10 sm:space-y-0">
            <Switch label="Fill empty tables with AI" checked={config.aiFill} onChange={set("aiFill")} disabled={disabled} />
            <Switch label="Blind auction" hint="No career figures. Judge every player from memory." checked={config.blind} onChange={set("blind")} disabled={disabled} />
          </div>
        </div>
      </details>
    </div>
  );
}

/** The same choices in one glance, for guests who cannot change them. */
export function ConfigSummary({ config }: { config: GameConfig }) {
  const rows: [string, string][] = [
    ["Format", FORMATS[config.format].name],
    ["Purse", money(config.purse)],
    ["Squad", `${config.minSquad}-${config.maxSquad} players, ${config.maxOverseas} overseas`],
    ["Hammer", `${config.hammer} seconds`],
    ["Player pool", config.era === "now" ? "Current players" : "All-time"],
    ["Right to match", config.rtmCards ? `${config.rtmCards} ${config.rtmCards === 1 ? "card" : "cards"} each` : "Off"],
    ["AI managers", config.aiFill ? `${AI.find((a) => a.value === config.aiLevel)?.label}, up to ${config.tables} tables` : "Off"],
    ["Player records", config.blind ? "Hidden" : "On show"],
  ];
  return (
    <dl className="grid gap-x-10 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-b border-line/60 py-2">
          <dt className="text-haze">{k}</dt>
          <dd className="text-right font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
