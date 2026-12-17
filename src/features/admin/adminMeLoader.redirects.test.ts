import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminMeLoader } from "./adminMeLoader";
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

// The Me loader's old deep links move to the shared jobs page tabs, a dead
// session signs out, a broken profile read fails the page, and a cancelled
// navigation is rethrown rather than rendered as failed.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  setRespond(respondMember);
  writeSession({ token: "tok-1", name: "Priya" });
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function respondMember(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-emp",
      role: "employee",
      name: "Priya",
      platformAdmin: false,
      email: null,
      countryCode: "+91",
      phoneNumber: "9876543210",
      employeeCode: "E-1",
      status: "active",
    });
  }
  return jsonResponse({});
}

type LoaderArgs = Parameters<typeof adminMeLoader>[0];

function args(path: string): LoaderArgs {
  return {
    request: new Request(`https://console.test${path}`),
    params: {},
  } as unknown as LoaderArgs;
}

async function thrown(run: Promise<unknown>): Promise<unknown> {
  try {
    await run;
  } catch (error) {
    return error;
  }
  return null;
}

describe("adminMeLoader: deep-link redirects and failure paths", () => {
  it("moves an old ?range= report link to the jobs report tab with the window kept", async () => {
    const error = await thrown(adminMeLoader(args("/admin/me?range=7")));
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe(
      "/admin/company/jobs?range=7&tab=report",
    );
    // The redirect happens before any own-scope read.
    expect(sentRequests()).toHaveLength(0);
  });

  it("moves an old ?rejectedCursor= link to the jobs rejected tab with both params", async () => {
    const error = await thrown(adminMeLoader(args("/admin/me?range=30&rejectedCursor=c-next")));
    expect((error as Response).headers.get("Location")).toBe(
      "/admin/company/jobs?range=30&rejectedCursor=c-next&tab=rejected",
    );
    expect(sentRequests()).toHaveLength(0);
  });

  it("clears the session and redirects on a 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondMember(url)));
    const error = await thrown(adminMeLoader(args("/admin/me")));
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("returns state failed on a dead profile read and leaves the session in place", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 500) : respondMember(url)));
    expect(await adminMeLoader(args("/admin/me"))).toEqual({ state: "failed" });
    expect(window.localStorage.getItem(SESSION_KEY)).not.toBeNull();
  });

  it("rethrows an aborted navigation instead of settling as failed", async () => {
    const controller = new AbortController();
    controller.abort();
    const error = await thrown(
      adminMeLoader({
        request: new Request("https://console.test/admin/me", { signal: controller.signal }),
        params: {},
      } as unknown as LoaderArgs),
    );
    expect(error).not.toBeInstanceOf(Response);
    expect(error).not.toBeNull();
  });

  it.each([
    ["an owner", { id: "u-owner", role: "company_admin", name: "Ravi", platformAdmin: false }],
    ["a staff account", { id: "u-staff", role: null, name: "Ravi Staff", platformAdmin: true }],
  ])("refuses %s from the member-only Me page with zero own-scope reads", async (_who, me) => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse(me) : respondMember(url)));
    const error = await thrown(adminMeLoader(args("/admin/me")));
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/admin?denied=%2Fadmin%2Fme");
    expect(sentRequests().filter((r) => r.url.includes("/attendance/me"))).toHaveLength(0);
  });
});
