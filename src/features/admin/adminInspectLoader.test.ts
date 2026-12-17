import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminInspectLoader } from "./adminInspectLoader";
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

// The staff Inspect loader contract: staff only, exact-phone lookup with
// 404/400 notices, 401 sign-out, the picked company resolved from the dossier
// and the India fallback when the public dial-code list cannot serve.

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

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse(
      role === "staff"
        ? { id: "u-staff", role: null, name: "Ravi", platformAdmin: true }
        : { id: "u-owner", role: "company_admin", name: "Beta", platformAdmin: false },
    );
  }
  if (url.includes("/country-codes")) {
    return jsonResponse([{ dialCode: "+91", countryName: "India", iso2: "IN" }]);
  }
  if (url.includes("/admin/users/lookup")) {
    if (lookupStatus !== 200)
      return jsonResponse({ error_code: "RESOURCE_NOT_FOUND" }, lookupStatus);
    return jsonResponse({
      user: { id: "u-1" },
      counts: {},
      memberships: [{ companyId: "9be0c7d0-1a2b-4c3d-8e4f-5a6b7c8d9e0f", company: "Acme" }],
    });
  }
  return jsonResponse({});
}

type LoaderArgs = Parameters<typeof adminInspectLoader>[0];

function loaderArgs(path: string): LoaderArgs {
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

describe("adminInspectLoader", () => {
  it("is idle with the country list when no number was searched", async () => {
    const data = await adminInspectLoader(loaderArgs("/admin/inspect"));
    expect(data.state).toBe("idle");
    expect(data.state === "idle" && data.countries[0]?.dialCode).toBe("+91");
    expect(sentRequests().some((r) => r.url.includes("/admin/users/lookup"))).toBe(false);
  });

  it("resolves the lookup and the picked company from the URL", async () => {
    const data = await adminInspectLoader(
      loaderArgs(
        "/admin/inspect?number=98765%2043210&company=9be0c7d0-1a2b-4c3d-8e4f-5a6b7c8d9e0f",
      ),
    );
    expect(data.state).toBe("found");
    if (data.state === "found") {
      expect(data.phone).toBe("+919876543210");
      expect(data.companyId).toBe("9be0c7d0-1a2b-4c3d-8e4f-5a6b7c8d9e0f");
    }
    const call = sentRequests().find((r) => r.url.includes("/admin/users/lookup"));
    expect(call?.url).toContain(`phone=${encodeURIComponent("+919876543210")}`);
    expect(call?.headers.get("authorization")).toBe("Bearer tok-staff");
  });

  it("joins a custom dial code with the cleaned number", async () => {
    const data = await adminInspectLoader(
      loaderArgs("/admin/inspect?dialCode=%2B44&number=7700%20123-456"),
    );
    expect(data.state).toBe("found");
    if (data.state === "found") expect(data.phone).toBe("+447700123456");
    const call = sentRequests().find((r) => r.url.includes("/admin/users/lookup"));
    expect(call?.url).toContain(`phone=${encodeURIComponent("+447700123456")}`);
  });

  it("returns not-found on 404 and invalid on 400", async () => {
    lookupStatus = 404;
    const missing = await adminInspectLoader(loaderArgs("/admin/inspect?number=9876543210"));
    expect(missing.state).toBe("not-found");
    if (missing.state === "not-found") expect(missing.phone).toBe("+919876543210");

    lookupStatus = 400;
    const invalid = await adminInspectLoader(loaderArgs("/admin/inspect?number=12"));
    expect(invalid.state).toBe("invalid");
  });

  it("falls back to India dial codes when the public list is empty or fails", async () => {
    setRespond((url) => {
      if (url.includes("/country-codes")) return jsonResponse([]);
      return respondDefault(url);
    });
    let data = await adminInspectLoader(loaderArgs("/admin/inspect"));
    expect(data.state === "idle" && data.countries.length).toBeGreaterThan(0);

    setRespond((url) => {
      if (url.includes("/country-codes")) throw new TypeError("offline");
      return respondDefault(url);
    });
    data = await adminInspectLoader(loaderArgs("/admin/inspect"));
    expect(data.state === "idle" && data.countries.length).toBeGreaterThan(0);
  });

  it("returns the error state with fallback countries when the lookup is a 500", async () => {
    lookupStatus = 500;
    const data = await adminInspectLoader(loaderArgs("/admin/inspect?number=9876543210"));
    expect(data.state).toBe("error");
    expect(data.countries.length).toBeGreaterThan(0);
  });

  it("clears the session on 401 and refuses an owner with /admin", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    let error = await thrown(adminInspectLoader(loaderArgs("/admin/inspect")));
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();

    writeSession({ token: "tok-staff", name: "Ravi" });
    setRespond(respondDefault);
    role = "owner";
    error = await thrown(adminInspectLoader(loaderArgs("/admin/inspect?number=9876543210")));
    expect((error as Response).headers.get("Location")).toBe("/admin?denied=%2Fadmin%2Finspect");
  });

  it("rethrows an aborted lookup instead of returning an error state", async () => {
    const controller = new AbortController();
    controller.abort();
    const error = await thrown(
      adminInspectLoader({
        request: new Request("https://console.test/admin/inspect?number=9876543210", {
          signal: controller.signal,
        }),
        params: {},
      } as unknown as LoaderArgs),
    );
    expect(error).not.toBeInstanceOf(Response);
    expect(error).not.toBeNull();
  });
});
