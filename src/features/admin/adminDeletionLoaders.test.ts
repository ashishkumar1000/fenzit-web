import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminDeletionAction, adminDeletionLoader } from "./adminDeletionLoaders";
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

// The staff Deletion requests loader/action wire contract: platform-admin
// only, a failed read settles as retryable, invalid posts send nothing, a 403
// stays a row error (not a sign-out) and only a 401 ends the session.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let role: "staff" | "owner" = "staff";

beforeEach(() => {
  role = "staff";
  installFetchMock();
  setRespond(respondDefault);
  writeSession({ token: "tok-staff", name: "Ravi" });
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse(
      role === "staff"
        ? { id: "u-staff", role: null, name: "Ravi", platformAdmin: true }
        : { id: "u-owner", role: "company_admin", name: "Beta", platformAdmin: false },
    );
  }
  if (url.includes("/admin/account-deletion-requests?status=open")) {
    return jsonResponse([
      {
        id: "dr-1",
        name: "Asha Rao",
        phoneNumber: "9876543210",
        countryCode: "+91",
        source: "app",
        requestedAt: "2026-11-19T10:00:00+05:30",
      },
    ]);
  }
  if (url.includes("/resolve")) {
    return jsonResponse({ requestId: "dr-1", action: "complete", resolvedAt: "2026-11-30" });
  }
  return jsonResponse({});
}

type LoaderArgs = Parameters<typeof adminDeletionLoader>[0];
type ActionArgs = Parameters<typeof adminDeletionAction>[0];

function loaderArgs(): LoaderArgs {
  return {
    request: new Request("https://console.test/admin/deletion-requests"),
    params: {},
  } as unknown as LoaderArgs;
}

function actionArgs(fields: Record<string, string>): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return {
    request: new Request("https://console.test/admin/deletion-requests", {
      method: "POST",
      body: form,
    }),
    params: {},
  } as unknown as ActionArgs;
}

async function thrown(run: Promise<unknown>): Promise<unknown> {
  try {
    await run;
  } catch (error) {
    return error;
  }
  return null;
}

describe("adminDeletionLoader", () => {
  it("loads the open requests for staff with the bearer token", async () => {
    const data = await adminDeletionLoader(loaderArgs());
    expect(data.state).toBe("ok");
    if (data.state === "ok") expect(data.rows[0]?.id).toBe("dr-1");
    const call = sentRequests().find((r) =>
      r.url.includes("account-deletion-requests?status=open"),
    );
    expect(call?.headers.get("authorization")).toBe("Bearer tok-staff");
  });

  it("settles a failed read as state failed", async () => {
    setRespond((url) =>
      url.includes("account-deletion-requests") ? jsonResponse({}, 500) : respondDefault(url),
    );
    expect(await adminDeletionLoader(loaderArgs())).toEqual({ state: "failed" });
  });

  it("clears the session and redirects on 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    const error = await thrown(adminDeletionLoader(loaderArgs()));
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("sends a non-staff visitor to /admin with the refused address", async () => {
    role = "owner";
    const error = await thrown(adminDeletionLoader(loaderArgs()));
    expect((error as Response).headers.get("Location")).toBe(
      "/admin?denied=%2Fadmin%2Fdeletion-requests",
    );
  });

  it("rethrows an aborted request instead of settling as failed", async () => {
    const controller = new AbortController();
    controller.abort();
    const error = await thrown(
      adminDeletionLoader({
        request: new Request("https://console.test/admin/deletion-requests", {
          signal: controller.signal,
        }),
        params: {},
      } as unknown as LoaderArgs),
    );
    expect(error).not.toBeInstanceOf(Response);
    expect(error).not.toBeNull();
  });
});

describe("adminDeletionAction", () => {
  it.each([
    ["complete", "dr-1"],
    ["reject", "dr/2"],
  ] as const)(
    "posts %s to the encoded resolve endpoint and returns done",
    async (action, requestId) => {
      const result = await adminDeletionAction(actionArgs({ requestId, action }));
      expect(result).toEqual({ state: "done", requestId, action });
      const post = sentRequests().find((r) => r.method === "POST");
      expect(post?.url).toContain(
        `/api/v1/admin/account-deletion-requests/${encodeURIComponent(requestId)}/resolve`,
      );
      expect(post?.body).toEqual({ action });
      expect(post?.headers.get("authorization")).toBe("Bearer tok-staff");
    },
  );

  it.each([
    ["a missing requestId", { requestId: "", action: "complete" }],
    ["an unknown action", { requestId: "dr-1", action: "delete" }],
    ["a missing action", { requestId: "dr-1" }],
  ])("refuses %s without sending a request", async (_label, fields) => {
    const result = await adminDeletionAction(actionArgs(fields));
    expect(result).toMatchObject({
      state: "error",
      message: "That action could not be sent. Refresh the page and try again.",
    });
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });

  it("keeps a 403 refusal as an error row and keeps the session", async () => {
    setRespond((url) =>
      url.includes("/resolve")
        ? jsonResponse(
            { error_code: "FORBIDDEN", message: "You cannot resolve your own request." },
            403,
          )
        : respondDefault(url),
    );
    const result = await adminDeletionAction(actionArgs({ requestId: "dr-1", action: "complete" }));
    expect(result).toEqual({
      state: "error",
      requestId: "dr-1",
      message: "You are not allowed to do this.",
    });
    expect(window.localStorage.getItem(SESSION_KEY)).not.toBeNull();
  });

  it("maps an already-resolved 409 to plain English on its row", async () => {
    setRespond((url) =>
      url.includes("/resolve")
        ? jsonResponse({ error_code: "DELETION_REQUEST_ALREADY_RESOLVED", message: "taken" }, 409)
        : respondDefault(url),
    );
    const result = await adminDeletionAction(actionArgs({ requestId: "dr-1", action: "reject" }));
    expect(result).toEqual({
      state: "error",
      requestId: "dr-1",
      message: "Someone already handled this request. The list has been refreshed.",
    });
  });

  it("clears the session and redirects on 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    const error = await thrown(
      adminDeletionAction(actionArgs({ requestId: "dr-1", action: "complete" })),
    );
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("sends a non-staff post to /admin without resolving anything", async () => {
    role = "owner";
    const error = await thrown(
      adminDeletionAction(actionArgs({ requestId: "dr-1", action: "complete" })),
    );
    expect((error as Response).headers.get("Location")).toBe(
      "/admin?denied=%2Fadmin%2Fdeletion-requests",
    );
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });

  it("rethrows an aborted request instead of returning an error row", async () => {
    const controller = new AbortController();
    controller.abort();
    const form = new FormData();
    form.set("requestId", "dr-1");
    form.set("action", "complete");
    const error = await thrown(
      adminDeletionAction({
        request: new Request("https://console.test/admin/deletion-requests", {
          method: "POST",
          body: form,
          signal: controller.signal,
        }),
        params: {},
      } as unknown as ActionArgs),
    );
    expect(error).not.toBeInstanceOf(Response);
    expect(error).not.toBeNull();
  });
});
