import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminAccountAction } from "./adminAccountAction";
import { adminAccountLoader } from "./adminAccountLoader";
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

// The staff Account loader and action contract: the lookup phone is joined
// from the form fields, 404/400 become their own notices, only staff get in,
// and each flag write posts to its exact endpoint before redirecting back to
// the same phone.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let role: "staff" | "owner" = "staff";
let lookupStatus = 200;

beforeEach(() => {
  role = "staff";
  lookupStatus = 200;
  installFetchMock();
  setRespond(respondDefault);
  writeSession({ token: "tok-staff", name: "Ravi" });
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function staffMe(): Record<string, unknown> {
  return role === "staff"
    ? {
        id: "u-staff",
        role: null,
        name: "Ravi",
        platformAdmin: true,
        email: null,
        countryCode: "+91",
        phoneNumber: "9000000000",
      }
    : {
        id: "u-owner",
        role: "company_admin",
        name: "Beta",
        platformAdmin: false,
        email: null,
        countryCode: "+91",
        phoneNumber: "9000000000",
      };
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) return jsonResponse(staffMe());
  if (url.includes("/country-codes")) {
    return jsonResponse([{ dialCode: "+91", countryName: "India", iso2: "IN" }]);
  }
  if (url.includes("/admin/users/lookup")) {
    if (lookupStatus !== 200)
      return jsonResponse({ error_code: "RESOURCE_NOT_FOUND" }, lookupStatus);
    return jsonResponse({ user: { id: "u-1" }, counts: {}, memberships: [] });
  }
  if (url.includes("/platform-admin")) {
    return jsonResponse({ userId: "u-1", platformAdmin: true });
  }
  if (url.includes("/disable")) return jsonResponse({ userId: "u-1", disabled: true });
  if (url.includes("/enable")) return jsonResponse({ userId: "u-1", disabled: false });
  return jsonResponse({});
}

type LoaderArgs = Parameters<typeof adminAccountLoader>[0];
type ActionArgs = Parameters<typeof adminAccountAction>[0];

function loaderArgs(path: string): LoaderArgs {
  return {
    request: new Request(`https://console.test${path}`),
    params: {},
  } as unknown as LoaderArgs;
}

function actionArgs(fields: Record<string, string>): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return {
    request: new Request("https://console.test/admin/account", { method: "POST", body: form }),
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

describe("adminAccountLoader", () => {
  it("is idle with the country list when no number was searched", async () => {
    const data = await adminAccountLoader(loaderArgs("/admin/account"));
    expect(data.state).toBe("idle");
    expect(data.state === "idle" && data.countries[0]?.dialCode).toBe("+91");
    expect(sentRequests().some((r) => r.url.includes("/admin/users/lookup"))).toBe(false);
  });

  it("joins the dial code and the cleaned number, returning the dossier and caller id", async () => {
    const data = await adminAccountLoader(
      loaderArgs("/admin/account?dialCode=%2B44&number=7700%20123-456"),
    );
    expect(data.state).toBe("found");
    if (data.state === "found") {
      expect(data.phone).toBe("+447700123456");
      expect(data.meUserId).toBe("u-staff");
    }
    const call = sentRequests().find((r) => r.url.includes("/admin/users/lookup"));
    expect(call?.url).toContain(`phone=${encodeURIComponent("+447700123456")}`);
    expect(call?.headers.get("authorization")).toBe("Bearer tok-staff");
  });

  it("returns not-found on a 404 and invalid on a 400", async () => {
    const notFound = await adminAccountLoader(loaderArgs("/admin/account?number=9876543210"));
    expect(notFound.state).toBe("found");

    lookupStatus = 404;
    const missing = await adminAccountLoader(loaderArgs("/admin/account?number=9876543210"));
    expect(missing.state).toBe("not-found");
    if (missing.state === "not-found") expect(missing.phone).toBe("+919876543210");

    lookupStatus = 400;
    const invalid = await adminAccountLoader(loaderArgs("/admin/account?number=12"));
    expect(invalid.state).toBe("invalid");
  });

  it("returns the fallback countries when the public list is empty", async () => {
    setRespond((url) => {
      if (url.includes("/country-codes")) return jsonResponse([]);
      return respondDefault(url);
    });
    const data = await adminAccountLoader(loaderArgs("/admin/account"));
    expect(data.state).toBe("idle");
    expect(data.state === "idle" && data.countries.length).toBeGreaterThan(0);
  });

  it("keeps the India fallback when the country-list request fails offline", async () => {
    setRespond((url) => {
      if (url.includes("/country-codes")) throw new TypeError("offline");
      return respondDefault(url);
    });
    const data = await adminAccountLoader(loaderArgs("/admin/account"));
    expect(data.state).toBe("idle");
    if (data.state === "idle") {
      expect(data.countries.some((country) => country.dialCode === "+91")).toBe(true);
    }
  });

  it("returns the error state with fallback countries when the lookup is a 500", async () => {
    lookupStatus = 500;
    const data = await adminAccountLoader(loaderArgs("/admin/account?number=9876543210"));
    expect(data.state).toBe("error");
    expect(data.countries.length).toBeGreaterThan(0);
  });

  it("clears the session and redirects on 401, and refuses an owner with /admin", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    let error = await thrown(adminAccountLoader(loaderArgs("/admin/account")));
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();

    writeSession({ token: "tok-staff", name: "Ravi" });
    setRespond(respondDefault);
    role = "owner";
    error = await thrown(adminAccountLoader(loaderArgs("/admin/account?number=9876543210")));
    expect((error as Response).headers.get("Location")).toBe("/admin?denied=%2Fadmin%2Faccount");
  });

  it("rethrows an aborted lookup instead of returning an error state", async () => {
    const controller = new AbortController();
    controller.abort();
    const error = await thrown(
      adminAccountLoader({
        request: new Request("https://console.test/admin/account?number=9876543210", {
          signal: controller.signal,
        }),
        params: {},
      } as unknown as LoaderArgs),
    );
    expect(error).not.toBeInstanceOf(Response);
    expect(error).not.toBeNull();
  });
});

describe("adminAccountAction", () => {
  it("redirects to login when there is no saved session", async () => {
    clearSession();
    const error = await thrown(
      adminAccountAction(actionArgs({ intent: "promote", userId: "u-1" })),
    );
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(sentRequests()).toHaveLength(0);
  });

  it.each([
    ["promote", "/api/v1/admin/users/u-1/platform-admin", { value: true }, "POST"],
    ["demote", "/api/v1/admin/users/u-1/platform-admin", { value: false }, "POST"],
    ["disable", "/api/v1/admin/users/u-1/disable", undefined, "POST"],
    ["enable", "/api/v1/admin/users/u-1/enable", undefined, "POST"],
  ])("posts %s to its endpoint, then redirects to the same phone", async (intent, path, body) => {
    const error = await thrown(
      adminAccountAction(actionArgs({ intent, userId: "u-1", phone: "+919876543210" })),
    );
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe(
      "/admin/account?phone=%2B919876543210",
    );
    const post = sentRequests().find((r) => r.method === "POST");
    expect(post?.url).toContain(path);
    expect(post?.headers.get("authorization")).toBe("Bearer tok-staff");
    if (body !== undefined) {
      expect(post?.body).toEqual(body);
      expect(post?.headers.get("content-type")).toBe("application/json");
    } else {
      expect(post?.body).toBeUndefined();
      expect(post?.headers.get("content-type")).toBeNull();
    }
  });

  it("returns a 400 error result for an unknown intent and sends nothing", async () => {
    const result = await adminAccountAction(
      actionArgs({ intent: "delete-everyone", userId: "u-1", phone: "+91" }),
    );
    expect(result).toEqual({ error: { status: 400 } });
    expect(sentRequests()).toHaveLength(0);
  });

  it("returns the backend refusal code and status for an ApiError instead of redirecting", async () => {
    setRespond((url) =>
      url.includes("/platform-admin")
        ? jsonResponse({ error_code: "PLATFORM_ADMIN_SELF", message: "no" }, 409)
        : respondDefault(url),
    );
    const result = await adminAccountAction(
      actionArgs({ intent: "demote", userId: "u-self", phone: "+919876543210" }),
    );
    expect(result).toEqual({ error: { status: 409, errorCode: "PLATFORM_ADMIN_SELF" } });
    expect(sentRequests().some((r) => r.method === "POST")).toBe(true);
  });
});
