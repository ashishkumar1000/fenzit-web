import styles from "./Switch.module.css";

/**
 * The console's switch — a `role="switch"` button, the same pattern the leave
 * type editor ships. Not the platform's `<input type="checkbox" switch>`:
 * that is not Baseline Widely, and no polyfill is added. The accessible name
 * carries the component AND its state, so a screen reader hears
 * "Payslips, on" rather than a bare "Payslips".
 */
export function Switch({
  checked,
  name,
  busy = false,
  disabled = false,
  onChange,
}: {
  checked: boolean;
  /** The component's visible name, e.g. "Payslips". */
  name: string;
  busy?: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${name}, ${checked ? "on" : "off"}`}
      className={styles.track}
      data-on={checked ? "" : undefined}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.knob} aria-hidden="true" />
    </button>
  );
}
