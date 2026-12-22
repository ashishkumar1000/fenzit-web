import styles from "./AudienceArt.module.css";

// Isometric illustrations in one hue: three shades of blue plus white, all from tokens.

type Point = [x: number, y: number, z: number];

const iso = ([x, y, z]: Point) =>
  `${((x - y) * 0.866).toFixed(1)},${((x + y) * 0.5 - z).toFixed(1)}`;

const face = (className: string, ...points: Point[]) => (
  <polygon className={className} points={points.map(iso).join(" ")} />
);

/** A block `w` wide, `d` deep and `h` tall, standing at (x, y, z). */
function Block({
  at: [x, y, z],
  size: [w, d, h],
  tone = "mid",
}: {
  at: Point;
  size: Point;
  tone?: "light" | "mid" | "dark";
}) {
  const [a, b, t] = [x + w, y + d, z + h];
  return (
    <g className={styles[tone]}>
      {face(styles.top, [x, y, t], [a, y, t], [a, b, t], [x, b, t])}
      {face(styles.left, [x, b, t], [a, b, t], [a, b, z], [x, b, z])}
      {face(styles.right, [a, y, t], [a, b, t], [a, b, z], [a, y, z])}
    </g>
  );
}

/** A round white badge with a tick, floating above a scene. */
function Tick({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle className={styles.badge} r="14" />
      <path className={styles.tick} d="m-6 0 4 5 8-9" />
    </g>
  );
}

/** A house with a pitched roof. */
function House() {
  return (
    <>
      <Block at={[0, 0, 0]} size={[44, 36, 30]} tone="light" />
      {face(styles.roofFar, [-3, -3, 30], [47, -3, 30], [47, 18, 50], [-3, 18, 50])}
      {face(styles.gable, [44, 0, 30], [44, 36, 30], [44, 18, 49])}
      {face(styles.roofNear, [-3, 18, 50], [47, 18, 50], [47, 39, 30], [-3, 39, 30])}
      {face(styles.door, [16, 36, 18], [28, 36, 18], [28, 36, 0], [16, 36, 0])}
    </>
  );
}

/** Owner: jobs stacked on a board, with progress rising beside them. */
export function OwnerArt() {
  return (
    <svg className={styles.art} viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <g transform="translate(76 42)">
        <Block at={[0, 0, -8]} size={[70, 70, 8]} tone="light" />
        <Block at={[8, 34, 0]} size={[30, 26, 5]} />
        <Block at={[8, 34, 10]} size={[30, 26, 5]} />
        <Block at={[8, 34, 20]} size={[30, 26, 5]} tone="dark" />
        <Block at={[44, 8, 0]} size={[10, 10, 16]} />
        <Block at={[46, 24, 0]} size={[10, 10, 28]} />
        <Block at={[48, 40, 0]} size={[10, 10, 42]} tone="dark" />
      </g>
      <Tick x={52} y={30} />
    </svg>
  );
}

/** Employee: a phone standing on the job site, with the finished steps beside it. */
export function EmployeeArt() {
  return (
    <svg className={styles.art} viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <g transform="translate(80 44)">
        <Block at={[0, 0, -8]} size={[68, 68, 8]} tone="light" />
        <Block at={[14, 14, 0]} size={[38, 7, 58]} tone="dark" />
        {face(styles.screen, [18, 21, 52], [48, 21, 52], [48, 21, 8], [18, 21, 8])}
        {[42, 30, 18].map((z) => (
          <g key={z}>
            {face(styles.line, [23, 21, z + 5], [43, 21, z + 5], [43, 21, z], [23, 21, z])}
          </g>
        ))}
        <Block at={[40, 40, 0]} size={[18, 18, 6]} />
        <Block at={[10, 46, 0]} size={[14, 14, 12]} />
      </g>
      <Tick x={116} y={28} />
    </svg>
  );
}

/** Beside the heading: a job is sent out, the van drives over, the home is done. */
export function JourneyArt() {
  return (
    <svg className={styles.journey} viewBox="0 0 420 140" aria-hidden="true" focusable="false">
      <path className={styles.road} d="M74 92C130 130 150 66 204 88S288 126 332 96" />

      <g transform="translate(58 56)">
        <Block at={[0, 0, -8]} size={[54, 54, 8]} tone="light" />
        <Block at={[6, 18, 0]} size={[38, 6, 48]} />
        {[34, 22, 10].map((z) => (
          <g key={z}>
            {face(styles.line, [12, 24, z + 5], [38, 24, z + 5], [38, 24, z], [12, 24, z])}
          </g>
        ))}
      </g>

      <g transform="translate(200 62)">
        <Block at={[0, 0, 6]} size={[40, 26, 28]} tone="dark" />
        <Block at={[40, 0, 6]} size={[20, 26, 18]} />
        {face(styles.screen, [60, 4, 22], [60, 22, 22], [60, 22, 14], [60, 4, 14])}
        <Block at={[6, 26, 0]} size={[11, 4, 11]} tone="dark" />
        <Block at={[40, 26, 0]} size={[11, 4, 11]} tone="dark" />
      </g>

      <g transform="translate(346 58)">
        <Block at={[-10, -10, -8]} size={[66, 62, 8]} tone="light" />
        <House />
      </g>
      <Tick x={392} y={28} />
    </svg>
  );
}
