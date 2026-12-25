/**
 * Every sound in the game is synthesised here with Web Audio: nothing to download, nothing to
 * license. The auctioneer's voice is the browser's own speech synthesis.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let murmur: { stop: () => void } | null = null;

// ─────────────────────────────────────────────────────────────── preferences

export interface SoundPrefs {
  fx: boolean;
  voice: boolean;
}

const KEY = "paddle-up:sound";
const DEFAULTS: SoundPrefs = { fx: true, voice: true };
let prefs: SoundPrefs | null = null;
const listeners = new Set<() => void>();

export function soundPrefs(): SoundPrefs {
  if (prefs) return prefs;
  if (typeof window === "undefined") return DEFAULTS;
  try {
    prefs = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<SoundPrefs>) };
  } catch {
    prefs = DEFAULTS;
  }
  return prefs;
}

export function setSoundPrefs(patch: Partial<SoundPrefs>) {
  prefs = { ...soundPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // private mode: the choice still holds for this visit
  }
  if (!prefs.fx) stopMurmur();
  if (!prefs.voice && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  listeners.forEach((l) => l());
}

export function subscribeSound(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export const serverSoundPrefs = () => DEFAULTS;

// ──────────────────────────────────────────────────────────────────── plumbing

function audio(): { c: AudioContext; out: GainNode } | null {
  if (typeof window === "undefined" || !soundPrefs().fx) return null;
  if (!ctx) {
    if (typeof AudioContext === "undefined") return null;
    ctx = new AudioContext();
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -18;
    squash.ratio.value = 5;
    master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(squash).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return { c: ctx, out: master! };
}

function env(c: AudioContext, at: number, peak: number, attack: number, decay: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return g;
}

function tone(o: { type?: OscillatorType; from: number; to?: number; at?: number; peak?: number; attack?: number; decay: number }) {
  const a = audio();
  if (!a) return;
  const at = a.c.currentTime + (o.at ?? 0);
  const osc = a.c.createOscillator();
  const g = env(a.c, at, o.peak ?? 0.2, o.attack ?? 0.004, o.decay);
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.from, at);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + o.decay);
  osc.connect(g).connect(a.out);
  osc.start(at);
  osc.stop(at + (o.attack ?? 0.004) + o.decay + 0.05);
}

function hiss(o: { freq: number; to?: number; q?: number; type?: BiquadFilterType; at?: number; peak?: number; attack?: number; decay: number }) {
  const a = audio();
  if (!a || !noise) return;
  const at = a.c.currentTime + (o.at ?? 0);
  const src = a.c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = a.c.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.freq, at);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, at + (o.attack ?? 0.004) + o.decay);
  const g = env(a.c, at, o.peak ?? 0.2, o.attack ?? 0.004, o.decay);
  src.connect(f).connect(g).connect(a.out);
  src.start(at, Math.random());
  src.stop(at + (o.attack ?? 0.004) + o.decay + 0.05);
}

// ───────────────────────────────────────────────────────────────────── auction

export const sfx = {
  /** A paddle goes up. The pitch climbs with the price; mine is brighter. */
  paddle(mine: boolean, lakh: number) {
    const f = 300 * 2 ** (Math.min(1, Math.log2(1 + lakh / 100) / 5) * 1.2);
    hiss({ freq: 700, to: 2600, q: 0.9, peak: mine ? 0.16 : 0.08, attack: 0.03, decay: 0.1 });
    tone({ type: "triangle", from: f, to: f * 1.5, at: 0.05, peak: mine ? 0.2 : 0.09, decay: 0.13 });
    if (mine) tone({ type: "triangle", from: f * 2, at: 0.12, peak: 0.11, decay: 0.16 });
  },
  pass() {
    tone({ type: "triangle", from: 260, to: 150, peak: 0.1, decay: 0.16 });
  },
  denied() {
    tone({ type: "square", from: 150, to: 120, peak: 0.07, decay: 0.12 });
    tone({ type: "square", from: 140, to: 110, at: 0.13, peak: 0.07, decay: 0.14 });
  },
  tick(last: boolean) {
    hiss({ freq: last ? 2600 : 1800, q: 6, peak: last ? 0.2 : 0.11, decay: 0.035 });
  },
  /** "Going once", "going twice" */
  call(second: boolean) {
    tone({ from: second ? 150 : 190, to: 70, peak: 0.34, decay: 0.3 });
    hiss({ freq: 500, q: 1.4, peak: 0.08, decay: 0.09 });
  },
  gavel() {
    for (const [at, k] of [[0, 1], [0.17, 0.75]] as const) {
      hiss({ freq: 1500, to: 600, q: 2.2, at, peak: 0.5 * k, decay: 0.06 });
      tone({ type: "triangle", from: 420, to: 130, at, peak: 0.42 * k, decay: 0.12 });
      tone({ from: 130, to: 55, at, peak: 0.5 * k, decay: 0.24 });
    }
  },
  /** Applause made of a few hundred separate claps. */
  applause(strength = 1) {
    const a = audio();
    if (!a) return;
    const claps = Math.round(70 + 150 * strength);
    for (let i = 0; i < claps; i++) {
      const t = 0.1 + Math.random() ** 1.5 * (1 + 1.5 * strength);
      hiss({ freq: 900 + Math.random() * 1600, q: 1.6, at: t, peak: 0.018 + Math.random() * 0.03 * strength, attack: 0.001, decay: 0.02 + Math.random() * 0.025 });
    }
  },
  unsold() {
    tone({ type: "triangle", from: 330, to: 294, peak: 0.12, decay: 0.24 });
    tone({ type: "triangle", from: 247, to: 196, at: 0.22, peak: 0.12, decay: 0.4 });
  },
  /** Player walks out. */
  reveal(star: boolean) {
    hiss({ freq: 300, to: 3000, q: 0.7, peak: 0.09, attack: 0.35, decay: 0.2 });
    for (const [i, f] of (star ? [392, 523, 659, 784] : [392, 523]).entries()) tone({ type: "sawtooth", from: f, at: 0.34 + i * 0.07, peak: 0.045, decay: star ? 0.7 : 0.35 });
  },
  card() {
    tone({ type: "triangle", from: 523, peak: 0.16, decay: 0.14 });
    tone({ type: "triangle", from: 784, at: 0.1, peak: 0.16, decay: 0.3 });
  },
  // ─────────────────────────────────────────────────────────────── the season
  bat(hard: boolean) {
    hiss({ freq: hard ? 1900 : 1300, q: 3, peak: hard ? 0.36 : 0.16, attack: 0.001, decay: hard ? 0.05 : 0.035 });
    tone({ type: "triangle", from: hard ? 520 : 380, to: 170, peak: hard ? 0.26 : 0.1, decay: 0.07 });
  },
  wicket() {
    for (let i = 0; i < 3; i++) hiss({ freq: 2400 - i * 420, q: 5, at: i * 0.035, peak: 0.26, attack: 0.001, decay: 0.05 });
    tone({ type: "triangle", from: 240, to: 90, at: 0.02, peak: 0.2, decay: 0.2 });
  },
  roar(strength = 1) {
    hiss({ freq: 480, to: 900, q: 0.6, peak: 0.12 + 0.2 * strength, attack: 0.25, decay: 1 + strength });
    hiss({ freq: 1300, q: 0.8, at: 0.06, peak: 0.05 + 0.07 * strength, attack: 0.3, decay: 0.9 + strength });
  },
  fanfare() {
    const seq: [number, number, number][] = [[392, 0, 0.16], [392, 0.16, 0.16], [392, 0.32, 0.16], [523, 0.48, 0.7], [659, 0.48, 0.7], [466, 1.16, 0.3], [523, 1.5, 1.4], [659, 1.5, 1.4], [784, 1.5, 1.4], [1047, 1.5, 1.4]];
    for (const [f, at, d] of seq) {
      tone({ type: "sawtooth", from: f, at, peak: 0.06, attack: 0.02, decay: d });
      tone({ type: "triangle", from: f, at, peak: 0.09, attack: 0.02, decay: d });
    }
  },
};

/** Low room tone under the auction. Safe to call repeatedly. */
export function startMurmur() {
  if (murmur) return;
  const a = audio();
  if (!a || !noise) return;
  const g = a.c.createGain();
  g.gain.value = 0.0001;
  g.gain.exponentialRampToValueAtTime(0.03, a.c.currentTime + 2);
  const srcs = [320, 520, 840].map((freq, i) => {
    const s = a.c.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    s.playbackRate.value = 0.7 + i * 0.13;
    const f = a.c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = 2.5;
    const lfo = a.c.createOscillator();
    const depth = a.c.createGain();
    lfo.frequency.value = 0.13 + i * 0.09;
    depth.gain.value = freq * 0.25;
    lfo.connect(depth).connect(f.frequency);
    s.connect(f).connect(g);
    s.start(0, i * 0.4);
    lfo.start();
    return [s, lfo] as const;
  });
  g.connect(a.out);
  murmur = {
    stop() {
      const t = a.c.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.0001, t, 0.3);
      srcs.flat().forEach((n) => n.stop(t + 1.5));
    },
  };
}

export function stopMurmur() {
  murmur?.stop();
  murmur = null;
}

// ─────────────────────────────────────────────────────────────── the auctioneer

let voice: SpeechSynthesisVoice | null | undefined;

function pickVoice(): SpeechSynthesisVoice | null {
  const all = speechSynthesis.getVoices();
  if (!all.length) return null; // still loading: use the default this time and look again later
  const rank = (v: SpeechSynthesisVoice) => (/en[-_]IN/i.test(v.lang) ? 4 : /en[-_]GB/i.test(v.lang) ? 3 : /^en/i.test(v.lang) ? 1 : -9) + (/natural|neural|online|premium|enhanced/i.test(v.name) ? 1.5 : 0) + (/prabhat|ravi|ryan|daniel|rishi/i.test(v.name) ? 0.5 : 0);
  voice = [...all].sort((a, b) => rank(b) - rank(a))[0] ?? null;
  return voice;
}

/** Speak a short line. A new line cuts off the previous one unless `queue` is set. */
export function say(text: string, o: { queue?: boolean; rate?: number } = {}) {
  if (typeof speechSynthesis === "undefined" || !soundPrefs().voice) return;
  if (!o.queue) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = voice ?? pickVoice();
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  } else u.lang = "en-IN";
  u.rate = o.rate ?? 1.08;
  u.volume = 0.9;
  speechSynthesis.speak(u);
}

export function hush() {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}
