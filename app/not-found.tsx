import type { Metadata } from "next";
import { PageFrame, pageTitle } from "@/components/site/PageFrame";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="relative flow-root">
      <SiteHeader />
      <main id="main">
        <PageFrame field="sand" seed="unsold" className="pb-28 sm:pb-44">
          <p aria-hidden className="mb-8 inline-block -rotate-3 bg-ink px-6 py-3 font-stencil text-4xl leading-none text-white cut-12 sm:text-6xl">
            Unsold
          </p>
          <h1 className={pageTitle}>
            No bids for <br className="max-sm:hidden" />
            this page
          </h1>
          <p className="mt-5 max-w-[32rem] text-lg sm:text-xl">There is nothing at this address. It may have moved, or the link may have lost a letter on the way.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/" variant="ink" size="lg">
              Go to the front page
            </ButtonLink>
            <ButtonLink href="/players" variant="paper" size="lg">
              Search the players
            </ButtonLink>
          </div>
        </PageFrame>
      </main>
      <SiteFooter />
    </div>
  );
}
