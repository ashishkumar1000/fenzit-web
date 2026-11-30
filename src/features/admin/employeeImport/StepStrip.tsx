import { Check } from "lucide-react";
import styles from "./StepStrip.module.css";

export type StepState = "done" | "current" | "next";
export type Step = { label: string; state: StepState };

/**
 * The three steps of the import. Done carries a check, current a primary
 * underline, next stays muted (DESIGN: one bold element per screen).
 */
export function StepStrip({
  steps,
  label,
  variant = "plain",
}: {
  steps: Step[];
  label: string;
  /** The batch screens put the strip in its own card, as the design shows. */
  variant?: "plain" | "card";
}) {
  return (
    <ol className={styles.list} data-variant={variant} aria-label={label}>
      {steps.map((step, index) => (
        <li key={step.label} className={styles.item} data-state={step.state}>
          {step.state === "done" ? (
            <Check size={14} strokeWidth={2.5} className={styles.check} aria-hidden="true" />
          ) : null}
          <span className={styles.mark} aria-hidden="true">
            {index + 1}
          </span>
          <span className={styles.label}>{step.label}</span>
          {step.state === "done" ? <span className={styles.sr}>Completed</span> : null}
          {step.state === "current" ? <span className={styles.sr}>Current step</span> : null}
        </li>
      ))}
    </ol>
  );
}
