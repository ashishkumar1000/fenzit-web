// eslint-disable-next-line no-restricted-imports -- the effect only clears its pending re-sync timeout on unmount (UI lifecycle, not server data fetched here)
import { useCallback, useEffect, useRef } from "react";
import { useFetcher, useLocation, useRevalidator } from "react-router";
import { Button } from "../../../../components/ui/Button";
import type { RolloutAction } from "../playApi";
import type { PlayActionData } from "../playActions";
import { percent } from "../playFormat";
import styles from "./RolloutDialog.module.css";

export interface RolloutPlan {
  action: RolloutAction;
  from: number;
  /** New share for set_fraction / resume; null for halt / complete. */
  to: number | null;
  versionCode: number;
  name: string;
  halted: boolean;
}

/** The BE re-syncs tracks in the background after a change; read again once it has. */
const RESYNC_MS = 6_000;

function copyFor(p: RolloutPlan): { title: string; body: string; confirm: string } {
  const who = p.name === `build ${p.versionCode}` ? p.name : `${p.name} (build ${p.versionCode})`;
  switch (p.action) {
    case "halt":
      return {
        title: "Halt this rollout?",
        body: `No new Play users get ${who}. The ${percent(p.from, 0)} who already have it keep it. You can resume later.`,
        confirm: "Halt rollout",
      };
    case "complete":
      return {
        title: "Release to everyone?",
        body: `Every Play user gets ${who}${p.halted ? ", and the halt is lifted" : ""}. This can't be undone from here.`,
        confirm: "Release to 100%",
      };
    case "resume":
      return {
        title: `Resume at ${percent(p.to, 0)}?`,
        body: `${who} starts reaching Play users again, up to ${percent(p.to, 0)} of them.`,
        confirm: `Resume at ${percent(p.to, 0)}`,
      };
    default:
      return {
        title: `Increase to ${percent(p.to, 0)}?`,
        body: `${percent(p.from, 0)} → ${percent(p.to, 0)} of Play users get ${who}. A share can only grow, not shrink.`,
        confirm: `Increase to ${percent(p.to, 0)}`,
      };
  }
}

/** Confirm step for a rollout change: says exactly what Play users will get, then sends it. */
export function RolloutDialog({ plan, onClose }: { plan: RolloutPlan; onClose: () => void }) {
  const fetcher = useFetcher<PlayActionData>();
  const location = useLocation();
  const revalidator = useRevalidator();
  const ref = useRef<HTMLDialogElement | null>(null);
  const resync = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (resync.current !== null) {
        window.clearTimeout(resync.current);
        resync.current = null;
      }
    },
    [],
  );
  const attach = useCallback((el: HTMLDialogElement | null) => {
    ref.current = el;
    if (el !== null && !el.open) el.showModal();
  }, []);

  const copy = copyFor(plan);
  const sending = fetcher.state !== "idle";
  const result = fetcher.data?.kind === "rollout" ? fetcher.data : undefined;

  const send = () => {
    fetcher.submit(
      {
        intent: "rollout",
        action: plan.action,
        expectedVersionCode: String(plan.versionCode),
        ...(plan.to !== null ? { userFraction: String(plan.to) } : {}),
      },
      { method: "post", action: `${location.pathname}${location.search}` },
    );
    if (resync.current !== null) window.clearTimeout(resync.current);
    resync.current = window.setTimeout(() => {
      resync.current = null;
      revalidator.revalidate();
    }, RESYNC_MS);
  };

  const close = () => {
    ref.current?.close();
    onClose();
  };

  return (
    <dialog
      ref={attach}
      className={styles.dialog}
      aria-labelledby="rollout-title"
      aria-describedby="rollout-body"
      onCancel={(e) => {
        e.preventDefault();
        if (!sending) close();
      }}
    >
      <h3 id="rollout-title" className={styles.title}>
        {copy.title}
      </h3>
      <p id="rollout-body" className={styles.body}>
        {copy.body}
      </p>

      {result?.state === "done" ? (
        <p className={styles.done} role="status">
          {result.result.changed
            ? `Done. Google Play now shows this release as ${statusText(result.result.status, result.result.userFraction)}.`
            : `Already ${statusText(result.result.status, result.result.userFraction)} — nothing changed.`}
        </p>
      ) : result?.state === "error" ? (
        <p className={styles.error} role="alert">
          {result.message}
        </p>
      ) : null}

      <div className={styles.actions}>
        {result?.state === "done" ? (
          <Button onClick={close}>Close</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close} disabled={sending}>
              Cancel
            </Button>
            <Button onClick={send} disabled={sending}>
              {sending ? "Talking to Google Play…" : copy.confirm}
            </Button>
          </>
        )}
      </div>
    </dialog>
  );
}

function statusText(status: string, fraction: number | null): string {
  if (status === "completed") return "live for everyone";
  if (status === "halted") return `halted at ${percent(fraction, 0)}`;
  if (status === "inProgress") return `rolling out to ${percent(fraction, 0)}`;
  return status;
}
