import { Form, useActionData, useNavigation } from "react-router";
import type { adminPayrollAction } from "../../payrollAction";
import { DIVISOR_WORDS } from "../../payrollFormat";
import type { DivisorConvention, PayrollSettingsView } from "../../payrollViews";
import type { Slice } from "../../slice";
import { Spinner } from "../../../../components/ui/Spinner";
import { LoadFailed } from "../LoadFailed";
import styles from "./DivisorCard.module.css";

/**
 * How a day's pay is worked out (28-3, 28-5 D6/D7): the company's one divisor,
 * saved through `PUT /payroll/settings`. Deliberately a form with radios and a
 * Save button — never a save on change, because a money setting must not move
 * on a stray click. The backend audits a real change old → new; saving the
 * current value changes nothing.
 */

const OPTIONS: DivisorConvention[] = ["fixed-26", "fixed-30", "calendar"];

type DivisorResult =
  | { kind: "divisor-save"; state: "done" }
  | { kind: "divisor-save"; state: "error"; message: string };

function isDivisorResult(data: unknown): data is DivisorResult {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { kind?: unknown }).kind === "divisor-save"
  );
}

export function DivisorCard({ settings }: { settings: Slice<PayrollSettingsView> }) {
  const action = useActionData<typeof adminPayrollAction>();
  const busy = useNavigation().state !== "idle";
  if (!settings.ok) {
    return (
      <div className={styles.card}>
        <LoadFailed>We could not load how a day&rsquo;s pay is worked out.</LoadFailed>
      </div>
    );
  }
  const result = action !== undefined && isDivisorResult(action) ? action : null;
  const errorMessage = result !== null && result.state === "error" ? result.message : null;
  const saved = result !== null && result.state === "done";
  const current = settings.data.divisorConvention;
  return (
    <Form method="post" className={styles.card}>
      <h2 className={styles.panelTitle}>How a day&rsquo;s pay is worked out</h2>
      <p className={styles.panelLede}>
        This decides how much one day of salary is worth when pay is cut for leave without pay or a
        part month.
      </p>
      <input type="hidden" name="intent" value="divisor-save" />
      {/* Keyed on the saved value so a save moves the checked radio — the
          server value is the default, never copied into local state (D6). */}
      <fieldset key={current} className={styles.fieldset}>
        <legend className={styles.legend}>Pick how a day&rsquo;s pay is worked out</legend>
        <div className={styles.options}>
          {OPTIONS.map((value) => (
            <label key={value} className={styles.option}>
              <input
                type="radio"
                name="divisorConvention"
                value={value}
                defaultChecked={value === current}
              />
              <span>{DIVISOR_WORDS[value].radio}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {errorMessage !== null ? (
        <p className={styles.errorLine} role="alert">
          {errorMessage}
        </p>
      ) : null}
      {saved ? (
        <p className={styles.savedLine} role="status">
          Saved. The next salary run for the open month uses this.
        </p>
      ) : null}
      <div className={styles.saveRow}>
        <button
          type="submit"
          className={styles.saveButton}
          disabled={busy}
          aria-busy={busy ? true : undefined}
        >
          {busy ? <Spinner size={13} /> : null}
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </Form>
  );
}
