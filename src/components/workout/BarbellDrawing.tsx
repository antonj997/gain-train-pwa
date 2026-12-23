/** Each plate's height and width in the drawing; its colour is a token. */
const SIZE: Record<number, [height: number, width: number]> = {
  25: [28, 6],
  20: [28, 5],
  15: [25, 5],
  10: [21, 4],
  5: [16, 4],
  2.5: [13, 3],
  1.25: [10, 3],
};
const GAP = 1;
const MIDDLE = 30;
const SLEEVE = 34;
const WIDTH = MIDDLE + 2 * SLEEVE;

/**
 * The bar from the front with the plates on both sides, in the plates' usual
 * colours. The words beside it say the same, so it is hidden from
 * assistive technology.
 */
export default function BarbellDrawing({
  plates,
}: {
  /** Plates per side, heaviest (innermost) first. */
  plates: readonly number[];
}) {
  // Many plates get thinner so the bar never grows.
  const total = plates.reduce((sum, p) => sum + SIZE[p][1] + GAP, 0);
  const scale = Math.min(1, (SLEEVE - 5) / Math.max(1, total));
  let at = 2;
  const drawn = plates.map((plate) => {
    const [height, width] = SIZE[plate];
    const item = { plate, height, x: at, width: width * scale };
    at += (width + GAP) * scale;
    return item;
  });
  return (
    <svg
      className="barbell-drawing"
      width={WIDTH}
      height={28}
      viewBox={`0 0 ${WIDTH} 28`}
      aria-hidden="true"
    >
      <rect className="barbell-bar" x="0" y="12.5" width={WIDTH} height="3" />
      {[1, -1].map((side) => (
        <g
          key={side}
          transform={
            side === 1
              ? `translate(${SLEEVE + MIDDLE} 0)`
              : `translate(${SLEEVE} 0) scale(-1 1)`
          }
        >
          <rect className="barbell-bar" x="-1" y="9" width="2" height="10" />
          {drawn.map(({ plate, height, x, width }, i) => (
            <rect
              key={i}
              className="barbell-plate"
              style={{
                fill: `var(--gt-plate-${String(plate).replace(".", "-")})`,
              }}
              x={x}
              y={14 - height / 2}
              width={width}
              height={height}
              rx={Math.min(1.5, width / 2)}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
