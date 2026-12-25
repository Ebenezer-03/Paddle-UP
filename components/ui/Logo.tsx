import { cx } from "./cx";

/** A raised paddle with the hammer's edge cut into it. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden focusable="false">
      <g transform="rotate(14 20 20)">
        <path d="M17 26h6v12h-6z" fill="currentColor" />
        <path d="M9 2h22l4 4v18l-4 4H9l-4-4V6z" fill="currentColor" />
        <path d="M12 19.500 20 9l8 10.500h-5V24h-6v-4.500z" fill="var(--logo-cut, #fff)" />
      </g>
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={cx("font-stencil uppercase leading-none tracking-[0.01em]", className)}>Paddle Up</span>;
}
