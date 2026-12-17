import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminReportsAction, adminReportsLoader } from "./adminReportsLoaders";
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

// The staff Reports loader/action wire contract: only platform admins pass,
// a dead read settles as a retry, an invalid form post sends nothing, and a
// resolve posts the action to the encoded report URL.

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
  if (url.includes("/admin/attachment-reports?status=open")) {
    return jsonResponse([
      {
        id: "r-1",
        jobId: "j-1",
        attachmentId: "a-1",
        reason: "spam",
        note: null,
        status: "open",
        photoHidden: false,
        photoUrl: null,
        createdAt: "2026-11-19T10:00:00+05:30",
      },
    ]);
  }
  if (url.includes("/resolve")) return jsonResponse({ id: "r-1", status: "hidden" });
  return jsonResponse({});
}

type LoaderArgs = Parameters<typeof adminReportsLoader>[0];
type ActionArgs = Parameters<typeof adminReportsAction>[0];

function loaderArgs(): LoaderArgs {
  return {
    request: new Request("https://console.test/admin/reports"),
    params: {},
  } as unknown as LoaderArgs;
}

function actionArgs(fields: Record<string, string>): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return {
    request: new Request("https://console.test/admin/reports", { method: "POST", body: form }),
    params: {},
  } as unknown as ActionArgs;
}

async function thrown(loader: Promise<unknown>): Promise<unknown> {
  try {
    await loader;
  } catch (error) {
    return error;
  }
  return null;
}

describe("adminReportsLoader", () => {
  it("loads the open queue for staff with the bearer token", async () => {
    const data = await adminReportsLoader(loaderArgs());
    expect(data.state).toBe("ok");
    if (data.state === "ok") expect(data.rows[0]?.id).toBe("r-1");
    const call = sentRequests().find((r) => r.url.includes("/attachment-reports?status=open"));
    expect(call?.headers.get("authorization")).toBe("Bearer tok-staff");
  });

  it("settles a failed read as state failed, not a throw", async () => {
    setRespond((url) =>
      url.includes("/attachment-reports") ? jsonResponse({}, 500) : respondDefault(url),
    );
    expect(await adminReportsLoader(loaderArgs())).toEqual({ state: "failed" });
  });

  it("clears the session and redirects to login on a 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    const error = await thrown(adminReportsLoader(loaderArgs()));
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("sends a non-staff visitor back to /admin with the refused address", async () => {
    role = "owner";
    const error = await thrown(adminReportsLoader(loaderArgs()));
    expect((error as Response).headers.get("Location")).toBe("/admin?denied=%2Fadmin%2Freports");
  });

  it("rethrows an aborted navigation instead of settling as failed", async () => {
    const controller = new AbortController();
    controller.abort();
    const error = await thrown(
      adminReportsLoader({
        request: new Request("https://console.test/admin/reports", { signal: controller.signal }),
        params: {},
      } as unknown as LoaderArgs),
    );
    expect(error).not.toBeInstanceOf(Response);
    expect(error).not.toBeNull();
  });
});

describe("adminReportsAction", () => {
  it("posts hide to the encoded report resolve URL and returns done", async () => {
    const result = await adminReportsAction({ ...actionArgs({ reportId: "r/1", action: "hide" }) });
    expect(result).toEqual({ state: "done", reportId: "r/1", action: "hide" });
    const post = sentRequests().find((r) => r.method === "POST");
    expect(post?.url).toContain("/api/v1/admin/attachment-reports/r%2F1/resolve");
    expect(post?.body).toEqual({ action: "hide" });
    expect(post?.headers.get("authorization")).toBe("Bearer tok-staff");
  });

  it.each([
    ["a missing reportId", { reportId: "", action: "dismiss" }],
    ["an unknown action", { reportId: "r-1", action: "delete" }],
    ["a missing action", { reportId: "r-1" }],
  ])("refuses %s without sending a request", async (_label, fields) => {
    const result = await adminReportsAction(actionArgs(fields));
    expect(result).toMatchObject({
      state: "error",
      message: "That action could not be sent. Refresh the page and try again.",
    });
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });

  it("maps a 409 already-resolved refusal to plain English on that row", async () => {
    setRespond((url) =>
      url.includes("/resolve")
        ? jsonResponse({ error_code: "REPORT_ALREADY_RESOLVED", message: "taken" }, 409)
        : respondDefault(url),
    );
    const result = await adminReportsAction(actionArgs({ reportId: "r-1", action: "dismiss" }));
    expect(result).toEqual({
      state: "error",
      reportId: "r-1",
      message: "Someone already handled this report. The list has been refreshed.",
    });
  });

  it("clears the session and redirects on 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    const error = await thrown(
      adminReportsAction(actionArgs({ reportId: "r-1", action: "dismiss" })),
    );
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("refuses a non-staff post before reading the form or calling resolve", async () => {
    role = "owner";
    const error = await thrown(adminReportsAction(actionArgs({ reportId: "r-1", action: "hide" })));
    expect((error as Response).headers.get("Location")).toBe("/admin?denied=%2Fadmin%2Freports");
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });

  it("rethrows a cancelled request instead of returning an error row", async () => {
    const controller = new AbortController();
    controller.abort();
    const form = new FormData();
    form.set("reportId", "r-1");
    form.set("action", "hide");
    const error = await thrown(
      adminReportsAction({
        request: new Request("https://console.test/admin/reports", {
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
