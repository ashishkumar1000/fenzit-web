import { useState } from "react";
import { TextInput } from "../../../../components/ui/TextInput";
import styles from "./EsiNumberField.module.css";

/**
 * The employee's ESI (IP) number — one small field so the employment form
 * stays a layout, and one shared check for the form and its tests. The BE
 * validates the same 10-digit shape; the hint says what the number unlocks.
 */

export const ESI_NUMBER_SHAPE = /^\d{10}$/;

/** The inline error, or null while the field is empty or valid. An employee
 *  without a number is legitimate (they are simply never deducted). */
export function esiNumberError(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  return ESI_NUMBER_SHAPE.test(trimmed) ? null : "An ESI number is 10 digits.";
}

export function EsiNumberField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  // The red line waits until the field is left: typing "1" on the way to
  // ten digits is not a mistake yet.
  const [touched, setTouched] = useState(false);
  const shownError = touched ? (esiNumberError(value) ?? undefined) : undefined;
  return (
    <div className={styles.field}>
      <TextInput
        id={id}
        variant="floating"
        label="ESI number"
        inputMode="numeric"
        value={value}
        onChange={onChange}
        onBlur={() => setTouched(true)}
        error={shownError}
        hint="ESI is deducted only when the employee has an ESI number and is covered."
      />
    </div>
  );
}
