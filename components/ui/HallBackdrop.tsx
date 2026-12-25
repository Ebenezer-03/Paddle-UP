/** Fixed background of the hall: grain, one violet lamp, and a faint wire network on the right. */
const NODES: [number, number][] = [
  [30, 40], [120, 16], [210, 70], [320, 30], [70, 150], [170, 170], [280, 140], [360, 200], [40, 270], [140, 300], [250, 260], [330, 320], [90, 400], [200, 390], [300, 430], [380, 90],
];
const LINKS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [0, 4], [1, 4], [2, 5], [4, 5], [2, 6], [3, 6], [5, 6], [6, 7], [3, 15], [15, 7], [4, 8], [5, 8], [5, 9], [8, 9], [6, 10], [5, 10], [9, 10], [7, 11], [10, 11], [8, 12], [9, 12], [9, 13], [12, 13], [10, 13], [11, 14], [13, 14], [10, 14],
];

export function HallBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-hall">
      <div className="absolute -left-40 -top-52 size-[36rem] rounded-full bg-[radial-gradient(circle,#4a2fd0_0%,#2a1c74_32%,transparent_68%)] opacity-60" />
      <div className="absolute -bottom-72 right-[-12rem] size-[44rem] rounded-full bg-[radial-gradient(circle,#3a249c_0%,transparent_65%)] opacity-45" />
      <svg viewBox="0 0 400 450" className="absolute right-0 top-24 h-[34rem] w-auto text-lilac opacity-[0.16]">
        <g stroke="currentColor" strokeWidth=".8">
          {LINKS.map(([a, b]) => (
            <path key={`${a}-${b}`} d={`M${NODES[a].join(" ")}L${NODES[b].join(" ")}`} />
          ))}
        </g>
        {NODES.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x - 2} y={y - 2} width="4" height="4" fill="currentColor" transform={`rotate(45 ${x} ${y})`} />
        ))}
      </svg>
      <div className="hall-grain absolute inset-0" />
    </div>
  );
}
