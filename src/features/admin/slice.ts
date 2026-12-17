import { ApiError } from "../../services/api";

/** Why a slice failed, when the caller asked to keep the reason. 403 codes are
 *  product gates, not a dead session: only a 401 ends the sign-in. */
export type SliceFailure =
  { kind: "unavailable" } | { kind: "not_tracked" } | { kind: "disabled" } | { kind: "forbidden" };

/** A per-section result: the section either has its data or it failed on its
 *  own, so one flaky endpoint never blanks the whole page. */
export type Slice<T> = { ok: true; data: T } | { ok: false; failure?: SliceFailure };

export interface SettleOptions {
  /** Treat a 403 as this slice's own failure (with its `error_code` mapped)
   *  instead of re-throwing it as session loss. Off by default so other
   *  loaders keep their existing 403 policy. */
  keep403?: boolean;
}

function failureOf(error: unknown): SliceFailure {
  if (error instanceof ApiError && error.status === 403) {
    if (error.errorCode === "ATTENDANCE_NOT_TRACKED") return { kind: "not_tracked" };
    if (error.errorCode === "APP_MODULE_DISABLED") return { kind: "disabled" };
    return { kind: "forbidden" };
  }
  return { kind: "unavailable" };
}

export async function settle<T>(
  run: () => Promise<T>,
  options: SettleOptions = {},
): Promise<Slice<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    // A dead session is not a degraded section — retrying forever cannot
    // recover it. 401 always re-throws to the loader's auth handler. 403
    // re-throws too unless the caller opted into settling product gates (the
    // own-scope /admin/me slices, where 403 means "not enabled for you").
    if (error instanceof ApiError && error.status === 401) {
      throw error;
    }
    if (error instanceof ApiError && error.status === 403 && !options.keep403) {
      throw error;
    }
    if (options.keep403) return { ok: false, failure: failureOf(error) };
    return { ok: false };
  }
}
