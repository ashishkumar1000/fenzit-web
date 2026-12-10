import { Form, useActionData, useFetcher, useNavigation } from "react-router";
import { useId, useRef, useState } from "react";
import type { adminPayrollAction } from "../../payrollAction";
import type { SalaryComponentView } from "../../payrollViews";
import { Spinner } from "../../../../components/ui/Spinner";
import { TextInput } from "../../../../components/ui/TextInput";
import { DataTable, type TableCell } from "../Table";
import dialogStyles from "../JobSettingsDialog.module.css";
import styles from "./ComponentsPanel.module.css";
import { LoadFailed } from "../LoadFailed";
import { EmptyState } from "../EmptyState";

/**
 * The Components tab: the company's salary component library — the names
 * payslips print and the structures reference. Exactly one component is
 * Basic (the PF base and every structure's anchor); deactivation keeps the
 * name on old revisions but hides it from new structure lines. Every domain
 * rule is the BE's — the dialogs here only check wire shape and render the
 * BE's plain-English refusals.
 */

const COMPONENTS_EMPTY_TITLE = "No salary components have been added yet.";
const COMPONENTS_EMPTY_GUIDANCE =
  "Please add Basic Salary first. Every employee's salary structure needs it.";

export function ComponentsPanel({
  components,
}: {
  components: { ok: true; data: SalaryComponentView[] } | { ok: false };
}) {
  if (!components.ok) {
    return (
      <div className={styles.card}>
        <LoadFailed>We could not load the salary components.</LoadFailed>
      </div>
    );
  }
  const rows = components.data;
  const tableRows: TableCell[][] = rows.map((component) => [
    { text: component.name },
    { text: component.isBasic ? "Basic" : "" },
    { text: component.active ? "Active" : "Inactive", status: true },
    { text: "Edit component", node: <ComponentEditControl component={component} /> },
  ]);
  return (
    <div className={styles.card}>
      <div className={styles.panelHead}>
        <div className={styles.panelIntro}>
          <h2 className={styles.panelTitle}>Salary components</h2>
          <p className={styles.panelLede}>
            Salary components are the different parts that make up an employee's salary. For
            example: Basic Salary, House Rent Allowance, Travel Allowance and Bonus. Every salary
            structure must have Basic Salary.
          </p>
        </div>
        <AddComponentControl />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          art="setup"
          title={COMPONENTS_EMPTY_TITLE}
          description={COMPONENTS_EMPTY_GUIDANCE}
        />
      ) : (
        <DataTable columns={["Component name", "Basic", "Status", "Actions"]} rows={tableRows} />
      )}
    </div>
  );
}

type ComponentIntentResult =
  | { kind: "component-create" | "component-update"; state: "done"; componentId?: string }
  | {
      kind: "component-create" | "component-update";
      state: "error";
      componentId?: string;
      message: string;
    };

function asResult(data: unknown, kind: string): ComponentIntentResult | null {
  if (typeof data !== "object" || data === null) return null;
  const candidate = data as ComponentIntentResult;
  return candidate.kind === kind ? candidate : null;
}

/** The header's add control. The dialog stays mounted; the form inside
 *  remounts per open, so a reopened dialog never shows the last save's mark. */
function AddComponentControl() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [openCount, setOpenCount] = useState(0);
  return (
    <>
      <button
        type="button"
        className={styles.addButton}
        onClick={() => {
          setOpenCount((count) => count + 1);
          dialogRef.current?.showModal();
        }}
        aria-haspopup="dialog"
      >
        Add Salary Component
      </button>
      <dialog
        ref={dialogRef}
        className={dialogStyles.dialog}
        aria-label="Add Salary Component"
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        {openCount > 0 ? (
          <AddComponentForm key={openCount} close={() => dialogRef.current?.close()} />
        ) : null}
      </dialog>
    </>
  );
}

function AddComponentForm({ close }: { close: () => void }) {
  const fetcher = useFetcher<typeof adminPayrollAction>();
  const titleId = useId();
  const [name, setName] = useState("");
  const [isBasic, setIsBasic] = useState(false);
  const busy = fetcher.state !== "idle";
  const result = asResult(fetcher.data, "component-create");
  const ready = name.trim() !== "";
  if (result !== null && result.state === "done") {
    return (
      <div className={dialogStyles.dialogForm}>
        <h3 id={titleId} className={dialogStyles.dialogTitle}>
          Salary Component Added
        </h3>
        <p className={dialogStyles.savedMark} role="status">
          "{name.trim()}" has been added successfully.
        </p>
        <div className={dialogStyles.dialogActions}>
          <button type="button" className={dialogStyles.saveButton} onClick={close}>
            Close
          </button>
        </div>
      </div>
    );
  }
  return (
    <fetcher.Form method="post" className={dialogStyles.dialogForm}>
      <input type="hidden" name="intent" value="component-create" />
      <h3 id={titleId} className={dialogStyles.dialogTitle}>
        Add Salary Component
      </h3>
      <p className={dialogStyles.dialogHint}>
        Add different parts of an employee's salary here. For example: Basic Salary, House Rent
        Allowance, Travel Allowance or Bonus.
      </p>
      <TextInput
        id={`${titleId}-name`}
        name="name"
        label="Component Name"
        value={name}
        onChange={setName}
        autoComplete="off"
        maxLength={60}
        hint="Enter the name of this salary component."
      />
      <label className={dialogStyles.switchRow}>
        <input
          type="checkbox"
          name="isBasic"
          value="true"
          checked={isBasic}
          onChange={(event) => setIsBasic(event.target.checked)}
        />
        <span>
          This is Basic Salary.
          <small>
            Only one component can be marked as Basic Salary for your company. Other salary
            calculations will use this amount.
          </small>
        </span>
      </label>
      {result !== null && result.state === "error" ? (
        <p className={dialogStyles.dialogError} role="alert">
          {result.message}
        </p>
      ) : null}
      <div className={dialogStyles.dialogActions}>
        <button type="button" className={dialogStyles.quietButton} onClick={close}>
          Cancel
        </button>
        <button type="submit" className={dialogStyles.saveButton} disabled={busy || !ready}>
          {busy ? <Spinner size={13} /> : null}
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </fetcher.Form>
  );
}

/** One row's Edit control: rename, move the Basic mark, activate or
 *  deactivate. The body is tri-state — only the fields that differ from the
 *  loaded values ride the form, so untouched keys are never sent. */
function ComponentEditControl({ component }: { component: SalaryComponentView }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const action = useActionData<typeof adminPayrollAction>();
  const navigation = useNavigation();
  // The form remounts per open, so a reopened dialog shows the row's
  // values — never the previous save's mark.
  const [openCount, setOpenCount] = useState(0);
  const [name, setName] = useState(component.name);
  const [isBasic, setIsBasic] = useState(component.isBasic);
  const [active, setActive] = useState(component.active);
  const busy =
    navigation.state === "submitting" && navigation.formData?.get("componentId") === component.id;
  const result = asResult(action, "component-update");
  const saved = result?.state === "done" && result.componentId === component.id;
  const error =
    result?.state === "error" && result.componentId === component.id ? result.message : null;

  // An emptied name is refused, loudly and before send — a silent drop would
  // show "Saved." while the rename vanished.
  const nameCleared = name.trim() === "";
  const changed: Record<string, string> = {};
  if (name.trim() !== component.name && !nameCleared) changed.name = name.trim();
  if (isBasic !== component.isBasic) changed.isBasic = String(isBasic);
  if (active !== component.active) changed.active = String(active);

  return (
    <>
      <button
        type="button"
        className={styles.editButton}
        onClick={() => {
          setName(component.name);
          setIsBasic(component.isBasic);
          setActive(component.active);
          setOpenCount((count) => count + 1);
          if (dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
        }}
        aria-haspopup="dialog"
      >
        Edit
      </button>
      <dialog
        ref={dialogRef}
        className={dialogStyles.dialog}
        aria-labelledby={titleId}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        {/* Keyed per open: a reopened dialog shows the row's values, never
            the previous save's result. */}
        <Form key={openCount} method="post" className={dialogStyles.dialogForm}>
          <input type="hidden" name="intent" value="component-update" />
          <input type="hidden" name="componentId" value={component.id} />
          {Object.entries(changed).map(([key, value]) => (
            <input key={key} type="hidden" name={key} value={value} />
          ))}
          <h3 id={titleId} className={dialogStyles.dialogTitle}>
            Edit "{component.name}"
          </h3>
          {saved ? (
            <p className={dialogStyles.savedMark} role="status">
              Changes saved successfully.
            </p>
          ) : null}
          <TextInput
            id={`${titleId}-name`}
            name="display-name"
            label="Component Name"
            value={name}
            onChange={setName}
            autoComplete="off"
            maxLength={60}
            hint="Enter the name of this salary component."
            error={nameCleared ? "Please enter a component name." : undefined}
          />
          <label className={dialogStyles.switchRow}>
            <input
              type="checkbox"
              checked={isBasic}
              onChange={(event) => setIsBasic(event.target.checked)}
            />
            <span>
              This is Basic Salary.
              {component.isBasic ? null : (
                <small>
                  Only one component can be Basic Salary. If another one is already marked, remove
                  that mark first.
                </small>
              )}
            </span>
          </label>
          <label className={dialogStyles.switchRow}>
            <input
              type="checkbox"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
            />
            <span>
              Active
              <small>
                {
                  "Turn this off if you no longer want to use this component.\nOld salary records will keep this component's name, but you cannot use it in new salary structures."
                }
              </small>
            </span>
          </label>
          {error !== null ? (
            <p className={dialogStyles.dialogError} role="alert">
              {error}
            </p>
          ) : null}
          <div className={dialogStyles.dialogActions}>
            <button
              type="button"
              className={dialogStyles.quietButton}
              onClick={() => dialogRef.current?.close()}
            >
              Cancel
            </button>
            <button
              type="submit"
              className={dialogStyles.saveButton}
              disabled={busy === true || nameCleared || Object.keys(changed).length === 0}
            >
              {busy === true ? <Spinner size={13} /> : null}
              {busy === true ? "Saving…" : "Save"}
            </button>
          </div>
        </Form>
      </dialog>
    </>
  );
}
