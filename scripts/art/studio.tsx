/** Browser side of the art pipeline: mounts one scene full-window and lets the script step it. */
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import type { ReactNode } from "react";
import { openStage } from "../../components/three/kit/stage";
import { cards } from "./cards";
import { sheets } from "./sheets";
import { shots } from "./shots";

globalThis.__paddleStudio ??= { manual: true, ratio: 2, quality: 1, probes: [] };

let root: Root | null = null;
const show = (node: ReactNode): void => {
  const host = document.getElementById("root");
  if (!host) return;
  root ??= createRoot(host);
  flushSync(() => root?.render(node));
};

export function mountSheet(name: string): void {
  const [scene, ...rest] = name.split("~");
  if (shots[scene]) {
    show(shots[scene](rest.join("~")));
    return;
  }
  root?.unmount();
  root = null;
  const host = document.getElementById("root");
  if (!host) return;
  host.dataset.scene = name;
  openStage(host, { build: sheets[name](), exposure: 1, alpha: name in cards });
}
export function unmountSheet(): void {
  root?.unmount();
  root = null;
}
Object.assign(globalThis, { mountSheet, unmountSheet });
