import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { ApiError } from "../../../services/api";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import {
  fetchBusinessTypes,
  removeCompanyLogo,
  saveMyProfile,
  updateCompanyDetails,
  uploadCompanyLogo,
  uploadMyAvatar,
  uploadToPresignedUrl,
} from "./profileApi";

/**
 * The Profile API's wire contracts: JSON patches, the catalog's degraded read,
 * and the two presigned-upload sequences (request link, PUT with no auth
 * header, confirm with the returned key). A failed step must stop the chain
 * so the backend never confirms an upload that did not land.
 */

const TICKET = {
  uploadUrl: "https://r2.test/upload/abc?signature=1",
  key: "uploads/co/logo.png",
  expiresAt: "2026-12-17T10:15:00Z",
  maxBytes: 2 * 1024 * 1024,
};

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("profile JSON saves", () => {
  it("PATCH /users/me carries the identity and work patch as JSON with the token", async () => {
    setRespond(() => jsonResponse({ id: "u-1" }));

    await saveMyProfile("tok-profile", {
      name: "Ravi Kumar",
      email: null,
      dateOfBirth: "1990-01-01",
      designation: "Supervisor",
    });

    expect(sentRequests()).toHaveLength(1);
    const [request] = sentRequests();
    expect(request.method).toBe("PATCH");
    expect(request.url).toBe("https://api.test.example/api/v1/users/me");
    expect(request.headers.get("Authorization")).toBe("Bearer tok-profile");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.body).toEqual({
      name: "Ravi Kumar",
      email: null,
      dateOfBirth: "1990-01-01",
      designation: "Supervisor",
    });
  });

  it("PATCH /company carries company details and business types", async () => {
    setRespond(() => jsonResponse({ id: "c-1" }));

    await updateCompanyDetails("tok-profile", {
      companyName: "Acme Services",
      address: null,
      gstin: "29abcde1234f1z5",
      businessTypeCodes: ["electrical", "hvac"],
    });

    const [request] = sentRequests();
    expect(request.method).toBe("PATCH");
    expect(request.url).toBe("https://api.test.example/api/v1/company");
    expect(request.headers.get("Authorization")).toBe("Bearer tok-profile");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(request.body).toEqual({
      companyName: "Acme Services",
      address: null,
      gstin: "29abcde1234f1z5",
      businessTypeCodes: ["electrical", "hvac"],
    });
  });

  it("DELETE /company/logo uses the DELETE method with the bearer token", async () => {
    setRespond(() => new Response(null, { status: 204 }));

    await removeCompanyLogo("tok-profile");

    const [request] = sentRequests();
    expect(request.method).toBe("DELETE");
    expect(request.url).toBe("https://api.test.example/api/v1/company/logo");
    expect(request.headers.get("Authorization")).toBe("Bearer tok-profile");
    expect(request.body).toBeUndefined();
  });
});

describe("fetchBusinessTypes", () => {
  it("reads the catalog list and degrades a missing or renamed field to empty", async () => {
    setRespond(() =>
      jsonResponse({
        businessTypes: [
          { code: "electrical", label: "Electrical" },
          { code: "hvac", label: "HVAC" },
        ],
      }),
    );
    expect(await fetchBusinessTypes("tok-profile")).toEqual([
      { code: "electrical", label: "Electrical" },
      { code: "hvac", label: "HVAC" },
    ]);
    expect(sentRequests()[0]?.headers.get("Authorization")).toBe("Bearer tok-profile");

    setRespond(() => jsonResponse({ items: [] }));
    expect(await fetchBusinessTypes("tok-profile")).toEqual([]);

    setRespond(() => jsonResponse({ businessTypes: "not-an-array" }));
    expect(await fetchBusinessTypes("tok-profile")).toEqual([]);
  });
});

describe("uploadToPresignedUrl", () => {
  it("PUTs the file with only the signed content type, never an auth header", async () => {
    setRespond(() => new Response(null, { status: 200 }));
    const file = new File([new Uint8Array([1, 2, 3])], "photo.png", { type: "image/png" });

    await uploadToPresignedUrl("https://r2.test/put/one", file);

    const [request] = sentRequests();
    expect(request.method).toBe("PUT");
    expect(request.url).toBe("https://r2.test/put/one");
    expect(request.headers.get("Content-Type")).toBe("image/png");
    expect(request.headers.get("Authorization")).toBeNull();
    expect(request.body).toBe(file);
  });

  it("turns any refused R2 response into the plain upload error", async () => {
    setRespond(() => new Response("<Error>SignatureDoesNotMatch</Error>", { status: 403 }));
    const file = new File([new Uint8Array([1])], "photo.png", { type: "image/png" });

    let caught: unknown = null;
    try {
      await uploadToPresignedUrl("https://r2.test/put/one", file);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(0);
    expect((caught as ApiError).message).toBe("The upload did not finish. Please try again.");
  });
});

describe("uploadMyAvatar", () => {
  const file = new File([new Uint8Array([1, 2, 3, 4])], "me.jpg", { type: "image/jpeg" });

  it("requests a ticket, PUTs the file directly, then confirms the key", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me/avatar/upload-url")) return jsonResponse(TICKET);
      if (url === TICKET.uploadUrl) return new Response(null, { status: 200 });
      return new Response(null, { status: 204 });
    });

    await uploadMyAvatar("tok-profile", file);

    const [ticket, put, confirm] = sentRequests();
    expect(ticket?.method).toBe("POST");
    expect(ticket?.url).toBe("https://api.test.example/api/v1/users/me/avatar/upload-url");
    expect(ticket?.headers.get("Authorization")).toBe("Bearer tok-profile");
    expect(ticket?.body).toEqual({ mimeType: "image/jpeg", sizeBytes: 4 });

    expect(put?.method).toBe("PUT");
    expect(put?.url).toBe(TICKET.uploadUrl);
    expect(put?.headers.get("Authorization")).toBeNull();
    expect(put?.headers.get("Content-Type")).toBe("image/jpeg");

    expect(confirm?.method).toBe("PUT");
    expect(confirm?.url).toBe("https://api.test.example/api/v1/users/me/avatar");
    expect(confirm?.headers.get("Authorization")).toBe("Bearer tok-profile");
    expect(confirm?.body).toEqual({ key: TICKET.key });
  });

  it("stops after a refused ticket without uploading or confirming", async () => {
    setRespond(() => jsonResponse({ error_code: "IMAGE_INVALID", message: "bad image" }, 400));

    let caught: unknown = null;
    try {
      await uploadMyAvatar("tok-profile", file);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).errorCode).toBe("IMAGE_INVALID");
    expect(sentRequests()).toHaveLength(1);
  });

  it("does not confirm the key when the direct upload fails", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me/avatar/upload-url")) return jsonResponse(TICKET);
      return new Response("nope", { status: 500 });
    });

    let caught: unknown = null;
    try {
      await uploadMyAvatar("tok-profile", file);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(sentRequests().map((req) => req.url)).toEqual([
      "https://api.test.example/api/v1/users/me/avatar/upload-url",
      TICKET.uploadUrl,
    ]);
  });
});

describe("uploadCompanyLogo", () => {
  const file = new File([new Uint8Array([9, 9])], "logo.png", { type: "image/png" });

  it("uses the company logo paths and confirms the returned key", async () => {
    setRespond((url) => {
      if (url.endsWith("/company/logo/upload-url")) return jsonResponse(TICKET);
      if (url === TICKET.uploadUrl) return new Response(null, { status: 200 });
      return new Response(null, { status: 204 });
    });

    await uploadCompanyLogo("tok-profile", file);

    const [ticket, put, confirm] = sentRequests();
    expect(ticket?.url).toBe("https://api.test.example/api/v1/company/logo/upload-url");
    expect(ticket?.body).toEqual({ mimeType: "image/png", sizeBytes: 2 });
    expect(put?.url).toBe(TICKET.uploadUrl);
    expect(put?.headers.get("Authorization")).toBeNull();
    expect(confirm?.url).toBe("https://api.test.example/api/v1/company/logo");
    expect(confirm?.body).toEqual({ key: TICKET.key });
  });

  it("does not confirm the logo when the direct upload fails", async () => {
    setRespond((url) => {
      if (url.endsWith("/company/logo/upload-url")) return jsonResponse(TICKET);
      return new Response("nope", { status: 500 });
    });

    let caught: unknown = null;
    try {
      await uploadCompanyLogo("tok-profile", file);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(sentRequests()).toHaveLength(2);
  });
});
