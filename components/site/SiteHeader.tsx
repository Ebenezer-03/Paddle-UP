import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { LogoMark } from "@/components/ui/Logo";
import { cx } from "@/components/ui/cx";
import { NAV, type NavHref } from "./nav";
import { SiteMenu } from "./SiteMenu";

/**
 * Lies on top of a `hero-frame`: the menu and the links inside its top corners, the mark in its
 * notch. Put it first on the page, before <main>.
 */
export function SiteHeader({ here, tone = "ink" }: { here?: NavHref; tone?: "ink" | "white" }) {
  return (
    <header className="absolute inset-x-3 top-3 z-30 sm:inset-x-5 sm:top-5">
      <a href="#main" className="absolute left-1/2 top-14 z-10 -translate-x-1/2 -translate-y-40 whitespace-nowrap bg-ink px-5 py-3 font-display font-semibold text-white cut-tr-10 cut-bl-10 focus:translate-y-0">
        Skip to content
      </a>
      <Link href="/" aria-label="Paddle Up, home" className="absolute left-1/2 top-0 grid h-10 w-10 -translate-x-1/2 place-items-center text-ink sm:w-12">
        <LogoMark size={40} className="-translate-y-1 transition-transform duration-200 hover:-rotate-6" />
      </Link>
      <div className="flex items-center justify-between p-3 sm:p-4">
        <div className="flex items-center gap-1.5 sm:gap-3">
          <SiteMenu here={here} />
          <Link href="/credits" className="whitespace-nowrap bg-paper/90 px-2 max-[350px]:px-1 py-1.5 font-display text-xs font-semibold leading-tight text-ink cut-tr-6 cut-bl-6 hover:bg-paper hover:underline sm:px-3 sm:text-sm">
            <span className="font-medium text-slate max-[400px]:hidden">By </span>Ebenezer S
          </Link>
        </div>
        <nav aria-label="Main" className="flex items-center gap-1">
          <ul className={cx("hidden items-center xl:flex", tone === "white" ? "text-white" : "text-ink")}>
            {NAV.map((n) => (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={n.href === here ? "page" : undefined}
                  className="flex h-11 items-center px-3.5 font-display font-semibold underline-offset-[6px] decoration-2 hover:underline aria-[current=page]:underline"
                >
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
          <ButtonLink href="/play" variant="ink" className="ml-2 max-sm:px-4">
            <span className="sm:hidden">Play</span>
            <span className="max-sm:hidden">Start an auction</span>
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}

