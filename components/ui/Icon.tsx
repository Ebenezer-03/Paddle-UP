import type { SVGProps } from "react";

/** 24px grid, 2px strokes, mitred corners to match the chamfers. */
const PATHS = {
  bat: "M14.5 3.5 20.5 9.5 11 19 5 19 5 13z M5 19 3 21 M17.5 6.5 19.5 4.5",
  ball: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M8.5 4.2c2 4.8 2 10.800 0 15.600 M15.500 4.200c-2 4.800-2 10.800 0 15.600",
  gloves: "M7 21v-5L4 12V8h2l1 2V4h2.500v5V3H12v6V3h2.500v6V4.500H17V14l-2 3v4z",
  allround: "M13 3 18 8 9 17 4 17 4 12z M18.500 14a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z",
  plane: "M3 13 21 4 15 20 11.500 14z M11.500 14 21 4",
  gavel: "M9 4 15 10 M6 7 12 13 M8 5 5 8 11 14 14 11z M12.500 9.500 21 18 19 20 10.500 11.500 M3 21h10",
  paddle: "M6 3h12v11h-4v7h-4v-7H6z",
  crown: "M4 18V7l4.500 4L12 5l3.500 6L20 7v11z",
  bolt: "M13 2 5 14h6l-1 8 8-12h-6z",
  copy: "M9 9h11v11H9z M5 15H4V4h11v1",
  share: "M12 15V3 M7 8l5-5 5 5 M5 13v8h14v-8",
  link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1 M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  "sound-on": "M4 9v6h4l5 4V5L8 9z M16.500 8.500a5 5 0 0 1 0 7 M19 6a8.500 8.500 0 0 1 0 12",
  "sound-off": "M4 9v6h4l5 4V5L8 9z M16 9.500l5 5 M21 9.500l-5 5",
  voice: "M12 3h0a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5.500 11a6.500 6.500 0 0 0 13 0 M12 17.500V21",
  play: "M7 4v16l13-8z",
  pause: "M7 4h3.500v16H7z M13.500 4H17v16h-3.500z",
  forward: "M4 5v14l8-7z M12 5v14l8-7z",
  "chevron-down": "M5 9l7 7 7-7",
  "chevron-up": "M5 15l7-7 7 7",
  "chevron-right": "M9 5l7 7-7 7",
  "chevron-left": "M15 5l-7 7 7 7",
  "arrow-right": "M4 12h16 M13 5l7 7-7 7",
  "arrow-left": "M20 12H4 M11 5l-7 7 7 7",
  close: "M5 5l14 14 M19 5 5 19",
  search: "M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13z M15.500 15.500 21 21",
  filter: "M3 5h18l-7 8v7l-4-2v-5z",
  sort: "M7 4v16 M3 16l4 4 4-4 M17 20V4 M13 8l4-4 4 4",
  check: "M4 12.500 9.500 18 20 6",
  warning: "M12 3 22 20H2z M12 10v4.500 M12 17v.5",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 11v5.500 M12 7.500V8",
  trophy: "M7 3h10v6a5 5 0 0 1-10 0z M7 5H3v2a4 4 0 0 0 4.500 4 M17 5h4v2a4 4 0 0 1-4.500 4 M12 14v4 M7 21h10l-1.500-3h-7z",
  users: "M9 4a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z M2.500 20v-2l3-3.500h7l3 3.500v2 M16 4.300a3.500 3.500 0 0 1 0 6.400 M18.500 14.800l3 3.200v2",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5.500l3.500 2",
  chat: "M4 4h16v12h-9l-5 4v-4H4z",
  send: "M3 11.500 21 3l-6 18-4-7.500z M11 13.500 21 3",
  star: "M12 3l2.700 5.800 6.300.800-4.600 4.300 1.200 6.300L12 17.100l-5.600 3.100 1.200-6.300L3 9.600l6.300-.800z",
  menu: "M4 7h16 M4 12h11 M4 17h16",
  refresh: "M20 11a8 8 0 1 0-1.500 6 M20 4v7h-7",
  eye: "M2 12l5-6h10l5 6-5 6H7z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  "eye-off": "M2 12l5-6h10l5 6-5 6H7z M4 20 20 4",
  robot: "M5 8h14v11H5z M12 8V4 M9 12.500v2 M15 12.500v2 M2 12v4 M22 12v4",
  plus: "M12 5v14 M5 12h14",
  minus: "M5 12h14",
  drag: "M9 5v.1 M9 12v.1 M9 19v.1 M15 5v.1 M15 12v.1 M15 19v.1",
  download: "M12 3v12 M7 10l5 5 5-5 M4 20h16",
  external: "M14 4h6v6 M20 4 10 14 M18 13v7H4V6h7",
  door: "M6 21V3h12v18 M3 21h18 M14 12v.5",
  calendar: "M4 6h16v14H4z M4 10.500h16 M8 3v5 M16 3v5",
  pin: "M12 21s7-6.500 7-11.500a7 7 0 0 0-14 0C5 14.500 12 21 12 21z M12 7.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, title, ...rest }: { name: IconName; size?: number; title?: string } & Omit<SVGProps<SVGSVGElement>, "name">) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinejoin="miter"
      strokeLinecap="square"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
      {...rest}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
