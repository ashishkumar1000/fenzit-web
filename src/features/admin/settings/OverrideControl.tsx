import styles from "./OverrideControl.module.css";

export type OverrideChoice = "company" | "on" | "off";

const CHOICES: Array<{ value: OverrideChoice; label: string }> = [
  { value: "company", label: "Company" },
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
];

/**
 * A person's own value for one component: three explicit choices, so
 * "inherits the company setting" is visible rather than implied by an empty
 * switch. `null` is the company setting.
 */
export function OverrideControl({
  value,
  name,
  busy = false,
  onChange,
}: {
  value: boolean | null;
  /** The component's visible name, for the group's accessible name. */
  name: string;
  busy?: boolean;
  onChange: (choice: OverrideChoice) => void;
}) {
  const selected: OverrideChoice = value === null ? "company" : value ? "on" : "off";
  return (
    <div className={styles.group} role="group" aria-label={`${name} for this person`}>
      {CHOICES.map((choice) => (
        <button
          key={choice.value}
          type="button"
          className={choice.value === selected ? styles.selected : styles.choice}
          aria-pressed={choice.value === selected}
          disabled={busy}
          onClick={() => onChange(choice.value)}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}
