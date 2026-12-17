import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { clearSession, writeSession } from "../../../services/session";
import { resetIdentityCacheForTests } from "../identityCache";
import { profileSettingsAction } from "./profileAction";

/**
 * The Profile tab's action beyond the existing happy paths: the logo card
 * (upload and remove), the avatar upload chain, and validation boundaries.
 * Session loss and permission refusals live in profileAction.access.test.ts.
 */

const IMAGE_COPY = "Choose a PNG or JPG image up to 2 MB.";

const TICKET = {
  uploadUrl: "https://r2.test/upload/one",
  key: "uploads/k-1",
  expiresAt: "2026-12-17T10:15:00Z",
  maxBytes: 2 * 1024 * 1024,
};

function ownerResponse(): Response {
  return jsonResponse({
    id: "u-me",
    name: "Ravi K",
    role: "company_admin",
    platformAdmin: false,
    tenant: { id: "t-1", companyName: "Acme Services" },
  });
}

function actionPost(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

function postRequest(): Request {
  return new Request("http://localhost/admin/settings", { method: "POST" });
}

function formWithFile(intent: string, field: string, file: File | string | null): FormData {
  const form = new FormData();
  form.set("intent", intent);
  if (file !== null) form.set(field, file);
  return form;
}

function image(name: string, type: string, bytes: number): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

function defaultResponder(url: string): Response {
  if (url.endsWith("/users/me")) return ownerResponse();
  if (url.endsWith("/company/logo/upload-url")) return jsonResponse(TICKET);
  if (url.endsWith("/users/me/avatar/upload-url")) return jsonResponse(TICKET);
  if (url === TICKET.uploadUrl) return new Response(null, { status: 200 });
  return new Response(null, { status: 204 });
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  resetIdentityCacheForTests();
  writeSession({ token: "tok-profile", name: "Ravi" });
  setRespond(defaultResponder);
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("profileSettingsAction: details validation", () => {
  it("refuses an unknown intent and an invalid email before any request", async () => {
    const unknown = await profileSettingsAction(
      postRequest(),
      actionPost({ intent: "profile-something" }),
    );
    expect(unknown).toEqual({
      kind: "profile",
      state: "error",
      section: "details",
      message: "We could not understand this request. Please try again.",
    });

    const badEmail = await profileSettingsAction(
      postRequest(),
      actionPost({ intent: "profile-details", name: "Ravi", email: "not-an-email" }),
    );
    expect(badEmail).toEqual({
      kind: "profile",
      state: "error",
      section: "details",
      message: "Enter a valid email address.",
    });

    const noName = await profileSettingsAction(
      postRequest(),
      actionPost({ intent: "profile-details", name: "   ", email: "" }),
    );
    expect(noName).toMatchObject({
      kind: "profile",
      state: "error",
      section: "details",
      message: "Enter your name.",
    });
    expect(sentRequests()).toHaveLength(0);
  });
});

describe("profileSettingsAction: company validation", () => {
  it("requires a company name and at least one type when the chips were rendered", async () => {
    const unnamed = await profileSettingsAction(
      postRequest(),
      actionPost({ intent: "profile-company", companyName: "   ", businessTypesReady: "1" }),
    );
    expect(unnamed).toEqual({
      kind: "profile",
      state: "error",
      section: "company",
      message: "Enter your company name.",
    });

    const noTypes = await profileSettingsAction(
      postRequest(),
      actionPost({ intent: "profile-company", companyName: "Acme", businessTypesReady: "1" }),
    );
    expect(noTypes).toEqual({
      kind: "profile",
      state: "error",
      section: "company",
      message: "Pick at least one business type.",
    });
    expect(
      sentRequests().some((req) => req.method === "PATCH" && req.url.endsWith("/company")),
    ).toBe(false);
  });

  it("allows an empty type list when the catalog failed and no chips were on screen", async () => {
    const result = await profileSettingsAction(
      postRequest(),
      actionPost({ intent: "profile-company", companyName: " acme services ", gstin: "29abc" }),
    );

    expect(result).toEqual({ kind: "profile", state: "done", section: "company" });
    const patch = sentRequests().find((req) => req.url.endsWith("/company"));
    expect(patch?.body).toEqual({
      companyName: "acme services",
      address: null,
      upiVpa: null,
      gstin: "29ABC",
      businessTypeCodes: [],
    });
  });
});

describe("profileSettingsAction: avatar and logo uploads", () => {
  it("uploads a PNG avatar through request, direct PUT and confirm", async () => {
    const result = await profileSettingsAction(
      postRequest(),
      formWithFile("profile-avatar", "photo", image("me.png", "image/png", 3)),
    );

    expect(result).toEqual({ kind: "profile", state: "done", section: "avatar" });
    expect(sentRequests().map((req) => req.url)).toEqual([
      "https://api.test.example/api/v1/users/me",
      "https://api.test.example/api/v1/users/me/avatar/upload-url",
      TICKET.uploadUrl,
      "https://api.test.example/api/v1/users/me/avatar",
    ]);
    expect(sentRequests()[2]?.headers.get("Authorization")).toBeNull();
  });

  it("accepts a JPEG avatar at exactly the 2 MB limit", async () => {
    const atLimit = image("limit.jpg", "image/jpeg", 2 * 1024 * 1024);
    const result = await profileSettingsAction(
      postRequest(),
      formWithFile("profile-avatar", "photo", atLimit),
    );

    expect(result).toEqual({ kind: "profile", state: "done", section: "avatar" });
    const ticket = sentRequests().find((req) => req.url.endsWith("/users/me/avatar/upload-url"));
    expect(ticket?.body).toEqual({ mimeType: "image/jpeg", sizeBytes: 2 * 1024 * 1024 });
  });

  it("refuses missing, empty, wrong-type and over-2MB avatar files", async () => {
    const cases: Array<File | string | null> = [
      null,
      new File([], "empty.png", { type: "image/png" }),
      image("notes.pdf", "application/pdf", 3),
      image("huge.png", "image/png", 2 * 1024 * 1024 + 1),
    ];
    for (const file of cases) {
      const result = await profileSettingsAction(
        postRequest(),
        formWithFile("profile-avatar", "photo", file),
      );
      expect(result).toEqual({
        kind: "profile",
        state: "error",
        section: "avatar",
        message: IMAGE_COPY,
      });
    }
    expect(sentRequests()).toHaveLength(0);
  });

  it("uploads then removes the company logo through the logo section", async () => {
    const uploaded = await profileSettingsAction(
      postRequest(),
      formWithFile("profile-logo", "logo", image("logo.png", "image/png", 2)),
    );
    expect(uploaded).toEqual({ kind: "profile", state: "done", section: "logo" });
    expect(sentRequests().map((req) => req.url)).toEqual([
      "https://api.test.example/api/v1/users/me",
      "https://api.test.example/api/v1/company/logo/upload-url",
      TICKET.uploadUrl,
      "https://api.test.example/api/v1/company/logo",
    ]);

    restoreFetchMock();
    installFetchMock();
    setRespond(defaultResponder);
    resetIdentityCacheForTests();
    const removed = await profileSettingsAction(
      postRequest(),
      actionPost({ intent: "profile-logo-remove" }),
    );
    expect(removed).toEqual({ kind: "profile", state: "done", section: "logo" });
    const deleteRequest = sentRequests().find((req) => req.method === "DELETE");
    expect(deleteRequest?.url).toBe("https://api.test.example/api/v1/company/logo");
  });

  it("refuses an invalid logo file on the logo section and never starts an upload", async () => {
    const tooBig = image("huge.jpg", "image/jpeg", 2 * 1024 * 1024 + 1);
    const result = await profileSettingsAction(
      postRequest(),
      formWithFile("profile-logo", "logo", tooBig),
    );

    expect(result).toEqual({
      kind: "profile",
      state: "error",
      section: "logo",
      message: IMAGE_COPY,
    });
    expect(sentRequests().some((req) => req.url.includes("logo/upload-url"))).toBe(false);
    expect(sentRequests().some((req) => req.method === "DELETE")).toBe(false);
  });
});

describe("profileSettingsAction: identity cache invalidation", () => {
  it("refetches /users/me after each successful save with the same token", async () => {
    const save = () =>
      profileSettingsAction(
        postRequest(),
        actionPost({ intent: "profile-details", name: "Ravi K", email: "ravi@example.com" }),
      );

    expect(await save()).toEqual({ kind: "profile", state: "done", section: "details" });
    expect(await save()).toEqual({ kind: "profile", state: "done", section: "details" });

    const meGets = sentRequests().filter(
      (req) => req.method === "GET" && req.url.endsWith("/users/me"),
    );
    const mePatches = sentRequests().filter(
      (req) => req.method === "PATCH" && req.url.endsWith("/users/me"),
    );
    expect(meGets).toHaveLength(2);
    expect(mePatches).toHaveLength(2);
  });
});
