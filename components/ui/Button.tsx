import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";
import { Icon, type IconName } from "./Icon";

type Variant = "violet" | "ink" | "gold" | "paper" | "line" | "quiet" | "stop";
type Size = "sm" | "md" | "lg";

const VARIANT: Record<Variant, string> = {
  violet: "bg-violet text-white hover:bg-violet-hot",
  ink: "bg-ink text-white hover:bg-[#2a313d]",
  gold: "bg-gold text-ink hover:bg-[#ffd274]",
  paper: "bg-white text-ink hover:bg-mist",
  line: "edge [--fill:var(--surface)] [--edge-w:2px] [--edge:color-mix(in_srgb,currentColor_38%,var(--surface))] hover:[--edge:currentColor]",
  quiet: "bg-transparent hover:bg-current/10",
  stop: "bg-[#c4283a] text-white hover:bg-[#d9374a]",
};
const SIZE: Record<Size, string> = {
  sm: "h-9 px-3.5 text-sm gap-1.5 cut-tr-8 cut-bl-8",
  md: "h-11 px-5 text-[0.95rem] gap-2 cut-tr-10 cut-bl-10",
  lg: "h-14 px-7 text-lg gap-2.5 cut-tr-14 cut-bl-14",
};

export function buttonClass({ variant = "violet", size = "md", className }: { variant?: Variant; size?: Size; className?: string }) {
  return cx(
    "inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-display font-semibold leading-none transition-[background-color,opacity,transform] duration-150 active:translate-y-px disabled:opacity-45 disabled:active:translate-y-0 aria-disabled:opacity-45",
    VARIANT[variant],
    SIZE[size],
    className,
  );
}

interface Common {
  variant?: Variant;
  size?: Size;
  icon?: IconName;
  iconEnd?: IconName;
  children?: ReactNode;
}

const iconSize = { sm: 16, md: 18, lg: 22 } as const;

export function Button({ variant, size = "md", icon, iconEnd, className, children, type = "button", ...rest }: Common & ComponentProps<"button">) {
  return (
    <button type={type} className={buttonClass({ variant, size, className })} {...rest}>
      {icon && <Icon name={icon} size={iconSize[size]} />}
      {children}
      {iconEnd && <Icon name={iconEnd} size={iconSize[size]} />}
    </button>
  );
}

export function ButtonLink({ variant, size = "md", icon, iconEnd, className, children, ...rest }: Common & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass({ variant, size, className })} {...rest}>
      {icon && <Icon name={icon} size={iconSize[size]} />}
      {children}
      {iconEnd && <Icon name={iconEnd} size={iconSize[size]} />}
    </Link>
  );
}

/** Square icon-only button. `label` is required because there is no visible text. */
export function IconButton({ icon, label, size = "md", variant = "quiet", className, ...rest }: { icon: IconName; label: string; size?: "sm" | "md"; variant?: Variant } & Omit<ComponentProps<"button">, "children">) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "inline-grid shrink-0 place-items-center transition-colors duration-150 disabled:opacity-40",
        VARIANT[variant],
        size === "sm" ? "size-9 cut-tr-8 cut-bl-8" : "size-11 cut-tr-10 cut-bl-10",
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={size === "sm" ? 18 : 20} />
    </button>
  );
}
