import { useState } from "react";
import { useFetcher } from "react-router";
import { Check } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { TextInput } from "../../../components/ui/TextInput";
import type { Slice } from "../slice";
import type { ProfileActionResult } from "./profileAction";
import type { BusinessTypeOption } from "./profileApi";
import { focusOnMount } from "./focusOnMount";
import styles from "./ProfileCompanyCard.module.css";

/** The API's cap (`MAX_BUSINESS_TYPES_PER_COMPANY`), mirrored so the count can
 *  say when the set is full instead of returning a refused save. */
const MAX_BUSINESS_TYPES = 10;

type Company = {
  name: string;
  gstin: string | null;
  address: string | null;
  stateCode: string;
  upiVpa: string | null;
  selectedTypes: BusinessTypeOption[];
};

/**
 * The owner's company details. Name, address, UPI and GSTIN save together;
 * the state code is a locked fact (it is set when the company is created).
 * Business types are chips with checkbox semantics — the catalog comes from
 * the existing `GET /business-types` read.
 */
export function ProfileCompanyCard({
  company,
  businessTypes,
}: {
  company: Company;
  businessTypes: Slice<BusinessTypeOption[]>;
}) {
  const fetcher = useFetcher<ProfileActionResult>();
  const savedCodes = company.selectedTypes.map((type) => type.code);
  const [draft, setDraft] = useState({
    name: company.name,
    address: company.address ?? "",
    upiVpa: company.upiVpa ?? "",
    gstin: company.gstin ?? "",
    codes: savedCodes,
  });
  const dirty =
    draft.name !== company.name ||
    draft.address !== (company.address ?? "") ||
    draft.upiVpa !== (company.upiVpa ?? "") ||
    draft.gstin !== (company.gstin ?? "") ||
    // Order-independent: unticking and re-ticking a chip must not read as a change.
    draft.codes.length !== savedCodes.length ||
    draft.codes.some((code) => !savedCodes.includes(code));
  const busy = fetcher.state !== "idle";
  const result = fetcher.data;
  const done =
    result?.kind === "profile" && result.state === "done" && result.section === "company";
  const error =
    result?.kind === "profile" && result.state === "error" && result.section === "company"
      ? result.message
      : null;

  // The catalog is authoritative; a selected code it does not know about is
  // still shown so the owner can see what is saved.
  const catalog = businessTypes.ok ? businessTypes.data : [];
  const options = [
    ...catalog,
    ...company.selectedTypes.filter(
      (selected) => !catalog.some((option) => option.code === selected.code),
    ),
  ];

  // With no catalog and no saved types there is nothing to pick, so the
  // "at least one" rule must not block a name/address-only save. The marker
  // tells the action whether the chips were actually on screen.
  const chipsRendered = options.length > 0;

  // The API caps the set at ten (ArrayMaxSize); stop the eleventh here so the
  // whole company save is not refused after the fact.
  const atLimit = draft.codes.length >= MAX_BUSINESS_TYPES;
  const toggle = (code: string, checked: boolean) =>
    setDraft((current) => {
      if (checked && current.codes.length >= MAX_BUSINESS_TYPES) return current;
      return {
        ...current,
        codes: checked ? [...current.codes, code] : current.codes.filter((value) => value !== code),
      };
    });

  return (
    <fetcher.Form method="post" className={styles.card} aria-labelledby="profile-company-title">
      <input type="hidden" name="intent" value="profile-company" />
      {chipsRendered ? <input type="hidden" name="businessTypesReady" value="1" /> : null}
      <div className={styles.cardHead}>
        <div className={styles.cardTitleRow}>
          <h3 id="profile-company-title" className={styles.cardTitle}>
            Company details
          </h3>
          <span className={styles.pill}>Owner only</span>
        </div>
      </div>

      <div className={styles.fields}>
        <TextInput
          id="company-name"
          name="companyName"
          label="Company name"
          value={draft.name}
          onChange={(value) => setDraft((current) => ({ ...current, name: value }))}
          maxLength={120}
          autoComplete="organization"
          variant="floating"
        />
        <TextInput
          id="company-upi"
          name="upiVpa"
          label="UPI ID"
          value={draft.upiVpa}
          onChange={(value) => setDraft((current) => ({ ...current, upiVpa: value }))}
          maxLength={100}
          hint="Kept on your company record."
          variant="floating"
        />
        <TextInput
          id="company-gstin"
          name="gstin"
          label="GSTIN"
          value={draft.gstin}
          onChange={(value) => setDraft((current) => ({ ...current, gstin: value }))}
          maxLength={15}
          hint="15 characters. Leave blank if not registered."
          variant="floating"
        />
        <div className={styles.stateFact}>
          <span className={styles.stateLabel}>State</span>
          <span className={styles.stateValue}>{company.stateCode || "Not set"}</span>
          <span className={styles.stateHint}>Set when your company was created.</span>
        </div>
        <div className={`${styles.fieldFull}`}>
          <TextInput
            id="company-address"
            name="address"
            label="Address"
            value={draft.address}
            onChange={(value) => setDraft((current) => ({ ...current, address: value }))}
            maxLength={500}
            autoComplete="street-address"
            variant="floating"
          />
        </div>
      </div>

      <fieldset className={styles.group}>
        <legend className={styles.legend}>
          Business types
          <span className={styles.legendCount}>
            {draft.codes.length} of {MAX_BUSINESS_TYPES}
          </span>
        </legend>
        {businessTypes.ok ? null : (
          <p className={styles.help}>
            Could not load the full list. Your current choices are shown and stay unchanged unless
            you pick again.
          </p>
        )}
        <div className={styles.chips}>
          {options.map((option) => (
            <label key={option.code} className={styles.chip}>
              <input
                type="checkbox"
                name="businessTypeCodes"
                value={option.code}
                checked={draft.codes.includes(option.code)}
                disabled={atLimit && !draft.codes.includes(option.code)}
                onChange={(event) => toggle(option.code, event.currentTarget.checked)}
                className={styles.checkbox}
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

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
    </fetcher.Form>
  );
}
