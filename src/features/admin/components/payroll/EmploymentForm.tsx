import { useFetcher } from "react-router";
// eslint-disable-next-line no-restricted-imports -- the effects hold the dialog's dismiss guard and move focus when the discard prompt opens; no server reads here
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { Briefcase, IdCard, Landmark, UserRound } from "lucide-react";
import type { payrollEmploymentAction } from "../../payrollLoaders";
import type { EmploymentView } from "../../payrollViews";
import { Spinner } from "../../../../components/ui/Spinner";
import { TextInput } from "../../../../components/ui/TextInput";
import { EMPLOYMENT_RESOURCE_PATH } from "../../employmentResource";
import {
  EMPLOYMENT_FIELD_RULES,
  EMPLOYMENT_FIELDS,
  EMPLOYMENT_SECTIONS,
  SECTION_FIELDS,
  SECTION_LABELS,
  type EmploymentField,
  type EmploymentSection,
} from "../../employmentSections";
import dialogStyles from "../JobSettingsDialog.module.css";
import styles from "./EmploymentForm.module.css";
import { EsiNumberField, esiNumberError } from "./EsiNumberField";
import { validateEmployment, type EmploymentErrors } from "./employmentValidation";

/**
 * The employment dialog's body: four sections behind a tab rail, the same
 * fields and the same tri-state save. The rail opens on the section
 * the host asked for (the profile's Add links land on the field they point
 * at), every tab carries its unsaved count, and the footer warns before a
 * close would drop edits. Only the open section is mounted; the values live
 * above it, so switching never loses a keystroke.
 */

const SECTION_ICONS = {
  job: Briefcase,
  personal: UserRound,
  statutory: IdCard,
  bank: Landmark,
} as const;

const asText = (value: string | null): string => value ?? "";

/** DOM id suffix each field renders under (`baseId` + this), used to move
 *  focus to the first invalid field after a submit switches its section. */
const FIELD_INPUT_SUFFIX: Record<EmploymentField, string> = {
  employeeCode: "code",
  joinDate: "join",
  exitDate: "exit",
  designation: "designation",
  department: "department",
  dateOfBirth: "dob",
  fatherName: "father",
  motherName: "mother",
  spouseName: "spouse",
  pan: "pan",
  uanNumber: "uan",
  esiNumber: "esi",
  pfAccountNumber: "pf",
  bankAccountNumber: "account",
  ifscCode: "ifsc",
  bankName: "bank",
};

function seedValues(employment: EmploymentView): Record<EmploymentField, string> {
  const seed = {} as Record<EmploymentField, string>;
  for (const field of EMPLOYMENT_FIELDS) seed[field] = asText(employment[field]);
  return seed;
}

/** The BE's `format` decides the control, not a second local list. */
const fieldType = (field: EmploymentField): "date" | "text" =>
  EMPLOYMENT_FIELD_RULES[field].format === "date" ? "date" : "text";

export function EmploymentForm({
  employment,
  initialSection,
  close,
  setLocked,
  containerRef,
}: {
  employment: EmploymentView;
  initialSection: EmploymentSection;
  close: () => void;
  setLocked?: (locked: boolean) => void;
  /** The shell the form renders into — the form walks up to its `<dialog>`
   *  to catch Esc, which the host binds. */
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  const save = useFetcher<typeof payrollEmploymentAction>();
  const baseId = useId();
  const [values, setValues] = useState<Record<EmploymentField, string>>(() =>
    seedValues(employment),
  );
  // The values the form last saved (or opened with). Dirty checks compare
  // against this, not the stale initial prop, so edits made after a save stay
  // saveable and guarded.
  const [baseline, setBaseline] = useState<Record<EmploymentField, string>>(() =>
    seedValues(employment),
  );
  const [section, setSection] = useState<EmploymentSection>(initialSection);
  const [errors, setErrors] = useState<EmploymentErrors>({});
  // A server refusal belongs to the values that were sent. Editing clears it
  // by remembering which answer was dismissed, without touching the fetcher.
  const [clearedSaveData, setClearedSaveData] = useState<unknown>(undefined);
  const [seenDone, setSeenDone] = useState<unknown>(undefined);
  const [focusField, setFocusField] = useState<EmploymentField | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const submittedRef = useRef<Record<EmploymentField, string> | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const prompted = useRef(false);
  const tabRefs = useRef<Partial<Record<EmploymentSection, HTMLButtonElement | null>>>({});

  const busy = save.state !== "idle";
  const error =
    save.data !== clearedSaveData && save.data?.state === "error" ? save.data.message : null;
  const notFound = save.data?.state === "not-found";
  const baselineView: EmploymentView = { ...employment, ...baseline };

  const dirtyFields = EMPLOYMENT_FIELDS.filter(
    (field) => values[field].trim() !== asText(baseline[field]),
  );
  const dirtyTotal = dirtyFields.length;
  const done = save.data?.state === "done" && save.data !== clearedSaveData && dirtyTotal === 0;
  const dirtyFor = (key: EmploymentSection): number =>
    SECTION_FIELDS[key].filter((field) => dirtyFields.includes(field)).length;
  const codeCleared = asText(baseline.employeeCode) !== "" && values.employeeCode.trim() === "";
  // ESI is deducted only with a 10-digit number; an empty field is fine, a
  // partial one is not, so the save waits for a complete number.
  const esiError = esiNumberError(values.esiNumber);
  // Only warn when the change is real: an employee who never had a joining
  // date is not being taken out of payroll by this edit.
  const joinDateCleared = asText(baseline.joinDate) !== "" && values.joinDate.trim() === "";
  const visibleErrors: EmploymentErrors = { ...errors };
  if (codeCleared) visibleErrors.employeeCode = "The employee code cannot be cleared.";
  const errorCountFor = (key: EmploymentSection): number =>
    SECTION_FIELDS[key].filter((field) => visibleErrors[field] !== undefined).length;
  const errorCount = EMPLOYMENT_FIELDS.filter((field) => visibleErrors[field] !== undefined).length;

  useEffect(() => {
    if (save.data?.state !== "done" || save.data === seenDone) return;
    setSeenDone(save.data);
    const saved = seedValues(save.data.employment);
    setBaseline(saved);
    // Keystrokes typed while the save was in flight belong to the next edit,
    // never overwritten by the response.
    setValues((current) => {
      const submitted = submittedRef.current;
      const unchanged =
        submitted !== null &&
        EMPLOYMENT_FIELDS.every((field) => current[field] === submitted[field]);
      return unchanged ? saved : current;
    });
  }, [save.data, seenDone]);

  useEffect(() => {
    if (focusField === null || !SECTION_FIELDS[section].includes(focusField)) return;
    const input = document.getElementById(`${baseId}-${FIELD_INPUT_SUFFIX[focusField]}`);
    if (input === null) return;
    input.focus();
    setFocusField(null);
  }, [focusField, section, baseId]);

  // The host dialog holds its backdrop/Esc while a save posts or edits are
  // unsaved — a dismiss must never silently drop a change.
  useEffect(() => {
    setLocked?.(!notFound && (busy || (dirtyTotal > 0 && !done)));
    return () => setLocked?.(false);
  }, [busy, dirtyTotal, done, notFound, setLocked]);

  // Esc is a native cancel on the host's dialog, so the form listens there.
  // With edits pending it opens the footer's discard prompt instead of closing.
  useEffect(() => {
    const dialog = containerRef.current?.closest("dialog");
    if (!dialog) return;
    const onCancel = (event: Event) => {
      if (notFound || busy || done || dirtyTotal === 0) return;
      event.preventDefault();
      setConfirmDiscard(true);
    };
    dialog.addEventListener("cancel", onCancel);
    return () => dialog.removeEventListener("cancel", onCancel);
  }, [busy, done, dirtyTotal, notFound, containerRef]);

  useEffect(() => {
    if (confirmDiscard) {
      prompted.current = true;
      keepEditingRef.current?.focus();
    } else if (prompted.current) {
      prompted.current = false;
      cancelRef.current?.focus();
    }
  }, [confirmDiscard]);

  const set = (field: EmploymentField, value: string): void => {
    setValues((current) => ({ ...current, [field]: value }));
    setClearedSaveData(save.data);
    // Cross-field errors clear when either side of the pair changes.
    const related: EmploymentField[] =
      field === "joinDate" || field === "exitDate" ? ["joinDate", "exitDate"] : [field];
    setErrors((current) => {
      if (!related.some((key) => current[key] !== undefined)) return current;
      const next = { ...current };
      for (const key of related) delete next[key];
      return next;
    });
  };

  const requestClose = (): void => {
    if (busy) return;
    if (dirtyTotal > 0 && !done) {
      setConfirmDiscard(true);
      return;
    }
    close();
  };

  const focusTab = (next: EmploymentSection): void => {
    setSection(next);
    tabRefs.current[next]?.focus();
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, key: EmploymentSection): void => {
    const index = EMPLOYMENT_SECTIONS.indexOf(key);
    let next: EmploymentSection | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      next = EMPLOYMENT_SECTIONS[(index + 1) % EMPLOYMENT_SECTIONS.length] ?? null;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      next =
        EMPLOYMENT_SECTIONS[
          (index - 1 + EMPLOYMENT_SECTIONS.length) % EMPLOYMENT_SECTIONS.length
        ] ?? null;
    } else if (event.key === "Home") {
      next = EMPLOYMENT_SECTIONS[0] ?? null;
    } else if (event.key === "End") {
      next = EMPLOYMENT_SECTIONS[EMPLOYMENT_SECTIONS.length - 1] ?? null;
    }
    if (next === null) return;
    event.preventDefault();
    focusTab(next);
  };

  const submit = (): void => {
    const found = validateEmployment(values, baselineView);
    const firstSection = EMPLOYMENT_SECTIONS.find((key) =>
      SECTION_FIELDS[key].some((field) => found[field] !== undefined),
    );
    if (firstSection !== undefined) {
      // Point at the first bad field, switch to its section and focus it;
      // the other invalid sections carry their own marker on the rail.
      const firstField =
        SECTION_FIELDS[firstSection].find((field) => found[field] !== undefined) ?? null;
      setClearedSaveData(save.data);
      setErrors(found);
      setSection(firstSection);
      setFocusField(firstField);
      return;
    }
    setErrors({});
    const body = new FormData();
    body.set("userId", employment.userId);
    for (const field of EMPLOYMENT_FIELDS) {
      const next = values[field].trim();
      // Only the fields that differ ride the request — the BE's tri-state
      // contract: absent = leave alone, empty = clear.
      if (next !== asText(baseline[field])) body.set(field, next);
    }
    if (body.has("employeeCode") && body.get("employeeCode") === "") return;
    submittedRef.current = { ...values };
    void save.submit(body, { method: "post", action: EMPLOYMENT_RESOURCE_PATH });
  };

  const rail = (
    <div className={styles.rail} role="tablist" aria-label="Employment details sections">
      {EMPLOYMENT_SECTIONS.map((key) => {
        const Icon = SECTION_ICONS[key];
        // Saved values are the baseline now; the counts speak for pending
        // edits only, so they clear the moment the save lands.
        const count = done ? 0 : dirtyFor(key);
        const errorsHere = errorCountFor(key);
        const label = SECTION_LABELS[key];
        const selected = section === key;
        const ariaLabel = [label];
        if (count > 0) ariaLabel.push(`${count} unsaved ${count === 1 ? "change" : "changes"}`);
        if (errorsHere > 0) {
          ariaLabel.push(
            `${errorsHere} ${errorsHere === 1 ? "field needs" : "fields need"} fixing`,
          );
        }
        return (
          <button
            key={key}
            ref={(element) => {
              tabRefs.current[key] = element;
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${key}`}
            aria-selected={selected}
            aria-controls={`${baseId}-panel`}
            tabIndex={selected ? 0 : -1}
            className={styles.tab}
            onClick={() => setSection(key)}
            onKeyDown={(event) => onTabKeyDown(event, key)}
            aria-label={ariaLabel.join(", ")}
          >
            <Icon className={styles.tabIcon} size={16} strokeWidth={2} aria-hidden="true" />
            {label}
            {errorsHere > 0 ? (
              <span className={styles.tabError} aria-hidden="true">
                !
              </span>
            ) : null}
            {count > 0 ? (
              <span className={styles.tabCount} aria-hidden="true">
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );

  if (notFound) {
    return (
      <>
        {rail}
        <div className={styles.body}>
          <p className={styles.notFound} role="alert">
            This person is not on the team any more.
          </p>
        </div>
        <footer className={styles.footer}>
          <div className={styles.footerActions}>
            <button
              type="button"
              className={`${dialogStyles.saveButton} ${styles.footerButton}`}
              onClick={close}
            >
              Close
            </button>
          </div>
        </footer>
      </>
    );
  }

  const note = done
    ? "Saved. The profile now shows the current details."
    : dirtyTotal === 0
      ? "Change a field to save. Emptying one clears it."
      : `${dirtyTotal} ${dirtyTotal === 1 ? "change" : "changes"} ready. Emptying a field clears it.`;

  return (
    <>
      {rail}
      <div
        className={styles.body}
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-tab-${section}`}
        tabIndex={-1}
      >
        <div className={styles.panel}>
          <div className={styles.fieldGrid}>{renderFields(section)}</div>
        </div>
      </div>
      <footer className={styles.footer}>
        {confirmDiscard ? (
          <>
            <div className={styles.footerText}>
              <p className={styles.confirmText} role="alert">
                Discard your changes?
              </p>
            </div>
            <div className={styles.footerActions}>
              <button
                ref={keepEditingRef}
                type="button"
                className={`${dialogStyles.quietButton} ${styles.footerButton}`}
                onClick={() => setConfirmDiscard(false)}
              >
                Keep editing
              </button>
              <button
                type="button"
                className={`${styles.discardButton} ${styles.footerButton}`}
                onClick={close}
              >
                Discard changes
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={styles.footerText}>
              {error !== null ? (
                <p id={`${baseId}-save-problem`} className={styles.footerProblem} role="alert">
                  {error}
                </p>
              ) : codeCleared ? (
                <p id={`${baseId}-save-problem`} className={styles.footerProblem}>
                  The employee code cannot be cleared.
                </p>
              ) : esiError !== null ? (
                <p id={`${baseId}-save-problem`} className={styles.footerNote}>
                  Finish the ESI number to save.
                </p>
              ) : errorCount > 0 ? (
                <p id={`${baseId}-save-problem`} className={styles.footerProblem} role="alert">
                  Check the highlighted fields and try again.
                </p>
              ) : (
                <p
                  id={`${baseId}-save-note`}
                  className={done ? dialogStyles.savedMark : styles.footerNote}
                  role={done ? "status" : undefined}
                >
                  {note}
                </p>
              )}
            </div>
            <div className={styles.footerActions}>
              <button
                ref={cancelRef}
                type="button"
                className={`${dialogStyles.quietButton} ${styles.footerButton}`}
                onClick={requestClose}
                disabled={busy}
              >
                {done ? "Close" : "Cancel"}
              </button>
              {done ? null : (
                <button
                  type="button"
                  className={`${dialogStyles.saveButton} ${styles.footerButton}`}
                  onClick={submit}
                  disabled={
                    busy || codeCleared || esiError !== null || dirtyTotal === 0 || errorCount > 0
                  }
                  aria-busy={busy ? true : undefined}
                  aria-describedby={
                    error !== null || codeCleared || esiError !== null || errorCount > 0
                      ? `${baseId}-save-problem`
                      : `${baseId}-save-note`
                  }
                >
                  {busy ? <Spinner size={13} /> : null}
                  {busy ? "Saving…" : "Save"}
                </button>
              )}
            </div>
          </>
        )}
      </footer>
    </>
  );

  function renderFields(key: EmploymentSection): ReactNode {
    switch (key) {
      case "job":
        return (
          <>
            <TextInput
              id={`${baseId}-code`}
              variant="floating"
              label="Employee code"
              value={values.employeeCode}
              onChange={(value) => set("employeeCode", value)}
              maxLength={EMPLOYMENT_FIELD_RULES.employeeCode.maxLength}
              error={visibleErrors.employeeCode}
            />
            <TextInput
              id={`${baseId}-join`}
              variant="floating"
              label="Joining date"
              type={fieldType("joinDate")}
              value={values.joinDate}
              onChange={(value) => set("joinDate", value)}
              error={visibleErrors.joinDate}
              hint={joinDateCleared ? "This employee will be left out of salary runs." : undefined}
            />
            <TextInput
              id={`${baseId}-exit`}
              variant="floating"
              label="Leaving date"
              type={fieldType("exitDate")}
              value={values.exitDate}
              onChange={(value) => set("exitDate", value)}
              error={visibleErrors.exitDate}
            />
            <TextInput
              id={`${baseId}-designation`}
              variant="floating"
              label="Designation"
              value={values.designation}
              onChange={(value) => set("designation", value)}
              maxLength={EMPLOYMENT_FIELD_RULES.designation.maxLength}
              error={visibleErrors.designation}
            />
            <div className={styles.fieldWide}>
              <TextInput
                id={`${baseId}-department`}
                variant="floating"
                label="Department"
                value={values.department}
                onChange={(value) => set("department", value)}
                maxLength={EMPLOYMENT_FIELD_RULES.department.maxLength}
                error={visibleErrors.department}
              />
            </div>
          </>
        );
      case "personal":
        return (
          <>
            <TextInput
              id={`${baseId}-dob`}
              variant="floating"
              label="Date of birth"
              type={fieldType("dateOfBirth")}
              value={values.dateOfBirth}
              onChange={(value) => set("dateOfBirth", value)}
              error={visibleErrors.dateOfBirth}
            />
            <TextInput
              id={`${baseId}-father`}
              variant="floating"
              label="Father's name"
              value={values.fatherName}
              onChange={(value) => set("fatherName", value)}
              maxLength={EMPLOYMENT_FIELD_RULES.fatherName.maxLength}
              error={visibleErrors.fatherName}
            />
            <TextInput
              id={`${baseId}-mother`}
              variant="floating"
              label="Mother's name"
              value={values.motherName}
              onChange={(value) => set("motherName", value)}
              maxLength={EMPLOYMENT_FIELD_RULES.motherName.maxLength}
              error={visibleErrors.motherName}
            />
            <TextInput
              id={`${baseId}-spouse`}
              variant="floating"
              label="Spouse's name"
              value={values.spouseName}
              onChange={(value) => set("spouseName", value)}
              maxLength={EMPLOYMENT_FIELD_RULES.spouseName.maxLength}
              error={visibleErrors.spouseName}
            />
          </>
        );
      case "statutory":
        return (
          <>
            <TextInput
              id={`${baseId}-pan`}
              variant="floating"
              label="PAN"
              value={values.pan}
              onChange={(value) => set("pan", value.toUpperCase())}
              maxLength={EMPLOYMENT_FIELD_RULES.pan.maxLength}
              hint="Ten characters, like ABCPE1234F."
              error={visibleErrors.pan}
            />
            <TextInput
              id={`${baseId}-uan`}
              variant="floating"
              label="UAN"
              value={values.uanNumber}
              onChange={(value) => set("uanNumber", value)}
              maxLength={EMPLOYMENT_FIELD_RULES.uanNumber.maxLength}
              hint="PF is deducted only when the PF account number is filled in too."
              error={visibleErrors.uanNumber}
            />
            <EsiNumberField
              id={`${baseId}-esi`}
              value={values.esiNumber}
              onChange={(value) => set("esiNumber", value)}
            />
            <div className={styles.fieldWide}>
              <TextInput
                id={`${baseId}-pf`}
                variant="floating"
                label="PF account number"
                value={values.pfAccountNumber}
                onChange={(value) => set("pfAccountNumber", value)}
                maxLength={EMPLOYMENT_FIELD_RULES.pfAccountNumber.maxLength}
                hint="Like PY/ABC/12345/000. PF needs the UAN as well."
                error={visibleErrors.pfAccountNumber}
              />
            </div>
          </>
        );
      case "bank":
        return (
          <>
            <div className={styles.fieldWide}>
              <TextInput
                id={`${baseId}-account`}
                variant="floating"
                label="Account number"
                value={values.bankAccountNumber}
                onChange={(value) => set("bankAccountNumber", value)}
                maxLength={EMPLOYMENT_FIELD_RULES.bankAccountNumber.maxLength}
                error={visibleErrors.bankAccountNumber}
              />
            </div>
            <TextInput
              id={`${baseId}-ifsc`}
              variant="floating"
              label="IFSC"
              value={values.ifscCode}
              onChange={(value) => set("ifscCode", value.toUpperCase())}
              maxLength={EMPLOYMENT_FIELD_RULES.ifscCode.maxLength}
              hint="Eleven characters, like HDFC0001234."
              error={visibleErrors.ifscCode}
            />
            <TextInput
              id={`${baseId}-bank`}
              variant="floating"
              label="Bank name"
              value={values.bankName}
              onChange={(value) => set("bankName", value)}
              maxLength={EMPLOYMENT_FIELD_RULES.bankName.maxLength}
              error={visibleErrors.bankName}
            />
          </>
        );
    }
  }
}
