import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminSettingsAction, saveMemberFromForm } from "./settingsLoaders";
import { clearSession, writeSession } from "../../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";

/**
 * The two write paths behind the employee-app switches
 * (SPEC-employee-app-visibility): the company card and the per-person
 * control (Settings sheet and the profile's App access tab share this).
 *
 * The mapping from a form value to the wire is the whole contract:
 * "company" must send an explicit `null` (clear the override), "on" true and
 * "off" false. An inverted ternary here changes what the whole company sees
 * while every copy test stays green.
 */

type ActionArgs = Parameters<typeof adminSettingsAction>[0];

function post(fields: Record<string, string>): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const request = new Request("http://localhost/admin/settings", {
    method: "POST",
    body: form,
  });
  return { request } as unknown as ActionArgs;
}

function owner(): Response {
  return jsonResponse({ id: "u-own", role: "company_admin", name: "Ravi", platformAdmin: false });
}

const signal = new AbortController().signal;

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  setRespond((url) => (url.endsWith("/users/me") ? owner() : jsonResponse({})));
  writeSession({ token: "tok-1", name: "Ravi" });
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("saveMemberFromForm", () => {
  const put = () => sentRequests().find((r) => r.method === "PUT");

  it("'company' clears the override with an explicit null", async () => {
    const result = await saveMemberFromForm("tok-1", "u-a", "payslips", "company", signal);

    expect(result).toEqual({
      kind: "member-save",
      state: "done",
      userId: "u-a",
      moduleKey: "payslips",
    });
    expect(put()?.url).toContain("/members/u-a/app-modules");
    expect(put()?.body).toEqual({ moduleKey: "payslips", enabled: null });
  });

  it("'on' sends true and 'off' sends false", async () => {
    await saveMemberFromForm("tok-1", "u-a", "create_jobs", "on", signal);
    expect(put()?.body).toEqual({ moduleKey: "create_jobs", enabled: true });

    restoreFetchMock();
    installFetchMock();
    setRespond(() => jsonResponse({}));

    await saveMemberFromForm("tok-1", "u-a", "create_jobs", "off", signal);
    expect(put()?.body).toEqual({ moduleKey: "create_jobs", enabled: false });
  });

  it("an unknown value is a visible error and sends nothing", async () => {
    const result = await saveMemberFromForm("tok-1", "u-a", "payslips", "maybe", signal);

    expect(result).toMatchObject({ kind: "member-save", state: "error" });
    expect(put()).toBeUndefined();
  });

  it("refuses an empty user id with the shared save error and sends nothing", async () => {
    const result = await saveMemberFromForm("tok-1", "", "payslips", "on", signal);

    expect(result).toEqual({
      kind: "member-save",
      state: "error",
      userId: "",
      moduleKey: "payslips",
      message: "We could not save this change. Please try again.",
    });
    expect(put()).toBeUndefined();
  });
});

describe("adminSettingsAction: the company card", () => {
  const put = () => sentRequests().find((r) => r.method === "PUT");

  it("sends the company value as a boolean", async () => {
    const result = await adminSettingsAction(
      post({ intent: "company-save", moduleKey: "payslips", enabled: "false" }),
    );

    expect(result).toEqual({ kind: "company-save", state: "done", moduleKey: "payslips" });
    expect(put()?.url).toContain("/app-modules/global");
    expect(put()?.body).toEqual({ moduleKey: "payslips", enabled: false });
  });

  it("routes a person save through the same mapping", async () => {
    await adminSettingsAction(
      post({
        intent: "member-save",
        moduleKey: "your_team",
        userId: "u-a",
        value: "company",
      }),
    );

    expect(put()?.url).toContain("/members/u-a/app-modules");
    expect(put()?.body).toEqual({ moduleKey: "your_team", enabled: null });
  });

  it("an unknown component is a 400, never a fabricated row key", async () => {
    let thrown: unknown = null;
    try {
      await adminSettingsAction(
        post({ intent: "company-save", moduleKey: "salary_slips", enabled: "true" }),
      );
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).status).toBe(400);
    expect(put()).toBeUndefined();
  });

  it("an unknown intent is a visible error, not a save", async () => {
    const result = await adminSettingsAction(
      post({ intent: "something-else", moduleKey: "payslips" }),
    );

    expect(result).toMatchObject({ kind: "company-save", state: "error" });
    expect(put()).toBeUndefined();
  });

  it("refuses an enabled value that is not true or false", async () => {
    for (const enabled of ["yes", "1", ""]) {
      const result = await adminSettingsAction(
        post({ intent: "company-save", moduleKey: "payslips", enabled }),
      );
      expect(result).toEqual({
        kind: "company-save",
        state: "error",
        moduleKey: "payslips",
        message: "We could not save this change. Please try again.",
      });
    }
    expect(put()).toBeUndefined();
  });

  it("maps a server failure and keeps the affected component key on the error", async () => {
    setRespond((url) =>
      url.endsWith("/users/me") ? owner() : jsonResponse({ error_code: "INTERNAL" }, 500),
    );

    const company = await adminSettingsAction(
      post({ intent: "company-save", moduleKey: "payslips", enabled: "true" }),
    );
    expect(company).toEqual({
      kind: "company-save",
      state: "error",
      moduleKey: "payslips",
      message: "Something went wrong. Please try again in a few moments.",
    });

    restoreFetchMock();
    installFetchMock();
    setRespond((url) =>
      url.endsWith("/users/me") ? owner() : jsonResponse({ error_code: "INTERNAL" }, 500),
    );
    const member = await adminSettingsAction(
      post({ intent: "member-save", moduleKey: "your_team", userId: "u-a", value: "on" }),
    );
    expect(member).toEqual({
      kind: "member-save",
      state: "error",
      userId: "u-a",
      moduleKey: "your_team",
      message: "Something went wrong. Please try again in a few moments.",
    });
  });

  it("keeps a 403 refusal as a card error with the server's plain sentence", async () => {
    setRespond((url) =>
      url.endsWith("/users/me")
        ? owner()
        : jsonResponse({ message: "Only the first admin can change this." }, 403),
    );

    const result = await adminSettingsAction(
      post({ intent: "company-save", moduleKey: "payslips", enabled: "false" }),
    );

    expect(result).toEqual({
      kind: "company-save",
      state: "error",
      moduleKey: "payslips",
      message: "Only the first admin can change this.",
    });
    expect(window.localStorage.getItem("fenzit.web.session")).not.toBeNull();
  });

  it("logs out and redirects to /login on a 401 from the save", async () => {
    setRespond((url) =>
      url.endsWith("/users/me") ? owner() : jsonResponse({ error_code: "UNAUTHORIZED" }, 401),
    );

    let thrown: unknown = null;
    try {
      await adminSettingsAction(
        post({ intent: "member-save", moduleKey: "payslips", userId: "u-a", value: "on" }),
      );
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem("fenzit.web.session")).toBeNull();
  });

  it("refuses a member's company save with a redirect and no request", async () => {
    setRespond((url) =>
      url.endsWith("/users/me")
        ? jsonResponse({ id: "u-mem", role: "employee", name: "Meera", platformAdmin: false })
        : jsonResponse({}),
    );

    let thrown: unknown = null;
    try {
      await adminSettingsAction(
        post({ intent: "company-save", moduleKey: "payslips", enabled: "true" }),
      );
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toContain("/admin?denied=");
    expect(put()).toBeUndefined();
  });

  it("returns the member error shape for an invalid person value and sends nothing", async () => {
    const result = await adminSettingsAction(
      post({ intent: "member-save", moduleKey: "payslips", userId: "u-a", value: "maybe" }),
    );

    expect(result).toEqual({
      kind: "member-save",
      state: "error",
      userId: "u-a",
      moduleKey: "payslips",
      message: "We could not save this change. Please try again.",
    });
    expect(put()).toBeUndefined();
  });
});
