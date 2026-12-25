import type { Metadata } from "next";
import { Suspense } from "react";
import { PLAYER_COUNT, SEASONS, FIRST_SEASON } from "@/components/site/data";
import { EMPTY, pack } from "@/components/site/explore";
import { PageFrame, pageTitle } from "@/components/site/PageFrame";
import { ExplorerView, PlayerExplorer } from "@/components/site/PlayerExplorer";
import { SiteHeader } from "@/components/site/SiteHeader";
import { PLAYERS } from "@/lib/players";
import { DEFUNCT, TEAMS } from "@/lib/teams";

export const metadata: Metadata = {
  title: "Players",
  description: `All ${PLAYER_COUNT} players to appear in the IPL since ${FIRST_SEASON}, with ratings, career figures and season-by-season records. Search by name, or filter by role, country and franchise.`,
  alternates: { canonical: "/players" },
};

const teams = [...Object.values(TEAMS), ...Object.values(DEFUNCT)].map(({ id, name }) => ({ id, name }));

export default function PlayersPage() {
  const players = PLAYERS.map(pack);
  return (
    <>
      <SiteHeader here="/players" />
      <main id="main">
        <PageFrame field="sky" seed="players" className="pb-24 sm:pb-32">
          <h1 className={pageTitle}>
            {PLAYER_COUNT} players, <br className="max-sm:hidden" />
            one purse
          </h1>
          <p className="mt-5 max-w-[34rem] text-lg sm:text-xl">Everyone to appear in the IPL&apos;s {SEASONS.length} seasons, rated from every ball they bowled or faced.</p>
        </PageFrame>
        <Suspense fallback={<ExplorerView players={players} teams={teams} query={EMPTY} />}>
          <PlayerExplorer players={players} teams={teams} />
        </Suspense>
      </main>
    </>
  );
}
