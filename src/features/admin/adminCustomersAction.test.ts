import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminCustomersAction } from "./adminBrowseLoaders";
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

// The Customers page's create action: only the owner, the phone form is
// trimmed and validated before any request, the duplicate-phone 409 gets a
// phone-specific sentence, and the create posts exactly the filled fields.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  setRespond(respondDefault);
  writeSession({ token: "tok-owner", name: "Ravi" });
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function respondDefault(url: string): Response {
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
  if (url.endsWith("/api/v1/customers")) {
    return jsonResponse({ id: "c-1", name: "Asha Rao", customerCode: "CST-001" });
  }
  return jsonResponse({});
}

type ActionArgs = Parameters<typeof adminCustomersAction>[0];

function post(fields: Record<string, string>): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return {
    request: new Request("https://console.test/admin/company/customers", {
      method: "POST",
      body: form,
    }),
    params: {},
  } as unknown as ActionArgs;
}

const valid = {
  intent: "create",
  name: "  Asha Rao  ",
  countryCode: "+91",
  phoneNumber: "98765 43210",
};

describe("adminCustomersAction", () => {
  it("refuses an unknown or missing intent without sending a request", async () => {
    const cases: Record<string, string>[] = [
      { intent: "delete", name: "Asha Rao", countryCode: "+91", phoneNumber: "9876543210" },
      { name: "Asha Rao", countryCode: "+91", phoneNumber: "9876543210" },
    ];
    for (const fields of cases) {
      const result = await adminCustomersAction(post(fields));
      expect(result).toEqual({
        kind: "create",
        state: "error",
        message: "We could not save the customer. Please try again.",
      });
    }
    expect(sentRequests()).toHaveLength(0);
  });

  it.each([
    ["a blank name", { ...valid, name: "   " }],
    ["a country code without plus", { ...valid, countryCode: "91" }],
    ["a country code with letters", { ...valid, countryCode: "+9a" }],
    ["a phone shorter than 6 digits", { ...valid, phoneNumber: "12345" }],
    ["a phone longer than 15 digits", { ...valid, phoneNumber: "1234567890123456" }],
  ])("refuses %s visibly without a request", async (_label, fields) => {
    const result = await adminCustomersAction(post(fields));
    expect(result).toEqual({
      kind: "create",
      state: "error",
      message: "Please enter the customer's name and a valid phone number (6 to 15 digits).",
    });
    expect(sentRequests()).toHaveLength(0);
  });

  it("creates the customer with trimmed fields, cleaned phone and optional address/city", async () => {
    const result = await adminCustomersAction(
      post({
        ...valid,
        address: "  12 Nehru Road ",
        city: "  Pune ",
      }),
    );
    expect(result).toEqual({ kind: "create", state: "done", customerCode: "CST-001" });
    const call = sentRequests().find((r) => r.method === "POST");
    expect(call?.url).toEndWith("/api/v1/customers");
    expect(call?.headers.get("authorization")).toBe("Bearer tok-owner");
    expect(call?.headers.get("content-type")).toBe("application/json");
    expect(call?.body).toEqual({
      name: "Asha Rao",
      countryCode: "+91",
      phoneNumber: "9876543210",
      address: "12 Nehru Road",
      city: "Pune",
    });
  });

  it("omits empty optional address and city from the create body", async () => {
    await adminCustomersAction(post({ ...valid, address: " ", city: "" }));
    const call = sentRequests().find((r) => r.method === "POST");
    expect(call?.body).toEqual({
      name: "Asha Rao",
      countryCode: "+91",
      phoneNumber: "9876543210",
    });
  });

  it("names the duplicate phone specifically on a DUPLICATE_RESOURCE 409", async () => {
    setRespond((url) =>
      url.endsWith("/api/v1/customers")
        ? jsonResponse({ error_code: "DUPLICATE_RESOURCE", message: "exists" }, 409)
        : respondDefault(url),
    );
    const result = await adminCustomersAction(post(valid));
    expect(result).toEqual({
      kind: "create",
      state: "error",
      message: "This phone number is already added as a customer in your company.",
    });
  });

  it("maps another validation failure through the shared error copy", async () => {
    setRespond((url) =>
      url.endsWith("/api/v1/customers")
        ? jsonResponse({ error_code: "VALIDATION_ERROR", message: "bad" }, 422)
        : respondDefault(url),
    );
    const result = await adminCustomersAction(post(valid));
    expect(result).toEqual({
      kind: "create",
      state: "error",
      message: "Please correct the highlighted details and try again.",
    });
  });

  it("keeps a 403 authority refusal as an error and keeps the session", async () => {
    setRespond((url) =>
      url.endsWith("/api/v1/customers")
        ? jsonResponse(
            { error_code: "FORBIDDEN", message: "Only the owner can add customers." },
            403,
          )
        : respondDefault(url),
    );
    const result = await adminCustomersAction(post(valid));
    expect(result).toEqual({
      kind: "create",
      state: "error",
      message: "Only the owner can add customers.",
    });
    expect(window.localStorage.getItem(SESSION_KEY)).not.toBeNull();
  });

  it("clears the session and redirects on 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    const error = await adminCustomersAction(post(valid)).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("refuses a non-owner POST with the refused address and no write", async () => {
    setRespond((url) =>
      url.endsWith("/users/me")
        ? jsonResponse({
            id: "u-emp",
            role: "employee",
            name: "Priya",
            platformAdmin: false,
          })
        : respondDefault(url),
    );
    const error = await adminCustomersAction(post(valid)).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe(
      "/admin?denied=%2Fadmin%2Fcompany%2Fcustomers",
    );
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });
});
