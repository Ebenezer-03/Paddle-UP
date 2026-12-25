import { cx } from "./cx";

/** Overall rating plate. Pass null in blind games. */
export function Rating({ value, size = "md", className }: { value: number | null; size?: "sm" | "md" | "lg"; className?: string }) {
  const tone = value === null ? "bg-raised text-haze" : value >= 90 ? "bg-gold text-ink" : value >= 80 ? "bg-lilac text-ink" : value >= 70 ? "bg-chalk text-ink" : "bg-line text-chalk";
  const box = size === "lg" ? "size-14 text-2xl cut-tr-12 cut-bl-12" : size === "md" ? "size-10 text-lg cut-tr-8 cut-bl-8" : "h-6 w-8 text-sm cut-tr-6 cut-bl-6";
  return (
    <span className={cx("inline-grid shrink-0 place-items-center font-display font-bold leading-none", tone, box, className)} aria-label={value === null ? "Rating hidden" : `Rated ${value}`}>
      {value ?? "?"}
    </span>
  );
}
