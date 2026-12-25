"use client";

import { useEffect, useRef } from "react";
import { openStage, type Stage } from "./kit/stage";
import { managerView, type ManagerView } from "./scenes/manager";

export type ManagerMood = "idle" | "bidding" | "leading" | "won" | "lost";

export interface ManagerProps {
  color: string;
  ink: string;
  accent: string;
  /** Franchise code, printed on the paddle. Also decides who the manager is. */
  code: string;
  /** Change it to make the manager raise the paddle. */
  raiseKey: number;
  mood: ManagerMood;
  className?: string;
}

/** The person who runs a franchise, knees up, on a transparent background. */
export default function Manager(props: ManagerProps) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const view = useRef<ManagerView | null>(null);
  const latest = useRef(props);
  const { code, color, ink, accent, className } = props;

  useEffect(() => {
    latest.current = props;
    view.current?.set(props);
    stage.current?.wake(1.8);
  });

  useEffect(() => {
    if (!host.current) return;
    const s = openStage(host.current, {
      alpha: true,
      build: (ctx) => (view.current = managerView(ctx, { ...latest.current, code, color, ink, accent })),
      onGone: () => {
        view.current = null;
      },
    });
    stage.current = s;
    return () => {
      stage.current = null;
      view.current = null;
      s.close();
    };
  }, [code, color, ink, accent]);

  return (
    <div className={className}>
      <div ref={host} data-scene="manager" style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }} />
    </div>
  );
}
