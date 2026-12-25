"use client";

import { useEffect, useState } from "react";
import { hammerCall } from "@/lib/auction/rules";
import type { GameClient } from "@/lib/types";

/** "open" | "once" | "twice" | null, re-rendering only when it changes. */
export function useHammerCall(client: GameClient) {
  const read = () => (client.state ? hammerCall(client.state, client.now()) : null);
  const [call, setCall] = useState(read);
  useEffect(() => {
    const update = () => setCall(client.state ? hammerCall(client.state, client.now()) : null);
    update();
    const id = setInterval(update, 80);
    return () => clearInterval(id);
  }, [client]);
  return call;
}
