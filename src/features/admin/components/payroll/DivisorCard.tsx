import { CalendarCheck, CalendarDays, Clock } from "lucide-react";
import { useId, useState } from "react";
import { Form, useActionData, useNavigation } from "react-router";
import type { adminPayrollAction } from "../../payrollAction";
import { DIVISOR_WORDS, fmtMoney, fmtMonthHead } from "../../payrollFormat";
import type { DivisorConvention, PayrollSettingsView } from "../../payrollViews";
import type { Slice } from "../../slice";
import { Spinner } from "../../../../components/ui/Spinner";
import { LoadFailed } from "../LoadFailed";
import { InfoTip } from "./InfoTip";
import tipStyles from "./InfoTip.module.css";
import styles from "./DivisorCard.module.css";

/**
 * How a day's pay is worked out (28-3, 28-5 D6/D7): the company's one divisor,
 * saved through `PUT /payroll/settings`. Deliberately a form with radios and a
 * Save button — never a save on change, because a money setting must not move
 * on a stray click. The backend audits a real change old → new; saving the
 * current value changes nothing.
 *
 * The three conventions are cards rather than a list, each with what it means
 * and a worked example of the day rate it produces.
 */

const OPTIONS: DivisorConvention[] = ["fixed-26", "fixed-30", "calendar"];

const OPTION_TEXT: Record<
  DivisorConvention,
  { label: string; detail: string; Icon: typeof Clock }
> = {
  "fixed-26": {
    label: "26 days",
    detail: "Monthly salary ÷ 26 (excludes weekly offs)",
    Icon: CalendarCheck,
  },
  "fixed-30": {
    label: "30 days",
    detail: "Monthly salary ÷ 30 (fixed 30-day month)",
    Icon: Clock,
  },
  calendar: {
    label: "Actual days in the month",
    detail: "Monthly salary ÷ 28–31 (calendar days)",
    Icon: CalendarDays,
  },
};

/** The example line: one salary, divided the way the picked convention says. */
const EXAMPLE_SALARY = 30000;

function exampleFor(value: DivisorConvention): string {
  const perDay = (days: number) => fmtMoney((EXAMPLE_SALARY / days).toFixed(2));
  if (value === "fixed-26") return `Example: ₹30,000/mo → ${perDay(26)}/day`;
  if (value === "fixed-30") return `Example: ₹30,000/mo → ${perDay(30)}/day`;
  return `Example: ₹30,000/mo → ${perDay(31)}–${perDay(28)}/day`;
}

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
  const firstMonth = settings.data.firstSalaryMonth;
  return (
    <Form method="post" className={styles.card}>
      <input type="hidden" name="intent" value="divisor-save" />
      <div className={styles.head}>
        <span className={styles.iconChip} aria-hidden="true">
          <CalendarDays size={20} strokeWidth={1.75} />
        </span>
        <h2 className={styles.panelTitle}>How a day&rsquo;s pay is worked out</h2>
        <InfoTip label="What does this setting mean?" title="What is this setting?">
          <span>
            Sometimes an employee takes <b>leave without pay</b>, or joins or leaves in the middle
            of the month. Then we cut some salary. This setting tells us{" "}
            <b>how much one day of salary is</b>: monthly salary divided by the number you pick.
          </span>
          <table className={tipStyles.table}>
            <thead>
              <tr>
                <th scope="col">You pick</th>
                <th scope="col">One day is worth</th>
                <th scope="col">1 day leave cuts</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">26 days</th>
                <td>Salary &divide; 26</td>
                <td>
                  <span className={tipStyles.no}>₹1,000</span>
                </td>
              </tr>
              <tr>
                <th scope="row">30 days</th>
                <td>Salary &divide; 30</td>
                <td>
                  <span className={tipStyles.wait}>₹867</span>
                </td>
              </tr>
              <tr>
                <th scope="row">Actual days</th>
                <td>Salary &divide; days in that month</td>
                <td>
                  <span className={tipStyles.yes}>₹839</span> in a 31-day month
                </td>
              </tr>
            </tbody>
          </table>
          <small>
            Example: salary ₹26,000 a month. Smaller number means bigger cut for each leave day. The
            same rule is used for all employees.
          </small>
        </InfoTip>
        {/* O4 (ledger 1810): the first salary month, once the BE knows it. */}
        {firstMonth !== null && firstMonth !== "" ? (
          <span className={styles.effective}>
            <CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" />
            Effective from {fmtMonthHead(firstMonth)}
          </span>
        ) : null}
      </div>
      <p className={styles.panelLede}>
        Decides how much one day of salary is worth when pay is cut for leave without pay or a part
        month.
      </p>
      {/* Keyed on the saved value so a save moves the checked radio and the
          example with it — the server value is the default, never copied into
          local state (D6). */}
      <Choices
        key={current}
        current={current}
        busy={busy}
        errorMessage={errorMessage}
        saved={saved}
      />
    </Form>
  );
}

/** The three conventions, the example they produce, and the save. Local state
 *  is only the picked radio; the saved value stays the server's. */
function Choices({
  current,
  busy,
  errorMessage,
  saved,
}: {
  current: DivisorConvention;
  busy: boolean;
  errorMessage: string | null;
  saved: boolean;
}) {
  const [picked, setPicked] = useState<DivisorConvention>(current);
  const hintId = useId();
  // Nothing to save until the pick differs from what the server already has,
  // so the button stays disabled and says why (a disabled control always does).
  const unchanged = picked === current;
  return (
    <>
      <fieldset className={styles.fieldset}>
        <legend className={styles.srOnly}>Pick how a day&rsquo;s pay is worked out</legend>
        <div className={styles.options}>
          {OPTIONS.map((value) => {
            const { label, detail, Icon } = OPTION_TEXT[value];
            return (
              <label key={value} className={styles.option}>
                {/* The radio is the first column, aligned with the head row
                    only, so the label keeps the whole second column. */}
                <input
                  type="radio"
                  name="divisorConvention"
                  value={value}
                  defaultChecked={value === current}
                  onChange={() => setPicked(value)}
                  aria-label={DIVISOR_WORDS[value].radio}
                  aria-describedby={`${hintId}-${value}-detail`}
                  className={styles.radio}
                />
                <span className={styles.optionHead}>
                  <span className={styles.optionIcon} aria-hidden="true">
                    <Icon size={18} strokeWidth={1.75} />
                  </span>
                  <span className={styles.optionLabel}>{label}</span>
                  {value === "fixed-26" ? <span className={styles.badge}>Default</span> : null}
                </span>
                <span className={styles.optionDetail} id={`${hintId}-${value}-detail`}>
                  {detail}
                </span>
              </label>
            );
          })}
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
      <div className={styles.divider} aria-hidden="true" />
      <div className={styles.footer}>
        <span className={styles.example}>{exampleFor(picked)}</span>
        <button
          type="submit"
          className={styles.saveButton}
          disabled={busy || unchanged}
          aria-busy={busy ? true : undefined}
          aria-describedby={unchanged && !busy ? hintId : undefined}
        >
          {busy ? <Spinner size={13} /> : null}
          {busy ? "Saving…" : "Save"}
        </button>
        <span id={hintId} className={styles.srOnly}>
          Save is disabled until you pick a different option.
        </span>
      </div>
    </>
  );
}
