"use client";

import { useId, type ReactNode } from "react";
import { Icon } from "./Icon";
import { cx } from "./cx";

/** One choice out of a few, always visible. Real radio buttons underneath. */
export function Segmented<T extends string | number>({ label, value, options, onChange, disabled, hideLabel, className }: { label: string; value: T; options: { value: T; label: ReactNode; hint?: string }[]; onChange: (v: T) => void; disabled?: boolean; hideLabel?: boolean; className?: string }) {
  const name = useId();
  const hint = options.find((o) => o.value === value)?.hint;
  return (
    <fieldset className={cx("min-w-0", className)} disabled={disabled}>
      <legend className={hideLabel ? "sr-only" : "mb-2 font-display text-[0.95rem] font-semibold"}>{label}</legend>
      <div className="flex bg-raised p-1 cut-tr-10 cut-bl-10">
        {options.map((o) => (
          <label key={String(o.value)} className={cx("relative grid h-9 flex-1 cursor-pointer place-items-center whitespace-nowrap px-3 text-center font-display text-sm font-semibold transition-colors cut-tr-6 cut-bl-6 has-focus-visible:outline-2 has-focus-visible:outline-offset-[-3px]", o.value === value ? "bg-violet text-white" : "text-haze hover:text-chalk", disabled && "cursor-not-allowed opacity-70")}>
            <input type="radio" name={name} className="absolute inset-0 cursor-[inherit] opacity-0" checked={o.value === value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
      {hint && <p className="mt-2 text-sm text-haze">{hint}</p>}
    </fieldset>
  );
}

export function Switch({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="min-w-0">
        <span className="block font-display text-[0.95rem] font-semibold">{label}</span>
        {hint && <span className="mt-0.5 block text-sm text-haze">{hint}</span>}
      </label>
      <span className="relative mt-0.5 block h-7 w-13 shrink-0">
        <input id={id} type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer absolute inset-0 z-10 cursor-pointer opacity-0 disabled:cursor-not-allowed" />
        <span aria-hidden className="absolute inset-0 bg-raised transition-colors cut-8 peer-checked:bg-violet peer-focus-visible:bg-line peer-disabled:opacity-60 peer-checked:peer-focus-visible:bg-violet-hot" />
        <span aria-hidden className="absolute left-1 top-1 h-5 w-5 bg-haze transition-transform duration-150 cut-6 peer-checked:translate-x-6 peer-checked:bg-white" />
      </span>
    </div>
  );
}

export function Stepper({ label, value, min, max, step = 1, format = String, onChange, disabled }: { label: string; value: number; min: number; max: number; step?: number; format?: (v: number) => string; onChange: (v: number) => void; disabled?: boolean }) {
  const btn = "grid size-9 place-items-center bg-raised text-chalk transition-colors cut-6 hover:bg-line disabled:opacity-35";
  return (
    <div className="flex items-center justify-between gap-3" role="group" aria-label={label}>
      <span className="font-display text-[0.95rem] font-semibold">{label}</span>
      <span className="flex items-center gap-1.5">
        <button type="button" className={btn} disabled={disabled || value <= min} onClick={() => onChange(Math.max(min, value - step))} aria-label={`Less: ${label}`}>
          <Icon name="minus" size={16} />
        </button>
        <output className="font-narrow min-w-18 text-center text-lg font-semibold">{format(value)}</output>
        <button type="button" className={btn} disabled={disabled || value >= max} onClick={() => onChange(Math.min(max, value + step))} aria-label={`More: ${label}`}>
          <Icon name="plus" size={16} />
        </button>
      </span>
    </div>
  );
}

export function TextField({ label, hideLabel, error, className, ...rest }: { label: string; hideLabel?: boolean; error?: string } & Omit<React.ComponentProps<"input">, "id">) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "mb-2 block font-display text-[0.95rem] font-semibold"}>
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-e` : undefined}
        className="h-12 w-full bg-raised px-4 text-base text-chalk outline-none placeholder:text-haze/80 cut-tr-10 cut-bl-10 focus-visible:bg-line focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-lilac"
        {...rest}
      />
      {error && (
        <p id={`${id}-e`} className="mt-2 flex items-center gap-1.5 text-sm text-stop">
          <Icon name="warning" size={16} /> {error}
        </p>
      )}
    </div>
  );
}
