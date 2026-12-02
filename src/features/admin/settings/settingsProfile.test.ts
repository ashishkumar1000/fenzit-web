import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { clearSession, writeSession } from "../../../services/session";
import { resetIdentityCacheForTests } from "../identityCache";
import { adminSettingsAction, adminSettingsLoader } from "./settingsLoaders";
import { profileSettingsAction } from "./profileAction";
import { roleHasSettingsTab, settingsTabsFor } from "./settingsTabs";

type LoaderArgs = Parameters<typeof adminSettingsLoader>[0];
type ActionArgs = Parameters<typeof adminSettingsAction>[0];

function loaderAt(path: string): LoaderArgs {
  return {
    request: new Request(`http://localhost${path}`),
    params: {},
    context: {},
  } as unknown as LoaderArgs;
}

function actionPost(fields: Record<string, string>): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return {
    request: new Request("http://localhost/admin/settings", { method: "POST", body: form }),
    params: {},
    context: {},
  } as unknown as ActionArgs;
}

function me(role: string, platformAdmin = false, tenant = true): Response {
  return jsonResponse({
    id: "u-me",
    name: "Ravi K",
    email: "ravi@example.com",
    role,
    platformAdmin,
    countryCode: "+91",
    phoneNumber: "9876543210",
    employeeCode: "EMP-004",
    status: "active",
    avatarUrl: null,
    employment: {
      userId: "u-me",
      employeeCode: "EMP-004",
      joinDate: "2026-01-01",
      exitDate: null,
      pan: "ABCDE1234F",
      dateOfBirth: "1990-01-01",
      fatherName: null,
      motherName: null,
      spouseName: null,
      pfAccountNumber: null,
      uanNumber: null,
      designation: "Technician",
      department: null,
      bankAccountNumber: null,
      ifscCode: null,
      bankName: null,
    },
    tenant: tenant
      ? {
          id: "t-1",
          companyName: "Acme Services",
          gstin: null,
          address: "12 MG Road",
          stateCode: "MH",
          upiVpa: null,
          logoUrl: null,
          businessTypes: [{ code: "electrical", label: "Electrical" }],
        }
      : null,
  });
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  resetIdentityCacheForTests();
  writeSession({ token: "tok-1", name: "Ravi" });
  setRespond((url) => {
    if (url.endsWith("/users/me")) return me("employee");
    if (url.endsWith("/business-types")) {
      return jsonResponse({
        businessTypes: [
          { code: "electrical", label: "Electrical" },
          { code: "hvac", label: "HVAC" },
        ],
      });
    }
    return jsonResponse({});
  });
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("settingsTabsFor", () => {
  it("keeps the owner on Employee app first and puts Profile second", () => {
    expect(settingsTabsFor("owner").map((tab) => tab.value)).toEqual(["employee-app", "profile"]);
  });

  it("gives a member and staff Profile only", () => {
    expect(settingsTabsFor("member").map((tab) => tab.value)).toEqual(["profile"]);
    expect(settingsTabsFor("staff").map((tab) => tab.value)).toEqual(["profile"]);
  });

  it("refuses a tab the role does not own", () => {
    expect(roleHasSettingsTab("member", "employee-app")).toBe(false);
    expect(roleHasSettingsTab("owner", "employee-app")).toBe(true);
  });
});

describe("adminSettingsLoader", () => {
  it("lands a member on Profile and never asks for the app-module settings", async () => {
    const data = await adminSettingsLoader(loaderAt("/admin/settings"));

    expect(data.state).toBe("ok");
    if (data.state !== "ok" || data.tab !== "profile") throw new Error("expected profile");
    expect(data.tabs.map((tab) => tab.value)).toEqual(["profile"]);
    expect(data.profile.roleLabel).toBe("Employee");
    expect(data.profile.employment?.joinDate).toBe("2026-01-01");
    expect(sentRequests().some((req) => req.url.includes("/app-modules/settings"))).toBe(false);
  });

  it("redirects a member who types the owner's tab", async () => {
    let thrown: unknown = null;
    try {
      await adminSettingsLoader(loaderAt("/admin/settings?tab=employee-app"));
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toBe("/admin/settings");
  });

  it("keeps an owner on Employee app with no tab, and reads the catalog on Profile", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return me("company_admin");
      if (url.endsWith("/app-modules/settings")) {
        return jsonResponse({ modules: [], managersWithReports: [] });
      }
      if (url.endsWith("/business-types")) {
        return jsonResponse({ businessTypes: [{ code: "hvac", label: "HVAC" }] });
      }
      return jsonResponse({});
    });

    const first = await adminSettingsLoader(loaderAt("/admin/settings"));
    expect(first.state === "ok" ? first.tab : null).toBe("employee-app");

    const profile = await adminSettingsLoader(loaderAt("/admin/settings?tab=profile"));
    if (profile.state !== "ok" || profile.tab !== "profile") throw new Error("expected profile");
    expect(profile.profile.company?.name).toBe("Acme Services");
    expect(profile.businessTypes).toEqual({
      ok: true,
      data: [{ code: "hvac", label: "HVAC" }],
    });
  });

  it("gives staff a profile with no company and no payroll fields", async () => {
    setRespond((url) =>
      url.endsWith("/users/me") ? me("platform_admin", true, false) : jsonResponse({}),
    );

    const data = await adminSettingsLoader(loaderAt("/admin/settings"));
    if (data.state !== "ok" || data.tab !== "profile") throw new Error("expected profile");
    expect(data.profile.company).toBeNull();
    expect(data.profile.roleLabel).toBe("Fenzit staff");
  });
});

describe("profileSettingsAction", () => {
  const patchBody = () =>
    sentRequests().find((req) => req.method === "PATCH" && req.url.endsWith("/users/me"))?.body;

  it("saves the whole details card through the existing profile endpoint", async () => {
    const result = await profileSettingsAction(
      new Request("http://localhost/admin/settings", { method: "POST" }),
      (() => {
        const form = new FormData();
        form.set("intent", "profile-details");
        form.set("name", "Ravi Kumar");
        form.set("email", "RAVI@Example.com");
        form.set("dateOfBirth", "");
        form.set("fatherName", "");
        form.set("motherName", "");
        form.set("spouseName", "");
        form.set("designation", "Supervisor");
        form.set("department", "");
        return form;
      })(),
    );

    expect(result).toEqual({ kind: "profile", state: "done", section: "details" });
    expect(patchBody()).toEqual({
      name: "Ravi Kumar",
      email: "ravi@example.com",
      dateOfBirth: null,
      fatherName: null,
      motherName: null,
      spouseName: null,
      designation: "Supervisor",
      department: null,
    });
  });

  it("sends only identity when the person has no company form", async () => {
    // A Fenzit staff profile has no employment fields at all. Blank ones would
    // be an employment write, which the backend refuses without a company.
    const result = await profileSettingsAction(
      new Request("http://localhost/admin/settings", { method: "POST" }),
      (() => {
        const form = new FormData();
        form.set("intent", "profile-details");
        form.set("name", "Asha Menon");
        form.set("email", "asha@fenzit.app");
        return form;
      })(),
    );

    expect(result).toEqual({ kind: "profile", state: "done", section: "details" });
    expect(patchBody()).toEqual({ name: "Asha Menon", email: "asha@fenzit.app" });
  });

  it("maps a taken email to its own sentence", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) {
        return jsonResponse({ error_code: "EMAIL_TAKEN" }, 409);
      }
      return jsonResponse({});
    });

    const result = await profileSettingsAction(
      new Request("http://localhost/admin/settings", { method: "POST" }),
      (() => {
        const form = new FormData();
        form.set("intent", "profile-details");
        form.set("name", "Ravi");
        form.set("email", "taken@example.com");
        return form;
      })(),
    );

    expect(result).toMatchObject({
      kind: "profile",
      state: "error",
      section: "details",
      message: "That email is already used by another account. Try a different one.",
    });
  });

  it("refuses the company card for a member with a redirect, not a sign-out", async () => {
    let thrown: unknown = null;
    try {
      await adminSettingsAction(
        actionPost({
          intent: "profile-company",
          companyName: "Acme",
          businessTypeCodes: "electrical",
        }),
      );
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toContain("/admin?denied=");
    expect(
      sentRequests().some((req) => req.method === "PATCH" && req.url.endsWith("/company")),
    ).toBe(false);
  });

  it("saves the company card with every chosen business type", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return me("company_admin");
      return jsonResponse({});
    });
    const form = new FormData();
    form.set("intent", "profile-company");
    form.set("companyName", "Acme Services");
    form.set("address", "");
    form.set("upiVpa", "acme@upi");
    form.set("gstin", "");
    form.append("businessTypeCodes", "electrical");
    form.append("businessTypeCodes", "hvac");

    const result = await profileSettingsAction(
      new Request("http://localhost/admin/settings", { method: "POST" }),
      form,
    );

    expect(result).toEqual({ kind: "profile", state: "done", section: "company" });
    expect(
      sentRequests().find((req) => req.method === "PATCH" && req.url.endsWith("/company"))?.body,
    ).toEqual({
      companyName: "Acme Services",
      address: null,
      upiVpa: "acme@upi",
      gstin: null,
      businessTypeCodes: ["electrical", "hvac"],
    });
  });

  it("refuses a non-image photo before any request", async () => {
    const form = new FormData();
    form.set("intent", "profile-avatar");
    form.set(
      "photo",
      new File([new Uint8Array([1, 2, 3])], "notes.pdf", { type: "application/pdf" }),
    );

    const result = await profileSettingsAction(
      new Request("http://localhost/admin/settings", { method: "POST" }),
      form,
    );

    expect(result).toMatchObject({ kind: "profile", state: "error", section: "avatar" });
    expect(sentRequests().length).toBe(0);
  });
});
