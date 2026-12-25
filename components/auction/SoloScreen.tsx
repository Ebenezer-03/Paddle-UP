"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { useSoloGame } from "@/lib/net/useSoloGame";
import { GameScreen } from "./GameScreen";
import { HallNotice } from "./HallNotice";

/** The solo auction started on /play, or the one you left behind last time. */
export function SoloScreen() {
  const game = useSoloGame();
  if (game.status === "loading") return <HallNotice busy title="Opening the hall" />;
  if (!game.state)
    return (
      <HallNotice
        title={game.status === "error" ? "That auction could not go on" : game.hasSaved ? "Your auction is waiting" : "The hall is empty"}
        actions={
          <>
            {game.hasSaved && (
              <Button size="lg" icon="play" onClick={game.resume}>
                Carry on bidding
              </Button>
            )}
            <ButtonLink href="/play" size="lg" variant={game.hasSaved ? "line" : "violet"} icon="gavel">
              Start a new auction
            </ButtonLink>
          </>
        }
      >
        <p>
          {game.status === "error"
            ? "The saved game did not match this version, so we had to close it."
            : game.hasSaved
              ? "Nobody has bid since you left. Pick up at the same lot, with the same purse."
              : "There is no auction running here. Take a table and start one."}
        </p>
      </HallNotice>
    );
  return <GameScreen client={game} />;
}
