import { redirect, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { ApiError } from "../../../services/api";
import { clearSession } from "../../../services/session";
import { isAuthError, loadMe, requireConsoleRole, consoleRole } from "../adminLoader";
import { withActionError } from "../adminBrowseLoaders";
import type { CurrentUser } from "../adminApi";
import type { EmploymentView } from "../payrollViews";
import { settle, type Slice } from "../slice";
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
import { roleHasSettingsTab, settingsTabsFor, type SettingsTabLink } from "./settingsTabs";
import { fetchBusinessTypes, type BusinessTypeOption } from "./profileApi";
import { profileSettingsAction, type ProfileActionResult } from "./profileAction";

/**
 * The Settings page. Profile is the person's tab and is open to every console
 * role; Employee app is the owner's and keeps its existing behaviour. The URL
 * owns the tab and the open component sheet, so every state is shareable and
 * the loader fetches only what the address needs.
 */

const PAGE_SIZE = 20;

const ROLE_LABELS: Record<string, string> = {
  company_admin: "Company owner",
  employee: "Employee",
  viewer: "Viewer",
  platform_admin: "Fenzit staff",
};

/** The Profile tab's read model, built from the shell's `/users/me` answer. */
export interface ProfileView {
  id: string;
  name: string | null;
  email: string | null;
  countryCode: string;
  phoneNumber: string;
  employeeCode: string | null;
  role: string | null;
  roleLabel: string;
  status: string | null;
  avatarUrl: string | null;
  employment: EmploymentView | null;
  company: {
    name: string;
    gstin: string | null;
    address: string | null;
    stateCode: string;
    upiVpa: string | null;
    logoUrl: string | null;
    selectedTypes: BusinessTypeOption[];
  } | null;
}

export function toProfileView(me: CurrentUser): ProfileView {
  const tenant = me.tenant ?? null;
  return {
    id: me.id,
    name: me.name,
    email: me.email,
    countryCode: me.countryCode,
    phoneNumber: me.phoneNumber,
    employeeCode: me.employeeCode,
    role: me.role,
    roleLabel: ROLE_LABELS[me.role ?? ""] ?? "Team member",
    status: me.status,
    avatarUrl: me.avatarUrl ?? null,
    employment: me.employment ?? null,
    company:
      tenant === null || tenant.companyName === undefined
        ? null
        : {
            name: tenant.companyName,
            gstin: tenant.gstin ?? null,
            address: tenant.address ?? null,
            stateCode: tenant.stateCode ?? "",
            upiVpa: tenant.upiVpa ?? null,
            logoUrl: tenant.logoUrl ?? null,
            selectedTypes: tenant.businessTypes ?? [],
          },
  };
}

export type AdminSettingsData =
  /**
   * `offline` — the request never reached the server (or it timed out).
   * `unavailable` — the server answered 404: this build of the console is
   * newer than the backend, so the feature simply is not there yet.
   */
  | {
      state: "failed";
      reason: "offline" | "unavailable";
      /** Known once the person and their role were read. The tab strip still
       *  renders from it, so one failing tab cannot hide the others. */
      tabs?: SettingsTabLink[];
      tab?: string;
    }
  | {
      state: "ok";
      tab: "employee-app";
      tabs: SettingsTabLink[];
      settings: AppModuleSettings;
      /** The open exception sheet's component, or null when closed. */
      component: AppModuleKey | null;
      members: AppModuleMembersPage | null;
      search: string;
      page: number;
    }
  | {
      state: "ok";
      tab: "profile";
      tabs: SettingsTabLink[];
      profile: ProfileView;
      /** The pickable catalog; a failed read degrades to the selected types. */
      businessTypes: Slice<BusinessTypeOption[]>;
    };

export async function adminSettingsLoader({
  request,
}: LoaderFunctionArgs): Promise<AdminSettingsData> {
  const url = new URL(request.url);
  const requested = url.searchParams.get("tab") ?? "";
  const component = isAppModuleKey(url.searchParams.get("component") ?? "")
    ? (url.searchParams.get("component") as AppModuleKey)
    : null;
  const search = (url.searchParams.get("q") ?? "").slice(0, 80);
  const page = Math.max(1, Math.trunc(Number(url.searchParams.get("page") ?? "1")) || 1);

  // Known after the role read, so the failed branch can still offer the tabs.
  let knownTabs: SettingsTabLink[] | null = null;
  let knownTab: string | null = null;

  try {
    const { token, me } = await loadMe(request);
    const role = consoleRole(me);
    // A hand-typed tab the role does not own lands on its own first tab, not
    // on an error page and never on another role's data.
    if (requested !== "" && !roleHasSettingsTab(role, requested)) {
      throw redirect("/admin/settings");
    }
    const tabs = settingsTabsFor(role);
    const tab = requested === "" ? tabs[0].value : requested;
    knownTabs = tabs;
    knownTab = tab;

    if (tab === "profile") {
      const businessTypes: Slice<BusinessTypeOption[]> =
        role === "owner"
          ? await settle(() => fetchBusinessTypes(token, request.signal))
          : { ok: true, data: [] };
      return {
        state: "ok",
        tab,
        tabs,
        profile: toProfileView(me),
        businessTypes,
      };
    }

    const settings = await fetchAppModuleSettings(token, request.signal);
    const members =
      component === null
        ? null
        : await fetchAppModuleMembers(
            token,
            { q: search, page, pageSize: PAGE_SIZE },
            request.signal,
          );
    return { state: "ok", tab: "employee-app", tabs, settings, component, members, search, page };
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
      ...(knownTabs !== null ? { tabs: knownTabs, tab: knownTab ?? knownTabs[0].value } : {}),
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

export type SettingsActionResult = CompanySaveResult | MemberSaveResult | ProfileActionResult;

type CompanySaveResult =
  | { kind: "company-save"; state: "done"; moduleKey: AppModuleKey }
  | { kind: "company-save"; state: "error"; moduleKey: AppModuleKey; message: string };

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

  // Profile intents have no component and are open to every signed-in role;
  // they carry their own owner checks. Dispatched before the component check
  // so a profile save is never mistaken for a bad employee-app request.
  if (intent.startsWith("profile-")) {
    return profileSettingsAction(request, form);
  }

  const moduleKey = text(form, "moduleKey");
  if (!isAppModuleKey(moduleKey)) {
    // Only a tampered form gets here. Answering with a fabricated key would
    // file the failure under a row the owner never touched, so it is a loud
    // bad request instead.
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
        : { kind: "company-save" as const, state: "error" as const, moduleKey, message },
    );
  }
}
