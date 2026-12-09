import { useState } from "react";
import { Link, useFetcher } from "react-router";
import { Check, ChevronDown, Lock } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { TextInput } from "../../../components/ui/TextInput";
import { MASTER_RECORD_FIELDS } from "../employeeProfileLabels";
import type { ProfileActionResult } from "./profileAction";
import { focusOnMount } from "./focusOnMount";
import type { ProfileView } from "./settingsLoaders";
import styles from "./ProfileDetailsCard.module.css";

/** The payroll rows the person can read but not change here. */
const PAYROLL_FIELDS = [
  "pan",
  "pfAccountNumber",
  "uanNumber",
  "esiNumber",
  "bankName",
  "ifscCode",
  "bankAccountNumber",
] as const;

function labelFor(key: string): string {
  return MASTER_RECORD_FIELDS.find((field) => field.key === key)?.label ?? key;
}

/**
 * The person's own details in one card: the identity fields (name, email) and
 * the personal employment fields, saved together through `PATCH /users/me`.
 * The statutory and bank record is read-only here; an owner is pointed at the
 * employee record that can change it, an employee at their admin.
 */
export function ProfileDetailsCard({ profile }: { profile: ProfileView }) {
  const employment = profile.employment;
  const fetcher = useFetcher<ProfileActionResult>();
  const saved = {
    name: profile.name ?? "",
    email: profile.email ?? "",
    dateOfBirth: employment?.dateOfBirth ?? "",
    designation: employment?.designation ?? "",
    fatherName: employment?.fatherName ?? "",
    motherName: employment?.motherName ?? "",
    spouseName: employment?.spouseName ?? "",
    department: employment?.department ?? "",
  };
  const [draft, setDraft] = useState(saved);
  // Compared the way the action normalises them, so a trailing space in the
  // name or a capital in the email is not a change the save would drop.
  const dirty = (Object.keys(saved) as Array<keyof typeof saved>).some((key) =>
    key === "email"
      ? draft.email.trim().toLowerCase() !== saved.email.trim().toLowerCase()
      : draft[key].trim() !== saved[key].trim(),
  );
  const busy = fetcher.state !== "idle";
  const result = fetcher.data;
  const done =
    result?.kind === "profile" && result.state === "done" && result.section === "details";
  const error =
    result?.kind === "profile" && result.state === "error" && result.section === "details"
      ? result.message
      : null;
  const isOwner = profile.role === "company_admin";
  const onRecord =
    employment === null ? 0 : PAYROLL_FIELDS.filter((key) => employment[key] !== null).length;

  const update = (key: keyof typeof saved) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <fetcher.Form method="post" className={styles.card} aria-labelledby="profile-details-title">
      <input type="hidden" name="intent" value="profile-details" />
      <div className={styles.cardHead}>
        <h3 id="profile-details-title" className={styles.cardTitle}>
          Your details
        </h3>
      </div>

      <div className={styles.fields}>
        <TextInput
          id="profile-full-name"
          name="name"
          label="Full name"
          value={draft.name}
          onChange={update("name")}
          autoComplete="name"
          maxLength={100}
          variant="floating"
        />
        <TextInput
          id="profile-email"
          name="email"
          type="email"
          label="Email"
          value={draft.email}
          onChange={update("email")}
          autoComplete="email"
          maxLength={254}
          variant="floating"
        />
        {employment !== null ? (
          <>
            <TextInput
              id="profile-dob"
              name="dateOfBirth"
              type="date"
              label="Date of birth"
              value={draft.dateOfBirth}
              onChange={update("dateOfBirth")}
              autoComplete="bday"
              variant="floating"
            />
            <TextInput
              id="profile-designation"
              name="designation"
              label="Designation"
              value={draft.designation}
              onChange={update("designation")}
              maxLength={100}
              variant="floating"
            />
            <TextInput
              id="profile-father"
              name="fatherName"
              label="Father's name"
              value={draft.fatherName}
              onChange={update("fatherName")}
              maxLength={100}
              variant="floating"
            />
            <TextInput
              id="profile-mother"
              name="motherName"
              label="Mother's name"
              value={draft.motherName}
              onChange={update("motherName")}
              maxLength={100}
              variant="floating"
            />
            <TextInput
              id="profile-spouse"
              name="spouseName"
              label="Spouse's name"
              value={draft.spouseName}
              onChange={update("spouseName")}
              maxLength={100}
              variant="floating"
            />
            <TextInput
              id="profile-department"
              name="department"
              label="Department"
              value={draft.department}
              onChange={update("department")}
              maxLength={100}
              variant="floating"
            />
          </>
        ) : null}
      </div>

      <div className={styles.footer}>
        {done ? (
          <p className={styles.saved} role="status">
            <Check size={14} aria-hidden="true" /> Saved.
          </p>
        ) : null}
        {error !== null ? (
          <p ref={focusOnMount} tabIndex={-1} className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={!dirty || busy}>
          {busy ? "Saving…" : "Save changes"}
        </Button>
      </div>

      {employment !== null ? (
        <details className={styles.payroll}>
          <summary className={styles.summary}>
            <Lock size={14} strokeWidth={1.75} aria-hidden="true" />
            <span className={styles.summaryText}>Payroll details</span>
            <span className={styles.summaryHint}>Read-only · {onRecord} on record</span>
            <ChevronDown
              size={14}
              strokeWidth={2}
              className={styles.summaryChevron}
              aria-hidden="true"
            />
          </summary>
          <dl className={styles.payrollBody}>
            {PAYROLL_FIELDS.map((key) => {
              const value = employment[key];
              return (
                <div key={key} className={styles.fact}>
                  <dt className={styles.factLabel}>{labelFor(key)}</dt>
                  <dd className={styles.factValue}>
                    {value !== null ? (
                      value
                    ) : (
                      <span className={styles.factValueMissing}>Not added</span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className={styles.payrollHint}>
            {isOwner ? (
              <>
                You manage these in{" "}
                <Link
                  to={`/admin/company/employees/${profile.id}?tab=master`}
                  className={styles.hintLink}
                >
                  your employee record
                </Link>
                .
              </>
            ) : (
              "Ask your admin to change these."
            )}
          </p>
        </details>
      ) : null}
    </fetcher.Form>
  );
}
