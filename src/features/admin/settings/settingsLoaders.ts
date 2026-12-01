import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ApiError } from "../../../services/api";
import { clearSession } from "../../../services/session";
import { isAuthError, requireConsoleRole } from "../adminLoader";
import { withActionError } from "../adminBrowseLoaders";
import {
  fetchAppModuleMembers,
  fetchAppModuleSettings,
  isAppModuleKey,
  saveCompanyModule,
  saveMemberModule,
  type AppModuleKey,
  type AppModuleMembersPage,
  type AppModuleSettings,
} from "./settingsApi";

/**
 * The Settings page. One tab today (Employee app) and the strip is built to
 * take more; the URL owns the tab, the open component sheet, the roster search
 * and the roster page, so every state is shareable and the loader fetches only
 * what the address needs.
 */
export type SettingsTab = "employee-app";

const TABS = new Set<SettingsTab>(["employee-app"]);

export function readSettingsTab(url: URL): SettingsTab {
  const requested = url.searchParams.get("tab") ?? "";
  return TABS.has(requested as SettingsTab) ? (requested as SettingsTab) : "employee-app";
}

export type AdminSettingsData =
  /**
   * `offline` — the request never reached the server (or it timed out).
   * `unavailable` — the server answered 404: this build of the console is
   * newer than the backend, so the feature simply is not there yet. The two
   * deserve different copy; Retry stays either way.
   */
  | { state: "failed"; reason: "offline" | "unavailable" }
  | {
      state: "ok";
      tab: SettingsTab;
      settings: AppModuleSettings;
      /** The open exception sheet's component, or null when closed. */
      component: AppModuleKey | null;
      members: AppModuleMembersPage | null;
      search: string;
      page: number;
    };

const PAGE_SIZE = 20;

export async function adminSettingsLoader({
  request,
}: LoaderFunctionArgs): Promise<AdminSettingsData> {
  const url = new URL(request.url);
  const tab = readSettingsTab(url);
  const requestedComponent = url.searchParams.get("component") ?? "";
  const component = isAppModuleKey(requestedComponent) ? requestedComponent : null;
  const search = (url.searchParams.get("q") ?? "").slice(0, 80);
  const page = Math.max(1, Math.trunc(Number(url.searchParams.get("page") ?? "1")) || 1);

  try {
    const { token } = await requireConsoleRole(request, ["owner"]);
    const settings = await fetchAppModuleSettings(token, request.signal);
    const members =
      component === null
        ? null
        : await fetchAppModuleMembers(
            token,
            { q: search, page, pageSize: PAGE_SIZE },
            request.signal,
          );
    return { state: "ok", tab, component, settings, members, search, page };
  } catch (error) {
    if (error instanceof Response) throw error;
    if (isAuthError(error)) {
      clearSession();
      throw redirect("/login");
    }
    if (request.signal.aborted) throw error;
    return {
      state: "failed",
      reason: error instanceof ApiError && error.status === 404 ? "unavailable" : "offline",
    };
  }
}

export type MemberSaveResult =
  | { kind: "member-save"; state: "done"; userId: string; moduleKey: AppModuleKey }
  | {
      kind: "member-save";
      state: "error";
      userId: string;
      moduleKey: AppModuleKey;
      message: string;
    };

export type SettingsActionResult =
  | { kind: "company-save"; state: "done"; moduleKey: AppModuleKey }
  | { kind: "company-save"; state: "error"; moduleKey: AppModuleKey; message: string }
  | MemberSaveResult;

const BAD_SEND = "We could not save this change. Please try again.";

/**
 * One person's value for one component, from a posted form: "company" clears
 * the override, "on"/"off" store one. Shared by Settings and by the employee
 * profile's App access tab, so both doors send the same thing.
 */
export async function saveMemberFromForm(
  token: string,
  userId: string,
  moduleKey: AppModuleKey,
  value: string,
  signal: AbortSignal,
): Promise<MemberSaveResult> {
  if (userId === "" || !["company", "on", "off"].includes(value)) {
    return { kind: "member-save", state: "error", userId, moduleKey, message: BAD_SEND };
  }
  await saveMemberModule(
    token,
    userId,
    moduleKey,
    value === "company" ? null : value === "on",
    signal,
  );
  return { kind: "member-save", state: "done", userId, moduleKey };
}

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

export async function adminSettingsAction({
  request,
}: ActionFunctionArgs): Promise<SettingsActionResult> {
  const form = await request.formData();
  const intent = text(form, "intent");
  const moduleKey = text(form, "moduleKey");
  if (!isAppModuleKey(moduleKey)) {
    // Only a tampered form can get here. Answering with a fabricated key
    // would file the failure under a row the owner never touched, so it is a
    // loud bad request instead.
    throw new Response("Unknown employee app component", { status: 400 });
  }

  try {
    const { token } = await requireConsoleRole(request, ["owner"]);

    if (intent === "company-save") {
      const enabled = text(form, "enabled");
      if (enabled !== "true" && enabled !== "false") {
        return { kind: "company-save", state: "error", moduleKey, message: BAD_SEND };
      }
      await saveCompanyModule(token, moduleKey, enabled === "true", request.signal);
      return { kind: "company-save", state: "done", moduleKey };
    }

    if (intent === "member-save") {
      return await saveMemberFromForm(
        token,
        text(form, "userId"),
        moduleKey,
        text(form, "value"),
        request.signal,
      );
    }

    return { kind: "company-save", state: "error", moduleKey, message: BAD_SEND };
  } catch (error) {
    return withActionError(error, request.signal, (message) =>
      intent === "member-save"
        ? {
            kind: "member-save" as const,
            state: "error" as const,
            userId: text(form, "userId"),
            moduleKey,
            message,
          }
        : {
            kind: "company-save" as const,
            state: "error" as const,
            moduleKey,
            message,
          },
    );
  }
}
