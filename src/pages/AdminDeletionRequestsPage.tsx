import { useState } from "react";
import { Form, useActionData, useLoaderData, useNavigation, useRevalidator } from "react-router";
import type {
  adminDeletionAction,
  adminDeletionLoader,
} from "../features/admin/adminDeletionLoaders";
import type { DeletionRequestRow } from "../features/admin/deletionRequestsApi";
import { SectionCard } from "../features/admin/components/SectionCard";
import { fmtWhen } from "../features/admin/format";
import { BlueBanner } from "../features/admin/components/BlueBanner";
import { DeletionArt } from "../features/admin/components/BannerArt";
import styles from "./AdminDeletionRequestsPage.module.css";

/** The page holds up to 50 open requests; the BE returns the oldest 50 first. */
const QUEUE_LIMIT = 50;

/**
 * Staff queue of open account deletion requests. Marking one done records the
 * review only; the account and its data are not removed from this screen.
 */
export function AdminDeletionRequestsPage() {
  const data = useLoaderData<typeof adminDeletionLoader>();
  const result = useActionData<typeof adminDeletionAction>();
  const navigation = useNavigation();
  const revalidator = useRevalidator();

  if (data.state === "failed") {
    return (
      <BlueBanner
        title="Delete requests"
        subtitle="Review requests from people who want their data deleted."
        art={<DeletionArt />}
      >
        <SectionCard title="Deletion requests">
          <p className={styles.alert} role="alert">
            The request list could not load.{" "}
            <button
              type="button"
              className={styles.quietButton}
              onClick={() => revalidator.revalidate()}
              disabled={revalidator.state !== "idle"}
            >
              {revalidator.state !== "idle" ? "Retrying…" : "Try again"}
            </button>
          </p>
        </SectionCard>
      </BlueBanner>
    );
  }

  const pendingId =
    navigation.state === "submitting" ? String(navigation.formData?.get("requestId") ?? "") : "";
  const actionError =
    result?.state === "error" && !data.rows.some((r) => r.id === result.requestId)
      ? result.message
      : null;

  return (
    <BlueBanner
      title="Delete requests"
      subtitle="Review requests from people who want their data deleted."
      art={<DeletionArt />}
    >
      <SectionCard title="Deletion requests" meta={String(data.rows.length)}>
        <p className={styles.note}>
          Marking a request done records your review only. It does not delete the account or its
          data yet.
        </p>
        {/* The list never swaps for a skeleton: a complete/reject POST
          revalidates the same address, and the contract keeps the rows there
          (the item's own busy button, then the shell's overlay after the
          delay, carry the cue). */}
        {actionError ? (
          <p className={styles.alert} role="alert">
            {actionError}
          </p>
        ) : null}
        {data.rows.length === 0 ? (
          <p className={styles.quiet}>No requests are waiting. New requests appear here.</p>
        ) : (
          <ul className={styles.list}>
            {data.rows.map((row) => (
              <RequestItem
                key={row.id}
                row={row}
                busy={pendingId === row.id}
                error={
                  result?.state === "error" && result.requestId === row.id ? result.message : null
                }
              />
            ))}
          </ul>
        )}
        {data.rows.length >= QUEUE_LIMIT ? (
          <p className={styles.quiet}>Showing the oldest {QUEUE_LIMIT} open requests.</p>
        ) : null}
      </SectionCard>
    </BlueBanner>
  );
}

function RequestItem({
  row,
  busy,
  error,
}: {
  row: DeletionRequestRow;
  busy: boolean;
  error: string | null;
}) {
  // Screen reader users hear which request each button belongs to.
  const who = row.name?.trim() || `number ending ${row.phoneNumber.slice(-4)}`;
  // Resolving is final (the BE allows one), so the first press only asks.
  const [confirming, setConfirming] = useState<"complete" | "reject" | null>(null);
  return (
    <li className={styles.item}>
      <div className={styles.details}>
        <p className={styles.name}>{row.name?.trim() || "No name on this account"}</p>
        <p className={styles.quiet}>
          +{row.countryCode.replace(/^\+/, "")} {row.phoneNumber} · asked from the{" "}
          {row.source === "app" ? "app" : "website"} · requested {fmtWhen(row.requestedAt)}
        </p>
        {error ? (
          <p className={styles.alert} role="alert">
            {error}
          </p>
        ) : null}
        {confirming === null ? (
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.button}
              aria-label={`Mark request from ${who} as done`}
              disabled={busy}
              onClick={() => setConfirming("complete")}
            >
              Mark as done
            </button>
            <button
              type="button"
              className={styles.quietButton}
              aria-label={`Reject request from ${who}`}
              disabled={busy}
              onClick={() => setConfirming("reject")}
            >
              Reject request
            </button>
          </div>
        ) : (
          <div className={styles.actions} role="group" aria-label="Confirm the decision">
            <p className={styles.confirm}>
              {confirming === "complete"
                ? "Mark this request as done? The decision is recorded and cannot be changed."
                : "Reject this request? The decision is recorded and cannot be changed."}
            </p>
            <Form method="post" className={styles.inline}>
              <input type="hidden" name="requestId" value={row.id} />
              <button
                type="submit"
                name="action"
                value={confirming}
                className={styles.button}
                disabled={busy}
                autoFocus
              >
                {busy
                  ? "Saving…"
                  : confirming === "complete"
                    ? "Yes, mark it done"
                    : "Yes, reject it"}
              </button>
            </Form>
            <button
              type="button"
              className={styles.quietButton}
              disabled={busy}
              onClick={() => setConfirming(null)}
            >
              Keep it open
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
