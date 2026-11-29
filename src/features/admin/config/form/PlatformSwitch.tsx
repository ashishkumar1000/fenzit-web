import styles from "./PlatformSwitch.module.css";

export type Platform = "android" | "ios";

/**
 * Android | iOS segmented control built from native radios (arrow keys work),
 * with a thumb that slides. A dot marks a platform that has a field error.
 */
export function PlatformSwitch({
  value,
  onChange,
  errors,
}: {
  value: Platform;
  onChange: (p: Platform) => void;
  errors: Record<Platform, boolean>;
}) {
  return (
    <div className={styles.switch} role="radiogroup" aria-label="Platform" data-value={value}>
      <span className={styles.thumb} aria-hidden="true" />
      {(["android", "ios"] as const).map((p) => (
        <label key={p} className={value === p ? styles.optionOn : styles.option}>
          <input
            className={styles.radio}
            type="radio"
            name="platform-view"
            value={p}
            checked={value === p}
            onChange={() => onChange(p)}
          />
          {p === "android" ? "Android" : "iOS"}
          {errors[p] ? (
            <span className={styles.errorDot} role="img" aria-label="has a problem to fix" />
          ) : null}
        </label>
      ))}
    </div>
  );
}
