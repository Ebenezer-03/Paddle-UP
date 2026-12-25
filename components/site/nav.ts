export const NAV = [
  { href: "/players", label: "Players", note: "Everyone who has played since 2008" },
  { href: "/seasons", label: "Seasons", note: "Champions, tables and every result" },
  { href: "/how-to-play", label: "How to play", note: "The rules in two minutes" },
] as const;

export type NavHref = (typeof NAV)[number]["href"];
