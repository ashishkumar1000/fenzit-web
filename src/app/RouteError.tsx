import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  isRouteErrorResponse,
  Link,
  useLocation,
  useRevalidator,
  useRouteError,
} from "react-router";
import { Button } from "../components/ui/Button";
import { LinkButton } from "../components/ui/LinkButton";
import { SkipLink } from "../components/ui/SkipLink";
import { CONTACT_EMAIL } from "../config/contact";
import { RecoveryArt } from "../features/recovery/components/RecoveryArt";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import styles from "./RouteError.module.css";

/**
 * The app-wide recovery surface (2026-12-09). Every route renders this
 * instead of React Router's default error page, which shows a stack trace to
 * a small-business owner who was in the middle of a payroll task.
 *
 * Where it sits:
 * - the root route carries it, so a public page or the console's own loader
 *   failing shows this as a full page with the wordmark bar;
 * - every console child route carries the `embedded` boundary, so a crash in
 *   one section keeps the sidebar and the section context on screen.
 *
 * The brief is orient → reassure → recover: plain English, no red, no
 * technical words, one primary action. `Try again` re-runs the loader when the
 * loader is what failed, and reloads the page when the render itself failed —
 * a re-render cannot fix a broken render. Repeated failures stop offering the
 * button alone and name a way to reach a human.
 */

const ATTEMPTS_KEY = "fenzit:recovery-attempts";

type RecoveryCopy = {
  heading: string;
  body: string;
  /** False when retrying cannot help before the user acts (signed out, no access, wrong address). */
  retry: boolean;
  /** Replaces the "back" link when the recovery is a specific place. */
  to?: string;
  label?: string;
};

export function RouteError({ embedded = false }: { embedded?: boolean }) {
  const error = useRouteError();
  const location = useLocation();
  const revalidator = useRevalidator();
  const online = useOnlineStatus();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const copyTimer = useRef<number | undefined>(undefined);
  const [copyState, setCopyState] = useState<"idle" | "done" | "failed">("idle");
  const [attempts, setAttempts] = useState(() => readAttempts(location.pathname));

  // Move focus to the heading so a keyboard or screen-reader user lands on the
  // explanation instead of the top of a document that suddenly lost its page.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  // A route change to a new page starts its own attempt count.
  useEffect(() => {
    setAttempts(readAttempts(location.pathname));
  }, [location.pathname]);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const status = isRouteErrorResponse(error) ? error.status : null;
  const inConsole = location.pathname === "/admin" || location.pathname.startsWith("/admin/");
  const message = errorText(error);
  const code = problemCode(location.pathname, message);
  const copy = copyFor(status, online, inConsole, location.pathname);
  // A full-page console failure already sits on the console's own loader, so
  // "Back to Console" would send the user straight back into the failing route.
  // Only a section that kept its shell has a console to go back to.
  const backTo = embedded ? "/admin" : "/";
  const backLabel = embedded ? "Back to Console" : "Back to home";

  const retryBusy = revalidator.state !== "idle";
  const retry = () => {
    if (retryBusy) return;
    const next = bumpAttempts(location.pathname);
    setAttempts(next);
    // A route error response means a loader or action answered badly: ask it
    // again. A thrown JS error means the render itself failed, so only a
    // fresh document can recover.
    if (status !== null) {
      revalidator.revalidate();
    } else {
      window.location.reload();
    }
  };

  const copyDetails = () => {
    const report = [
      "Fenzit problem report",
      `Problem code: ${code}`,
      `Page: ${location.pathname}${location.search}`,
      `Time: ${new Date().toISOString()}`,
      `Message: ${message}`,
    ];
    if (typeof navigator !== "undefined") report.push(`Browser: ${navigator.userAgent}`);
    const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard;
    const write = clipboard?.writeText(report.join("\n"));
    if (write === undefined) {
      setCopyState("failed");
      return;
    }
    void write.then(
      () => {
        setCopyState("done");
        window.clearTimeout(copyTimer.current);
        copyTimer.current = window.setTimeout(() => setCopyState("idle"), 2400);
      },
      () => setCopyState("failed"),
    );
  };

  const stuck = copy.retry && attempts >= 2;
  // Every dead end still names a human: a 403 or a 404 must not be a wall.
  const notice =
    copyState === "failed" ? (
      <>
        We could not copy the details. Email{" "}
        <a className={styles.supportLink} href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>{" "}
        with problem code <strong>{code}</strong>.
      </>
    ) : stuck ? (
      <>
        Still not loading? Email{" "}
        <a className={styles.supportLink} href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>{" "}
        and send the copied details with problem code <strong>{code}</strong>.
      </>
    ) : copy.retry ? null : (
      <>
        If you think this is wrong, email{" "}
        <a className={styles.supportLink} href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>{" "}
        with problem code <strong>{code}</strong>.
      </>
    );

  return (
    <div className={styles.page} data-embedded={embedded}>
      <title>{copy.heading} · Fenzit</title>
      {!embedded && !inConsole ? <SkipLink /> : null}
      {embedded ? null : (
        <header className={styles.topBar}>
          <Link to="/" className={styles.brand}>
            Fenzit
          </Link>
          {inConsole ? (
            <>
              <span className={styles.separator} aria-hidden="true">
                /
              </span>
              <span className={styles.breadcrumb}>Console</span>
            </>
          ) : null}
        </header>
      )}

      <RecoveryShell embedded={embedded}>
        <div className={styles.card}>
          <div className={styles.art}>
            <RecoveryArt />
          </div>

          {embedded ? (
            <h2 ref={headingRef} tabIndex={-1} className={styles.heading}>
              {copy.heading}
            </h2>
          ) : (
            <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>
              {copy.heading}
            </h1>
          )}
          <p className={styles.body}>{copy.body}</p>

          <div className={styles.actions}>
            {copy.retry ? (
              <Button size="large" className={styles.wide} onClick={retry} disabled={retryBusy}>
                Try again
              </Button>
            ) : null}
            <LinkButton
              to={copy.to ?? backTo}
              variant={copy.retry ? "secondary" : "primary"}
              className={`${styles.actionLink} ${styles.wide}`}
            >
              {copy.label ?? backLabel}
            </LinkButton>
          </div>

          {notice === null ? null : <p className={styles.support}>{notice}</p>}

          <div className={styles.footer}>
            <p className={styles.code}>
              Problem code <strong className={styles.codeValue}>{code}</strong>
            </p>
            <button type="button" className={styles.copyButton} onClick={copyDetails}>
              {copyState === "done"
                ? "Copied"
                : copyState === "failed"
                  ? "Copy failed"
                  : "Copy details"}
            </button>
          </div>

          {import.meta.env.DEV ? (
            <details className={styles.devDetails}>
              <summary className={styles.devSummary}>Technical details</summary>
              <pre
                className={styles.devPre}
                tabIndex={0}
              >{`${message}\n\n${stackOf(error) ?? "No stack available."}`}</pre>
            </details>
          ) : null}
        </div>
      </RecoveryShell>
    </div>
  );
}

/** The page frame: a `<main>` on a full-page failure, but a plain `<section>`
 *  when the card sits inside the console shell, whose own `<main>` and `<h1>`
 *  already exist. Two landmarks or two h1s in one document break navigation. */
function RecoveryShell({ embedded, children }: { embedded: boolean; children: ReactNode }) {
  return embedded ? (
    <section className={styles.main}>{children}</section>
  ) : (
    <main id="main" tabIndex={-1} className={styles.main}>
      {children}
    </main>
  );
}

/** The words on the card. One matrix, so every entry point agrees. */
function copyFor(
  status: number | null,
  online: boolean,
  inConsole: boolean,
  pathname: string,
): RecoveryCopy {
  if (status === 401) {
    return {
      heading: "Your session has ended.",
      body: "Sign in again to continue.",
      retry: false,
      // A 401 raised by the sign-in page itself must not link back into it.
      to: pathname === "/login" ? "/" : "/login",
      label: pathname === "/login" ? "Back to home" : "Sign in again",
    };
  }
  if (status === 403) {
    return {
      heading: "You do not have access to this page.",
      body: "Ask the owner of the business to give you access.",
      retry: false,
    };
  }
  if (status === 404) {
    return {
      heading: "This page is not here.",
      body: "The address may be wrong or out of date. Open the next page to find what you need.",
      retry: false,
    };
  }
  if (!online) {
    return {
      heading: "You are offline.",
      body: "Reconnect to the internet, then try again.",
      retry: true,
    };
  }
  return {
    heading: "This page did not finish loading.",
    body: inConsole
      ? "Nothing you already saved is affected. Try again in a moment."
      : "That is on us, not on you. Try again in a moment.",
    retry: true,
  };
}

function errorText(error: unknown): string {
  if (isRouteErrorResponse(error)) {
    // A handler's own explanation travels in `data`; keep it, or a 422 reads
    // as a bare number in the copied report.
    const detail = error.data;
    const suffix = typeof detail === "string" && detail !== "" ? `: ${detail}` : "";
    return `${error.status} ${error.statusText}${suffix}`.trim();
  }
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error) ?? String(error);
  } catch {
    return String(error);
  }
}

function stackOf(error: unknown): string | undefined {
  return error instanceof Error ? error.stack : undefined;
}

/** A short, stable reference the user can quote. Derived from the page and the
 *  message, so the same failure on the same page reuses one code. */
function problemCode(pathname: string, message: string): string {
  const seed = `${pathname}|${message}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `ERR-${(hash >>> 0).toString(16).toUpperCase().padStart(6, "0").slice(-6)}`;
}

/** Attempts are scoped to one burst of retrying: after a minute the count
 *  starts again, so a failure much later on the same path is not greeted with
 *  "still not loading". Private-mode browsers throw on storage access; that
 *  must never take the recovery page down with it. */
const ATTEMPT_WINDOW_MS = 60_000;

function readAttempts(pathname: string): number {
  try {
    const raw = sessionStorage.getItem(`${ATTEMPTS_KEY}:${pathname}`);
    if (raw === null) return 0;
    const stored = JSON.parse(raw) as { count?: unknown; at?: unknown };
    const count = typeof stored.count === "number" ? stored.count : 0;
    const at = typeof stored.at === "number" ? stored.at : 0;
    if (Date.now() - at > ATTEMPT_WINDOW_MS) return 0;
    return count;
  } catch {
    return 0;
  }
}

function bumpAttempts(pathname: string): number {
  const next = readAttempts(pathname) + 1;
  try {
    sessionStorage.setItem(
      `${ATTEMPTS_KEY}:${pathname}`,
      JSON.stringify({ count: next, at: Date.now() }),
    );
  } catch {
    return next;
  }
  return next;
}
