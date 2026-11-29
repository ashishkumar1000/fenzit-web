import { ApiError } from "../../../services/api";
import { messageForError } from "../../../utils/errorMessages";
import { saveAppRoadblockConfig } from "./configApi";
import {
  draftFromForm,
  fieldErrorsFrom,
  toConfigBody,
  validateDraft,
  type FieldErrors,
} from "./configRules";

/**
 * The config save (Mobile apps and Support tabs share one PUT). Every tab's
 * form carries the other tab's fields as hidden inputs, so a save never
 * clears them. The same rules as the screen run again here.
 */

export type ConfigActionData =
  | { kind: "config"; state: "saved" }
  | { kind: "config"; state: "invalid"; message: string; fieldErrors: FieldErrors }
  | { kind: "config"; state: "error"; message: string }
  | { state: "forbidden" };

export async function saveConfig(
  token: string,
  form: FormData,
  signal: AbortSignal,
): Promise<ConfigActionData> {
  const draft = draftFromForm(form);
  const hasAppFields = form.has("app.maintenanceBanner");
  const stored = Number(form.get("storedTimeoutMs"));
  const storedTimeoutMs = Number.isInteger(stored) && stored > 0 ? stored : null;

  // The live Play version is not re-read here; the BE refuses a bad minimum on save (422).
  const clientErrors = validateDraft(draft);
  if (!hasAppFields) {
    delete clientErrors["app.maintenanceBanner"];
    delete clientErrors["app.apiTimeoutMs"];
  }
  if (Object.keys(clientErrors).length > 0) {
    return {
      kind: "config",
      state: "invalid",
      message: "Check the highlighted fields and try again.",
      fieldErrors: clientErrors,
    };
  }

  try {
    await saveAppRoadblockConfig(token, toConfigBody(draft, storedTimeoutMs, hasAppFields), signal);
    return { kind: "config", state: "saved" };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw error;
    if (signal.aborted) throw error;
    if (error instanceof ApiError && error.status === 403) return { state: "forbidden" };
    if (error instanceof ApiError && error.status === 422) {
      return {
        kind: "config",
        state: "invalid",
        message: "Check the highlighted fields and try again.",
        fieldErrors: fieldErrorsFrom(error.body),
      };
    }
    return { kind: "config", state: "error", message: messageForError(error) };
  }
}
