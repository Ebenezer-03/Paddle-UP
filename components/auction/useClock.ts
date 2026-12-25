"use client";

import { useEffect, useState } from "react";
import type { GameClient } from "@/lib/types";

/** Engine time, refreshed every `ms`. Keep it in leaf components: each tick renders its caller. */
export function useClock(client: GameClient, ms: number): number {
  const [t, setT] = useState(() => client.now());
  useEffect(() => {
    const id = setInterval(() => setT(client.now()), ms);
    return () => clearInterval(id);
  }, [client, ms]);
  return t;
}
