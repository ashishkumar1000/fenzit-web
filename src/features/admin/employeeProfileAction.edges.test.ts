import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { employeeProfileAction } from "./employeeProfileLoaders";
import { clearSession, readSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The profile action's failure edges: an unknown intent sends nothing, the
// activate intent maps refusals by status and error code and signs out on a
// dead session, and the manager intent signs out on 401 and maps other errors.

type ActionArgs = Parameters<typeof employeeProfileAction>[0];

function post(fields: Record<string, string>, signal?: AbortSignal): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const request = new Request("http://localhost/admin/company/employees/u-a", {
    method: "POST",
    body: form,
    signal,
  });
  return { request, params: { userId: "u-a" }, context: undefined } as unknown as ActionArgs;
}

const MGR = "11111111-1111-4111-8111-111111111111";

function owner(): Response {
  return jsonResponse({ id: "u-own", role: "company_admin", name: "Ravi", platformAdmin: false });
}

function answerActive(status: number, body: Record<string, unknown>): void {
  setRespond((url) => {
    if (url.endsWith("/users/me")) return owner();
    if (url.endsWith("/members/u-a/active")) return jsonResponse(body, status);
    return jsonResponse({});
  });
}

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

describe("employeeProfileAction: activate refusals", () => {
  it("refuses an unknown intent without reading or writing anything", async () => {
    const result = await employeeProfileAction(post({ intent: "mystery" }));
    expect(result).toEqual({
      kind: "activate",
      state: "error",
      message: "We could not understand this request. Please try again.",
    });
    expect(sentRequests()).toHaveLength(0);
  });

  it("shows a 4xx body sentence verbatim and keeps the session", async () => {
    answerActive(400, {
      error_code: "VALIDATION_ERROR",
      message: "That person is no longer active.",
    });
    const result = await employeeProfileAction(post({ intent: "activate", active: "false" }));
    expect(result).toEqual({
      kind: "activate",
      state: "error",
      message: "That person is no longer active.",
    });
    expect(readSession()).not.toBeNull();
    const patch = sentRequests().find((r) => r.method === "PATCH");
    expect(patch?.url).toContain("/members/u-a/active");
    expect(patch?.body).toEqual({ active: false });
  });

  it("uses the refusal copy for a 403 plain-English refusal without signing out", async () => {
    answerActive(403, {
      error_code: "FORBIDDEN",
      message: "Only the owner can change this person.",
    });
    const result = await employeeProfileAction(post({ intent: "activate", active: "false" }));
    expect(result).toEqual({
      kind: "activate",
      state: "error",
      message: "Only the owner can change this person.",
    });
    expect(readSession()).not.toBeNull();
  });

  it("treats a guard 403 as a dead session and redirects to sign in", async () => {
    answerActive(403, { error_code: "FORBIDDEN", message: "Forbidden resource" });
    let thrown: unknown = null;
    try {
      await employeeProfileAction(post({ intent: "activate", active: "false" }));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("maps a 4xx with no usable sentence and a 5xx through the error-code table", async () => {
    answerActive(409, { error_code: "UNKNOWN_STATE" });
    const generic = await employeeProfileAction(post({ intent: "activate", active: "false" }));
    expect(generic).toEqual({
      kind: "activate",
      state: "error",
      message: "Something went wrong. Please try again.",
    });
    answerActive(500, { error_code: "INTERNAL_ERROR", message: "boom" });
    const server = await employeeProfileAction(post({ intent: "activate", active: "true" }));
    expect(server).toEqual({
      kind: "activate",
      state: "error",
      message: "Something went wrong. Please try again in a few moments.",
    });
  });

  it("lets an aborted request's error through instead of mapping it to copy", async () => {
    const controller = new AbortController();
    controller.abort();
    let thrown: unknown = null;
    try {
      await employeeProfileAction(post({ intent: "activate", active: "false" }, controller.signal));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(DOMException);
    expect((thrown as DOMException).name).toBe("AbortError");
    expect(sentRequests()).toHaveLength(0);
  });
});

describe("employeeProfileAction: manager failure edges", () => {
  it("signs out on a 401 and maps any other manager failure", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return owner();
      if (url.endsWith("/members/u-a/manager"))
        return jsonResponse({ error_code: "UNAUTHORIZED", message: "gone" }, 401);
      return jsonResponse({});
    });
    let thrown: unknown = null;
    try {
      await employeeProfileAction(post({ intent: "manager", managerId: MGR }));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Response);
    expect((thrown as Response).headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();

    writeSession({ token: "tok-1", name: "Ravi" });
    setRespond((url) => {
      if (url.endsWith("/users/me")) return owner();
      if (url.endsWith("/members/u-a/manager"))
        return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
      return jsonResponse({});
    });
    const result = await employeeProfileAction(post({ intent: "manager", managerId: MGR }));
    expect(result).toEqual({
      kind: "manager",
      state: "error",
      message: "Something went wrong. Please try again in a few moments.",
    });
  });
});
