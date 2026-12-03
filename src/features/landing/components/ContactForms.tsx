import {
  type ReactNode,
  Suspense,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Await, Link, useLoaderData } from "react-router";
import { DialCodeSelect } from "../../../components/ui/DialCodeSelect";
import {
  type CountryCode,
  type CountryCodesData,
  DEFAULT_DIAL_CODE,
  FALLBACK_COUNTRY_CODES,
} from "../../../services/countryCodes";
import { EMAIL_MAX_LENGTH } from "../../../utils/contactValidation";
import type { ContactRequestResult } from "../contactRequestAction";
import { useContactSubmission } from "../useContactSubmission";
import styles from "./ContactForms.module.css";

type ErrorField = Extract<ContactRequestResult, { ok: false }>["field"];

// True only after hydration. The prerender and the first client render both
// read false, so the server's India-only select matches the client's; the swap
// to the loader's full list happens on the next client render, never during
// hydration (React #418). No effect, and no server data in local state.
const subscribeToNothing = () => () => {};
const getHydrated = () => true;
const getPrerendered = () => false;

function useHydrated(): boolean {
  return useSyncExternalStore(subscribeToNothing, getHydrated, getPrerendered);
}

// A stable function, so React calls it once when the note appears and not on every render.
const focusOnMount = (node: HTMLParagraphElement | null) => node?.focus();

/**
 * After a failed submit, put focus on the field the server marked. The field is
 * described by the error message, so focusing it reads the reason out. The error text
 * is remembered: a rerender while the visitor types must not pull focus back.
 */
function useFocusFirstError(errorText: string | undefined) {
  const focusedFor = useRef<string | null>(null);
  return useCallback(
    (node: HTMLElement | null) => {
      if (node === null) {
        focusedFor.current = null;
        return;
      }
      if (errorText === undefined || focusedFor.current === errorText) return;
      focusedFor.current = errorText;
      node.focus();
    },
    [errorText],
  );
}

/** The thank-you line. It takes focus, so a screen reader hears it after the form goes away. */
function SuccessNote({ message }: { message: string }) {
  return (
    <p ref={focusOnMount} className={styles.done} role="status" tabIndex={-1}>
      {message}
    </p>
  );
}

/**
 * The phone and email fields shared by the call-back and demo forms. The visitor
 * gives one or both. The country list loads from the route's loader; until it
 * arrives the India-only fallback shows, in the same markup, so nothing jumps.
 */
function ContactFields({
  errorField,
  errorText,
  errorId,
  submit,
  tone = "plain",
}: {
  errorField: ErrorField;
  errorText: string | undefined;
  /** The id of the message that says what is wrong, used to describe the marked field. */
  errorId: string;
  /** When given, the submit button sits on the same row as the two fields on wide screens. */
  submit?: ReactNode;
  /** "card" is the demo form: filled fields, no visible group heading, hint under the email. */
  tone?: "plain" | "card";
}) {
  const inCard = tone === "card";
  const { countryCodes } = useLoaderData() as CountryCodesData;
  const [dialCode, setDialCode] = useState<string>(DEFAULT_DIAL_CODE);
  const hydrated = useHydrated();
  const contactError = errorField === "contact";
  const phoneError = errorField === "phone" || contactError;
  const emailError = errorField === "email" || contactError;
  const focusError = useFocusFirstError(errorText);

  const renderDialField = (countries: CountryCode[]) => (
    <DialCodeSelect
      id="contact-dial"
      name="dialCode"
      countries={countries}
      value={dialCode}
      onChange={setDialCode}
      compact
    />
  );

  return (
    <fieldset className={styles.contact}>
      {/* In the card the fields explain themselves; the legend stays for screen readers. */}
      <legend className={inCard ? styles.srOnly : styles.legend}>How can we reach you?</legend>
      {!inCard && <p className={styles.hint}>Give a phone number, an email address, or both.</p>}
      <div className={submit ? styles.fieldsRow : undefined}>
        <div className={styles.field}>
          <label htmlFor="contact-phone" className={styles.label}>
            Phone number
          </label>
          <div className={phoneError ? `${styles.phoneBox} ${styles.invalid}` : styles.phoneBox}>
            {hydrated ? (
              <Suspense fallback={renderDialField(FALLBACK_COUNTRY_CODES)}>
                <Await resolve={countryCodes}>{renderDialField}</Await>
              </Suspense>
            ) : (
              renderDialField(FALLBACK_COUNTRY_CODES)
            )}
            <input
              id="contact-phone"
              type="tel"
              name="phone"
              className={styles.numberInput}
              inputMode="tel"
              autoComplete="tel-national"
              placeholder={inCard ? "98765 43210" : undefined}
              aria-invalid={phoneError}
              aria-describedby={phoneError ? errorId : undefined}
              ref={phoneError ? focusError : undefined}
            />
          </div>
        </div>
        <div className={styles.field}>
          <label htmlFor="contact-email" className={styles.label}>
            Email address
          </label>
          <input
            id="contact-email"
            type="email"
            name="email"
            className={emailError ? `${styles.input} ${styles.invalid}` : styles.input}
            autoComplete="email"
            maxLength={EMAIL_MAX_LENGTH}
            placeholder={inCard ? "rohan@company.com" : undefined}
            aria-invalid={emailError}
            aria-describedby={emailError ? errorId : undefined}
            ref={emailError && !phoneError ? focusError : undefined}
          />
          {inCard && (
            <p className={styles.fieldHint}>Give a phone number, an email address, or both.</p>
          )}
        </div>
        {submit}
      </div>
    </fieldset>
  );
}

/** Asks for a call back. Posts to the home route's action. */
export function CallBackForm() {
  const { fetcher, submitting, successMessage, errorText, errorField, onEdit, onSubmit } =
    useContactSubmission();

  if (successMessage !== undefined) {
    return <SuccessNote message={successMessage} />;
  }

  return (
    <fetcher.Form
      method="post"
      className={`${styles.form} ${styles.callBackForm}`}
      noValidate
      onChange={onEdit}
      onSubmit={onSubmit}
    >
      <ContactFields
        errorField={errorField}
        errorText={errorText}
        errorId="call-back-error"
        submit={
          <button
            type="submit"
            className={styles.submit}
            disabled={submitting}
            aria-busy={submitting}
          >
            {submitting ? "Sending…" : "Request a call back"}
          </button>
        }
      />
      <p id="call-back-error" className={styles.status}>
        {errorText}
      </p>
      <PrivacyNotice />
      {/* One live region for the errors that name no field (a network failure, a long note):
          an error on a field is read when focus moves to that field instead. */}
      <p className={styles.srOnly} role="alert">
        {errorField === undefined ? errorText : ""}
      </p>
    </fetcher.Form>
  );
}

/**
 * The notice at the point of collection: what the details are for, and where the
 * policy is. It sits with the form, not only in the footer.
 */
function PrivacyNotice() {
  return (
    <p className={styles.notice}>
      We use these details only to contact you about Fenzit. Read our{" "}
      <Link to="/privacy-policy" className={styles.noticeLink}>
        privacy policy
      </Link>
      .
    </p>
  );
}

/** Asks for a demo. Posts to /book-demo, which saves it as a demo request. */ export function DemoRequestForm() {
  const { fetcher, submitting, successMessage, errorText, errorField, onEdit, onSubmit } =
    useContactSubmission();
  const demoFocus = useFocusFirstError(errorText);

  if (successMessage !== undefined) {
    return <SuccessNote message={successMessage} />;
  }

  return (
    <fetcher.Form
      method="post"
      className={`${styles.form} ${styles.cardForm}`}
      noValidate
      onChange={onEdit}
      onSubmit={onSubmit}
    >
      <div className={styles.field}>
        <label htmlFor="demo-name" className={styles.label}>
          Your name{" "}
          <span className={styles.required} aria-hidden="true">
            *
          </span>{" "}
          <span className={styles.srOnly}>(required)</span>
        </label>
        <input
          id="demo-name"
          type="text"
          name="name"
          className={errorField === "name" ? `${styles.input} ${styles.invalid}` : styles.input}
          autoComplete="name"
          maxLength={120}
          placeholder="Rohan Sharma"
          aria-invalid={errorField === "name"}
          aria-required="true"
          aria-describedby={errorField === "name" ? "demo-error" : undefined}
          ref={errorField === "name" ? demoFocus : undefined}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor="demo-company" className={styles.label}>
          Company name <span className={styles.optional}>(optional)</span>
        </label>
        <input
          id="demo-company"
          type="text"
          name="company"
          className={errorField === "company" ? `${styles.input} ${styles.invalid}` : styles.input}
          aria-invalid={errorField === "company"}
          aria-describedby={errorField === "company" ? "demo-error" : undefined}
          ref={errorField === "company" ? demoFocus : undefined}
          autoComplete="organization"
          maxLength={120}
          placeholder="Apex Field Services"
        />
      </div>
      <ContactFields
        errorField={errorField}
        errorText={errorText}
        errorId="demo-error"
        tone="card"
      />
      <div className={styles.field}>
        <label htmlFor="demo-note" className={styles.label}>
          Anything we should know? <span className={styles.optional}>(optional)</span>
        </label>
        <textarea
          id="demo-note"
          name="note"
          className={styles.textarea}
          rows={4}
          maxLength={500}
          placeholder="Team size, field locations, or what you want to see first..."
        />
      </div>
      <p id="demo-error" className={styles.status}>
        {errorText}
      </p>
      <button
        type="submit"
        className={`${styles.submit} ${styles.submitWide}`}
        disabled={submitting}
        aria-busy={submitting}
      >
        {submitting ? "Sending…" : "Book a demo"}
      </button>
      <PrivacyNotice />
      {/* One live region for the errors that name no field; a field's own error is read
          when focus moves to that field. */}
      <p className={styles.srOnly} role="alert">
        {errorField === undefined ? errorText : ""}
      </p>
    </fetcher.Form>
  );
}
