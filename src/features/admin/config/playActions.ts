import { ApiError } from "../../../services/api";
import { messageForError } from "../../../utils/errorMessages";
import {
  refreshPlay,
  replyToReview,
  updateRollout,
  type RolloutAction,
  type RolloutResult,
  type SyncKind,
} from "./playApi";
import { normaliseReply, replyError } from "./reviewsQuery";

/**
 * Play writes posted through fetchers: reply, rollout, refresh. Errors are
 * worded here by code + status, because one code (PLAY_UPSTREAM_ERROR)
 * means different things at 409 / 422 / 502.
 */

export type PlayActionData =
  | { kind: "reply"; state: "sent"; reviewId: string }
  | { kind: "reply"; state: "error"; reviewId: string; message: string }
  | { kind: "rollout"; state: "done"; result: RolloutResult }
  | { kind: "rollout"; state: "error"; message: string; stale: boolean }
  | { kind: "refresh"; state: "started"; started: SyncKind[]; skipped: SyncKind[] }
  | { kind: "refresh"; state: "error"; message: string };

const ACTIONS: RolloutAction[] = ["set_fraction", "halt", "resume", "complete"];
const KINDS: SyncKind[] = ["tracks", "listing", "vitals", "issues", "anomalies", "reviews"];

function playMessage(error: unknown, what: "rollout" | "reply"): string {
  if (!(error instanceof ApiError)) return messageForError(error);
  if (error.status === 0) {
    return what === "rollout"
      ? "Google Play took too long to answer. Refresh the releases and check them before trying again."
      : "Google Play took too long to answer. Refresh the list to see if the reply was saved.";
  }
  const code = error.errorCode;
  if (code === "ROLLOUT_STALE") {
    return "The rollout changed since this page loaded. The releases are refreshing — check them and try again.";
  }
  if (code === "PLAY_UPSTREAM_ERROR") {
    if (error.status === 409)
      return "Google Play is busy with another change. Try again in a minute.";
    if (error.status === 422)
      return "Google Play refused this change. Check the release in Play Console.";
    return "Can't reach Google Play right now, or the Play account lacks permission. Try again in a minute.";
  }
  if (what === "rollout" && error.status === 422) {
    return "Play no longer allows this change for the release. Refresh the releases and try again.";
  }
  if (what === "reply" && error.status === 404) {
    return "Google no longer takes replies to this review. It is probably too old to answer now.";
  }
  return messageForError(error);
}

export async function playActions(
  token: string,
  intent: "reply" | "rollout" | "refresh",
  form: FormData,
): Promise<PlayActionData> {
  if (intent === "reply") {
    const reviewId = String(form.get("reviewId") ?? "");
    const text = String(form.get("replyText") ?? "");
    const problem = reviewId === "" ? "This review could not be found." : replyError(text);
    if (problem !== null) return { kind: "reply", state: "error", reviewId, message: problem };
    try {
      await replyToReview(token, reviewId, normaliseReply(text));
      return { kind: "reply", state: "sent", reviewId };
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) throw error;
      return { kind: "reply", state: "error", reviewId, message: playMessage(error, "reply") };
    }
  }

  if (intent === "rollout") {
    const action = String(form.get("action")) as RolloutAction;
    const version = Number(form.get("expectedVersionCode"));
    const share = form.get("userFraction");
    if (!ACTIONS.includes(action) || !Number.isInteger(version) || version < 1) {
      return {
        kind: "rollout",
        state: "error",
        message: "This change is not valid.",
        stale: false,
      };
    }
    const fraction = share === null || share === "" ? undefined : Number(share);
    if (fraction !== undefined && !(fraction >= 0.01 && fraction <= 0.99)) {
      return {
        kind: "rollout",
        state: "error",
        message: "Pick a share from 1% to 99%.",
        stale: false,
      };
    }
    try {
      const result = await updateRollout(token, {
        action,
        expectedVersionCode: version,
        ...(fraction !== undefined ? { userFraction: fraction } : {}),
      });
      return { kind: "rollout", state: "done", result };
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) throw error;
      const stale = error instanceof ApiError && error.errorCode === "ROLLOUT_STALE";
      return { kind: "rollout", state: "error", message: playMessage(error, "rollout"), stale };
    }
  }

  const kinds = String(form.get("kinds") ?? "")
    .split(",")
    .filter((k): k is SyncKind => (KINDS as string[]).includes(k));
  try {
    const r = await refreshPlay(token, kinds.length > 0 ? kinds : KINDS);
    return {
      kind: "refresh",
      state: "started",
      started: r.started ?? [],
      skipped: r.skipped ?? [],
    };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) throw error;
    return { kind: "refresh", state: "error", message: messageForError(error) };
  }
}
