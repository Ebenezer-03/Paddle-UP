"use client";

import { useEffect } from "react";
import { PageFrame, pageTitle } from "@/components/site/PageFrame";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Button, ButtonLink } from "@/components/ui/Button";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="relative flow-root pb-12">
      <SiteHeader />
      <main id="main">
        <PageFrame field="mist" seed="dropped" className="pb-28 sm:pb-44">
          <h1 className={pageTitle}>
            We dropped <br className="max-sm:hidden" />
            that one
          </h1>
          <p className="mt-5 max-w-[32rem] text-lg sm:text-xl">Something on our side went wrong while this page was loading. Trying again often works.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button variant="ink" size="lg" icon="refresh" onClick={retry}>
              Try again
            </Button>
            <ButtonLink href="/" variant="paper" size="lg">
              Go to the front page
            </ButtonLink>
          </div>
          {error.digest && <p className="nums mt-8 text-[0.95rem]">If you report this, mention {error.digest}.</p>}
        </PageFrame>
      </main>
    </div>
  );
}
