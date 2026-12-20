import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { ActionFunctionArgs } from "react-router";
import { adminLeaveAction } from "./leaveLoaders";
import { readSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The Leave action's contract: a type save validates the accrual shape and
// non-monthly rules before its changed-fields-only PATCH, every decision sends
// its own route and body (note on approve, reason on reject, a required
// reason on revoke), and a stale-decision refusal keeps the intent's kind so
// the card that submitted it shows the plain-English copy while the session
// stays signed in. Session loss still clears the token and redirects.

const OWNER = {
  id: "u-owner",
  role: "company_admin",
  name: "Ravi Kumar",
  platformAdmin: false,
  email: null,
  countryCode: "+91",
  phoneNumber: "9900000001",
  employeeCode: null,
  status: "active",
  isOwner: true,
};

const MEMBER = { ...OWNER, id: "u-member", role: "employee", isOwner: false };
const SAVE_ERROR = "That save could not be sent. Try again.";

function args(fields: Record<string, string>): ActionFunctionArgs {
  return {
    request: new Request("https://api.test.example/admin/company/leave", {
      method: "POST",
      body: new URLSearchParams(fields),
    }),
    params: {},
    context: {},
  } as unknown as ActionFunctionArgs;
}

const run = (fields: Record<string, string>) => adminLeaveAction(args(fields));

function okResponder(me: () => Response = () => jsonResponse(OWNER)) {
  return (url: string): Response => {
    if (new URL(url).pathname.endsWith("/users/me")) return me();
    return jsonResponse({});
  };
}

function failing(path: string, status: number, body: Record<string, unknown>): void {
  setRespond((url) => {
    const pathname = new URL(url).pathname;
    if (pathname.endsWith("/users/me")) return jsonResponse(OWNER);
    if (pathname.includes(path)) return jsonResponse(body, status);
    return jsonResponse({});
  });
}

function writes(): ReturnType<typeof sentRequests> {
  return sentRequests().filter((r) => !r.url.endsWith("/users/me"));
}

async function thrownResponse(promise: Promise<unknown>): Promise<Response> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof Response) return error;
    throw error;
  }
  throw new Error("expected a redirect response");
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Ravi" });
  setRespond(okResponder());
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
});

describe("adminLeaveAction: decisions", () => {
  it("sends the approval note as the note body and reports done", async () => {
    const result = await run({ intent: "approve", id: "r-1", reason: "  Enjoy  " });

    expect(result).toEqual({ kind: "approve", state: "done", requestId: "r-1" });
    const post = writes()[0];
    expect(post?.method).toBe("POST");
    expect(post?.url?.endsWith("/api/v1/attendance/leave/r-1/approve")).toBe(true);
    expect(post?.body).toEqual({ note: "Enjoy" });
  });

  it("sends the decline reason as the reason body and reports done", async () => {
    const result = await run({ intent: "reject", id: "r-1", reason: "  Peak week  " });

    expect(result).toEqual({ kind: "reject", state: "done", requestId: "r-1" });
    const post = writes()[0];
    expect(post?.url?.endsWith("/api/v1/attendance/leave/r-1/reject")).toBe(true);
    expect(post?.body).toEqual({ reason: "Peak week" });
  });

  it("requires a reason before revoking and sends it on the wire", async () => {
    expect(await run({ intent: "revoke", id: "r-1", reason: "   " })).toEqual({
      kind: "revoke",
      state: "error",
      message: "Give a reason — the employee sees why their approved leave was revoked.",
      requestId: "r-1",
    });
    expect(writes()).toHaveLength(0);

    const result = await run({ intent: "revoke", id: "r-1", reason: "  Stale booking  " });
    expect(result).toEqual({ kind: "revoke", state: "done", requestId: "r-1" });
    const post = writes()[0];
    expect(post?.url?.endsWith("/api/v1/attendance/leave/r-1/revoke")).toBe(true);
    expect(post?.body).toEqual({ reason: "Stale booking" });
  });

  it("refuses a decision with no request id before any request", async () => {
    expect(await run({ intent: "approve", id: " ", reason: "ok" })).toEqual({
      kind: "save-type",
      state: "error",
      message: SAVE_ERROR,
    });
    expect(writes()).toHaveLength(0);
  });

  it("caps a long decision note or reason at 500 characters", async () => {
    const long = "x".repeat(600);
    await run({ intent: "approve", id: "r-1", reason: long });
    await run({ intent: "reject", id: "r-2", reason: long });
    await run({ intent: "revoke", id: "r-3", reason: long });

    for (const req of writes()) {
      const body = req.body as Record<string, string>;
      expect(Object.values(body)[0]).toHaveLength(500);
    }
  });
});

describe("adminLeaveAction: refusals keep the submitting intent", () => {
  it("maps a stale approval refusal to the approve kind and keeps the session", async () => {
    failing("/r-1/approve", 409, { error_code: "LEAVE_NOT_PENDING" });
    const result = await run({ intent: "approve", id: "r-1", reason: "ok" });

    expect(result).toEqual({
      kind: "approve",
      state: "error",
      message: "That request is no longer waiting for a decision. The list has been refreshed.",
      requestId: "r-1",
    });
    expect(readSession()?.token).toBe("tok-1");
  });

  it("maps a stale rejection refusal to the reject kind", async () => {
    failing("/r-1/reject", 409, { error_code: "LEAVE_NOT_PENDING" });
    const result = await run({ intent: "reject", id: "r-1", reason: "no" });

    expect(result.kind).toBe("reject");
    expect(result.state).toBe("error");
  });

  it("maps a non-revocable refusal to the revoke kind with its copy", async () => {
    failing("/r-1/revoke", 409, { error_code: "LEAVE_NOT_REVOKABLE" });
    const result = await run({ intent: "revoke", id: "r-1", reason: "Stale" });

    expect(result).toEqual({
      kind: "revoke",
      state: "error",
      message: "Only leave that has not started yet can be revoked.",
      requestId: "r-1",
    });
  });

  it("maps a type-save refusal to the save-type kind with its copy", async () => {
    failing("/types/t-old", 422, { error_code: "LEAVE_TYPE_NOT_CONFIGURABLE" });
    const result = await run({
      intent: "save-type",
      typeId: "t-old",
      mode: "monthly",
      enabled: "true",
    });

    expect(result).toEqual({
      kind: "save-type",
      state: "error",
      message: "That leave type is kept for history and cannot be edited.",
    });
    expect(readSession()?.token).toBe("tok-1");
  });
});

describe("adminLeaveAction: auth and permission boundaries", () => {
  it("clears the session and redirects on a 401", async () => {
    setRespond(okResponder(() => jsonResponse({ error_code: "UNAUTHORIZED" }, 401)));
    const response = await thrownResponse(run({ intent: "approve", id: "r-1", reason: "" }));

    expect(response.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("refuses a non-owner before reading or writing any leave data", async () => {
    setRespond(okResponder(() => jsonResponse(MEMBER)));
    const response = await thrownResponse(run({ intent: "approve", id: "r-1", reason: "" }));

    expect(response.headers.get("Location")).toBe("/admin?denied=%2Fadmin%2Fcompany%2Fleave");
    expect(writes()).toHaveLength(0);
  });

  it("does not treat an already-aborted request as an error result", async () => {
    const controller = new AbortController();
    controller.abort();
    setRespond(okResponder());
    const aborted = adminLeaveAction({
      request: new Request("https://api.test.example/admin/company/leave", {
        method: "POST",
        body: new URLSearchParams({ intent: "approve", id: "r-1" }),
        signal: controller.signal,
      }),
      params: {},
      context: {},
    } as unknown as ActionFunctionArgs);

    let thrown: unknown;
    try {
      await aborted;
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(DOMException);
    expect((thrown as DOMException).name).toBe("AbortError");
  });
});
