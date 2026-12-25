"use client";

import { Button, IconButton } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { useSeason } from "./context";
import { useClockState, usePlayhead, type Playhead, type Speed } from "./playhead";
import { indexAt, stopAt, type Timeline } from "./timeline";

const SPEEDS: Speed[] = [1, 2, 4];

/** On to the next thing worth seeing: the next league match, the result of this one, or the next stop. */
export function skipAhead(head: Playhead, timeline: Timeline) {
  const pos = head.pos();
  const stop = timeline.stops[stopAt(timeline, pos)];
  if (stop.kind === "league") return head.seek(timeline.league[indexAt(timeline.league, pos) + 1] ?? stop.end);
  const schedule = stop.kind === "match" ? timeline.schedules.get(stop.match) : undefined;
  const result = schedule ? stop.start + schedule.resultAt : 0;
  head.seek(pos < result ? result : stop.end);
}

export function SpeedPicker({ speed, onSpeed }: { speed: Speed; onSpeed: (s: Speed) => void }) {
  return (
    <div role="group" aria-label="Speed" className="flex bg-raised p-1 cut-tr-8 cut-bl-8">
      {SPEEDS.map((s) => (
        <button key={s} type="button" aria-pressed={speed === s} onClick={() => onSpeed(s)} className={cx("h-9 min-w-9 px-1.5 font-display text-sm font-semibold transition-colors cut-6 sm:min-w-10", speed === s ? "bg-violet text-white" : "text-haze hover:text-chalk")}>
          {s}×
        </button>
      ))}
    </div>
  );
}

/** The viewer's own controls. Touching any of them leaves the shared clock; "Back to live" returns to it. */
export function Transport() {
  const { client, head, book } = useSeason();
  const { timeline } = book;
  const clock = useClockState(head);
  const beforePlayoffs = usePlayhead(head, (p) => p < timeline.playoffsAt);
  const inLeague = usePlayhead(head, (p) => timeline.stops[stopAt(timeline, p)].kind === "league");
  const paused = !clock.live && clock.paused;
  const room = client.mode === "room";
  return (
    <div role="group" aria-label="Playback" className="z-30 flex items-center gap-1.5 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:justify-between max-lg:border-t max-lg:border-line max-lg:bg-panel max-lg:px-3 max-lg:pb-[max(0.5rem,env(safe-area-inset-bottom))] max-lg:pt-2 lg:gap-2">
      {room &&
        (clock.live ? (
          <span className="flex items-center gap-2 px-1 font-display text-sm font-semibold lg:px-2">
            <span aria-hidden className="size-2.5 rounded-full bg-go" /> Live
          </span>
        ) : (
          <Button className="max-sm:px-3" onClick={head.goLive}>
            <span className="max-sm:hidden">Back to live</span>
            <span className="sm:hidden">Live</span>
          </Button>
        ))}
      <IconButton icon={paused ? "play" : "pause"} label={paused ? "Play (Space)" : "Pause (Space)"} variant={paused ? "violet" : "quiet"} onClick={() => head.setPaused(!paused)} />
      <SpeedPicker speed={clock.live ? 1 : clock.speed} onSpeed={head.setSpeed} />
      <Button variant="quiet" className="max-sm:px-2.5" onClick={() => skipAhead(head, timeline)}>
        {inLeague ? "Skip match" : "Skip"}
      </Button>
      {beforePlayoffs && (
        <Button variant="quiet" className="max-sm:px-2.5" onClick={() => head.seek(timeline.playoffsAt)}>
          Play-offs
        </Button>
      )}
      <Button variant="quiet" className={cx("max-sm:px-2.5", beforePlayoffs && "max-lg:hidden")} onClick={() => head.seek(timeline.championsAt)}>
        Final result
      </Button>
    </div>
  );
}
