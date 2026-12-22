import styles from "./HeroArt.module.css";

/** Flat art for the Inspect hero: one person's record under a magnifying
 *  glass, with attendance, job and notice cards around it. Decorative. */
export function InspectHeroArt() {
  return (
    <svg
      className={styles.art}
      viewBox="0 0 440 320"
      width="440"
      height="320"
      aria-hidden="true"
      focusable="false"
    >
      <circle className={styles.halo} cx={224} cy={160} r={150} />
      <circle className={styles.ring} cx={224} cy={160} r={118} />

      {/* Attendance card */}
      <rect className={styles.card} x={24} y={40} width={116} height={96} rx={14} />
      <path className={styles.solid} d="M24 54a14 14 0 0 1 14-14h88a14 14 0 0 1 14 14v10H24Z" />
      {[0, 1, 2, 3, 4, 5].map((day) => (
        <rect
          key={day}
          className={day === 2 ? styles.warn : day < 5 ? styles.good : styles.soft}
          x={38 + (day % 3) * 24}
          y={78 + Math.floor(day / 3) * 24}
          width={16}
          height={16}
          rx={4}
        />
      ))}

      {/* The person's record */}
      <rect className={styles.card} x={108} y={72} width={212} height={212} rx={20} />
      <circle className={styles.soft} cx={214} cy={126} r={32} />
      <circle className={styles.solid} cx={214} cy={118} r={12} />
      <path className={styles.solid} d="M192 147a22 17 0 0 1 44 0a32 32 0 0 1-44 0Z" />
      <rect className={styles.ink} x={162} y={172} width={104} height={10} rx={5} />
      <rect className={styles.soft} x={178} y={192} width={72} height={8} rx={4} />
      <rect className={styles.soft} x={132} y={220} width={164} height={20} rx={10} />
      <rect className={styles.soft} x={132} y={248} width={164} height={20} rx={10} />
      <circle className={styles.good} cx={144} cy={230} r={5} />
      <circle className={styles.warn} cx={144} cy={258} r={5} />
      <path className={styles.line} d="M158 230H240M158 258H216" />

      {/* Job card */}
      <rect className={styles.card} x={300} y={44} width={116} height={76} rx={14} />
      <rect className={styles.solid} x={314} y={66} width={34} height={28} rx={6} />
      <path className={styles.handle} d="M323 66v-6h16v6" />
      <path className={styles.line} d="M358 72H400M358 90H388" />

      {/* Notice badge */}
      <circle className={styles.warn} cx={76} cy={232} r={28} />
      <path className={styles.bell} d="M65 240V229a11 11 0 0 1 22 0v11M61 241H91M71 248h10" />

      {/* Magnifying glass */}
      <path className={styles.grip} d="M372 262L402 294" />
      <circle className={styles.lens} cx={344} cy={232} r={42} />
      <path className={styles.tick} d="M326 233L339 246L364 220" />
    </svg>
  );
}

/** Flat art for the Account hero: a person's access switches beside a shield
 *  and a key. Decorative. */
export function AccountHeroArt() {
  return (
    <svg
      className={styles.art}
      viewBox="0 0 440 320"
      width="440"
      height="320"
      aria-hidden="true"
      focusable="false"
    >
      <circle className={styles.halo} cx={220} cy={160} r={150} />
      <circle className={styles.ring} cx={220} cy={160} r={118} />

      {/* The person's access card */}
      <rect className={styles.card} x={44} y={54} width={236} height={214} rx={20} />
      <circle className={styles.soft} cx={92} cy={106} r={28} />
      <circle className={styles.solid} cx={92} cy={99} r={10} />
      <path className={styles.solid} d="M73 124a19 15 0 0 1 38 0a28 28 0 0 1-38 0Z" />
      <rect className={styles.ink} x={134} y={92} width={108} height={10} rx={5} />
      <rect className={styles.soft} x={134} y={112} width={74} height={8} rx={4} />

      {/* Three access switches */}
      <path className={styles.line} d="M70 166H158M70 200H140M70 234H150" />
      <rect className={styles.good} x={204} y={155} width={48} height={22} rx={11} />
      <circle className={styles.knob} cx={241} cy={166} r={7} />
      <rect className={styles.off} x={204} y={189} width={48} height={22} rx={11} />
      <circle className={styles.knob} cx={215} cy={200} r={7} />
      <rect className={styles.solid} x={204} y={223} width={48} height={22} rx={11} />
      <circle className={styles.knob} cx={241} cy={234} r={7} />

      {/* Shield */}
      <path
        className={styles.solid}
        d="M338 92L394 114V166C394 210 370 238 338 254C306 238 282 210 282 166V114Z"
      />
      <path className={styles.bell} d="M314 168L332 186L364 150" />

      {/* Key badge */}
      <circle className={styles.warn} cx={300} cy={62} r={30} />
      <circle className={styles.bell} cx={290} cy={62} r={8} />
      <path className={styles.bell} d="M298 62H318M311 62v8" />
    </svg>
  );
}

/** Faint scene behind the Account page: rings, dots, shields, keys and people.
 *  Takes its colour from the parent. Decorative. */
export function BackdropArt() {
  return (
    <svg
      className={styles.backdrop}
      viewBox="0 0 600 800"
      width="600"
      height="800"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx={560} cy={60} r={180} />
      <circle cx={560} cy={60} r={120} />
      <circle cx={20} cy={740} r={200} />
      <circle cx={20} cy={740} r={130} />
      {/* Shield */}
      <path d="M470 560l64 26v60c0 50-28 82-64 100-36-18-64-50-64-100v-60ZM442 646l20 20 38-42" />
      {/* Key */}
      <path d="M60 130a34 34 0 1 0 68 0a34 34 0 1 0-68 0M128 130h92M196 130v30M220 130v22" />
      {/* People */}
      <path d="M300 320a26 26 0 1 0 0-52 26 26 0 0 0 0 52ZM254 394a46 46 0 0 1 92 0" />
      <path d="M90 480a18 18 0 1 0 0-36 18 18 0 0 0 0 36ZM58 532a32 32 0 0 1 64 0" />
      {/* Dot grid */}
      <path
        className={styles.dots}
        d="M430 300h.1M460 300h.1M490 300h.1M520 300h.1M430 330h.1M460 330h.1M490 330h.1M520 330h.1M430 360h.1M460 360h.1M490 360h.1M520 360h.1"
      />
    </svg>
  );
}
