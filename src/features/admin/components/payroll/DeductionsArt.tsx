import styles from "./DeductionsArt.module.css";

/**
 * The Modify deductions dialog's header mark, hand-drawn for this dialog: a
 * sheet of company rules with a tuning dial laid over its corner — the
 * system wrote the rule, a person is deliberately adjusting it. Drawn in
 * the console's line weight and palette; the tinted tile behind it belongs
 * to the dialog header.
 */
export function DeductionsArt({ size = 56 }: { size?: number } = {}) {
  return (
    <svg
      className={styles.art}
      style={{ inlineSize: size, blockSize: size }}
      xmlns="http://www.w3.org/2000/svg"
      width="56"
      height="56"
      viewBox="0 0 56 56"
      fill="none"
      aria-hidden="true"
    >
      <g transform="translate(-1 0.3) scale(1.12)">
        <g transform="rotate(-3 24 26)" className={styles.ink}>
          <path d="M11.2 9C18.7 8.1 29.3 7.9 36.5 8.6C37.4 16.4 37.1 28.2 36.7 39.6C28.4 41.1 19.2 41.4 11.8 40.5C10.7 30.4 11.4 19.6 11.2 9Z" />
          <path d="M15.8 16.1C19.9 15.8 24.4 16.1 28.9 15.5" />
          <path d="M15.6 21.7C20.6 21.5 25.6 21.9 30.4 21.2" />
          <path d="M15.7 30.4C20.6 30.2 24.6 30.4 27.2 29.8C29.4 29.3 31 32.2 32.2 34.2" />
        </g>
        <path
          className={styles.dial}
          d="M36.6 32.5C39.4 32.7 41.5 34.8 41.3 38C41.2 40.6 39.3 42.9 36.1 42.8C33.5 42.7 31.3 40.4 31.5 37.5C31.6 34.8 33.3 32.6 36.6 32.5Z"
        />
        <path className={styles.ink} d="M32.4 34.6C33.3 35.5 34 36.4 34.6 37.3" />
      </g>
    </svg>
  );
}
