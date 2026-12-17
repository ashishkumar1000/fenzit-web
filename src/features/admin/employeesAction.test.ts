import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminEmployeesAction } from "./adminBrowseLoaders";
import { clearSession, SESSION_KEY, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The employees action's intent is a server-side guard: an unknown or missing
// intent must never be written as a job-settings save, and must send nothing.

type ActionArgs = Parameters<typeof adminEmployeesAction>[0];

function post(fields: Record<string, string>): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const request = new Request("http://localhost/admin/company/employees", {
    method: "POST",
    body: form,
  });
  return { request, params: {}, context: undefined } as unknown as ActionArgs;
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

function ownerResponder(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-owner",
      role: "company_admin",
      name: "Ravi",
      platformAdmin: false,
      email: null,
      countryCode: "+91",
      phoneNumber: "9000000000",
    });
  }
  if (url.includes("/resend-sms")) return jsonResponse({ sms_status: "sent" });
  if (url.endsWith("/auth/invite")) {
    return jsonResponse({ invite_id: "i-1", employee_code: "E-20", sms_status: "sent" });
  }
  if (url.includes("/job-settings")) return jsonResponse({});
  return jsonResponse({});
}

beforeEach(() => {
  installFetchMock();
  setRespond(ownerResponder);
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("adminEmployeesAction: the invite's manager shape", () => {
  const invite = {
    intent: "invite",
    name: "Meera",
    countryCode: "+91",
    phoneNumber: "9812345678",
  };

  it("refuses a managerId that is not an id, visibly and without a request", async () => {
    const result = await adminEmployeesAction(post({ ...invite, managerId: "not-an-id" }));
    expect(result).toMatchObject({
      kind: "invite",
      state: "error",
      message: "Please choose a reporting manager from the list.",
    });
    // Never a silent drop: nothing left the browser with a mangled manager.
    expect(sentRequests()).toHaveLength(0);
  });
});

describe("adminEmployeesAction: the intent guard", () => {
  it.each([
    ["an unknown intent", { intent: "delete-everyone", userId: "u-b", canCreateJobs: "on" }],
    ["a missing intent", { userId: "u-b", canCreateJobs: "on" }],
    ["an empty intent", { intent: "", userId: "u-b", canCreateJobs: "on" }],
  ])("refuses %s and sends nothing", async (_label, fields) => {
    const result = await adminEmployeesAction(post(fields));
    expect(result).toMatchObject({ kind: "job-settings", state: "error", userId: "u-b" });
    expect(sentRequests()).toHaveLength(0);
  });
});

describe("adminEmployeesAction: invite", () => {
  const invite = {
    intent: "invite",
    name: "Meera",
    countryCode: "+91",
    phoneNumber: "98123 45678",
    managerId: "22222222-2222-4222-8222-222222222222",
  };

  it("sends the trimmed invite with its manager and reports the SMS outcome and code", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    const result = await adminEmployeesAction(post(invite));
    expect(result).toEqual({
      kind: "invite",
      state: "done",
      smsStatus: "sent",
      employeeCode: "E-20",
    });
    const call = sentRequests().find((r) => r.method === "POST");
    expect(call?.url).toEndWith("/api/v1/auth/invite");
    expect(call?.body).toEqual({
      countryCode: "+91",
      phoneNumber: "9812345678",
      name: "Meera",
      managerId: "22222222-2222-4222-8222-222222222222",
    });
    expect(call?.headers.get("authorization")).toBe("Bearer tok-owner");
  });

  it("omits managerId when not supplied", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    await adminEmployeesAction(post({ ...invite, managerId: "" }));
    const call = sentRequests().find((r) => r.method === "POST");
    expect(call?.body).toEqual({
      countryCode: "+91",
      phoneNumber: "9812345678",
      name: "Meera",
    });
  });

  it.each([
    ["a blank name", { ...invite, name: "   " }],
    ["an invalid country code", { ...invite, countryCode: "91" }],
    ["a too-short phone", { ...invite, phoneNumber: "12345" }],
    ["a too-long phone", { ...invite, phoneNumber: "1234567890123456" }],
  ])("refuses %s visibly without a request", async (_label, fields) => {
    const result = await adminEmployeesAction(post(fields));
    expect(result).toMatchObject({
      kind: "invite",
      state: "error",
      message:
        "Please enter the employee's name and a valid phone number (6 to 15 digits) before sending the invitation.",
    });
    expect(sentRequests()).toHaveLength(0);
  });

  it("keeps a plain 403 refusal message and does not sign the owner out", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    setRespond((url) =>
      url.endsWith("/auth/invite")
        ? jsonResponse(
            { error_code: "FORBIDDEN", message: "Only the owner can invite people." },
            403,
          )
        : ownerResponder(url),
    );
    const result = await adminEmployeesAction(post(invite));
    expect(result).toEqual({
      kind: "invite",
      state: "error",
      message: "Only the owner can invite people.",
    });
    expect(window.localStorage.getItem(SESSION_KEY)).not.toBeNull();
  });

  it("clears the session and redirects on a 401", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : ownerResponder(url)));
    const error = await adminEmployeesAction(post(invite)).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });
});

describe("adminEmployeesAction: resend", () => {
  it("sends the invite again and reports the SMS status", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    const result = await adminEmployeesAction(post({ intent: "resend", userId: "u-9" }));
    expect(result).toEqual({ kind: "resend", state: "done", userId: "u-9", smsStatus: "sent" });
    const call = sentRequests().find((r) => r.method === "POST");
    expect(call?.url).toMatch(/\/api\/v1\/auth\/invite\/u-9\/resend-sms$/);
  });

  it("refuses an empty userId without posting", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    const result = await adminEmployeesAction(post({ intent: "resend", userId: "" }));
    expect(result).toEqual({
      kind: "resend",
      state: "error",
      userId: "",
      message: "We could not send the invitation again. Please try again.",
    });
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });

  it("maps a failed resend to an error row", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    setRespond((url) =>
      url.includes("/resend-sms")
        ? jsonResponse({ error_code: "RATE_LIMITED", message: "slow down" }, 429)
        : ownerResponder(url),
    );
    const result = await adminEmployeesAction(post({ intent: "resend", userId: "u-9" }));
    expect(result).toMatchObject({
      kind: "resend",
      state: "error",
      userId: "u-9",
      message: "You have tried too many times. Please wait a few minutes and try again.",
    });
  });
});

describe("adminEmployeesAction: job settings", () => {
  it("saves exactly the two checkboxes and returns done", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    const result = await adminEmployeesAction(
      post({
        intent: "job-settings",
        userId: "u-5",
        canCreateJobs: "on",
        jobApprovalRequired: "on",
      }),
    );
    expect(result).toEqual({ kind: "job-settings", state: "done", userId: "u-5" });
    const call = sentRequests().find((r) => r.method === "PATCH");
    expect(call?.url).toContain("/api/v1/members/u-5/job-settings");
    expect(call?.body).toEqual({ canCreateJobs: true, jobApprovalRequired: true });
  });

  it("omits unticked checkboxes as false", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    await adminEmployeesAction(
      post({ intent: "job-settings", userId: "u-5", canCreateJobs: "on" }),
    );
    const call = sentRequests().find((r) => r.method === "PATCH");
    expect(call?.body).toEqual({ canCreateJobs: true, jobApprovalRequired: false });
  });

  it("refuses an empty userId without patching", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    const result = await adminEmployeesAction(
      post({ intent: "job-settings", userId: "", canCreateJobs: "on" }),
    );
    expect(result).toEqual({
      kind: "job-settings",
      state: "error",
      userId: "",
      message: "We could not save the job settings. Please try again.",
    });
    expect(sentRequests().filter((r) => r.method === "PATCH")).toHaveLength(0);
  });

  it.each([
    ["invite", { intent: "invite", name: "Meera", countryCode: "+91", phoneNumber: "9812345678" }],
    ["resend", { intent: "resend", userId: "u-9" }],
    ["job-settings", { intent: "job-settings", userId: "u-5", canCreateJobs: "on" }],
  ])("refuses a non-owner %s with the refused address and no write", async (_name, fields) => {
    writeSession({ token: "tok-non-owner", name: "Priya" });
    setRespond((url) =>
      url.endsWith("/users/me")
        ? jsonResponse({
            id: "u-emp",
            role: "employee",
            name: "Priya",
            platformAdmin: false,
          })
        : ownerResponder(url),
    );
    const error = await adminEmployeesAction(post(fields)).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe(
      "/admin?denied=%2Fadmin%2Fcompany%2Femployees",
    );
    expect(sentRequests().filter((r) => r.method !== "GET")).toHaveLength(0);
  });

  it("maps a refused save to an error result", async () => {
    writeSession({ token: "tok-owner", name: "Ravi" });
    setRespond((url) =>
      url.includes("/members/u-5/job-settings")
        ? jsonResponse(
            { error_code: "FORBIDDEN", message: "Only the owner can change job settings." },
            403,
          )
        : ownerResponder(url),
    );
    const result = await adminEmployeesAction(
      post({ intent: "job-settings", userId: "u-5", canCreateJobs: "on" }),
    );
    expect(result).toMatchObject({
      kind: "job-settings",
      state: "error",
      userId: "u-5",
      message: "Only the owner can change job settings.",
    });
  });
});
