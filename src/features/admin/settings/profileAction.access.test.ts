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
import { clearSession, readSession, writeSession } from "../../../services/session";
import { resetIdentityCacheForTests } from "../identityCache";
import { profileSettingsAction, type ProfileActionResult } from "./profileAction";

/**
 * Profile action access boundaries: a 401 ends the session with a /login
 * redirect, a 403 is a permission answer shown on the card (session kept), a
 * member cannot touch the owner-only logo card, and an aborted navigation is
 * rethrown instead of shown as a failed save.
 */

function ownerResponse(): Response {
  return jsonResponse({
    id: "u-me",
    name: "Ravi K",
    role: "company_admin",
    platformAdmin: false,
  });
}

function actionPost(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

function postRequest(signal?: AbortSignal): Request {
  return new Request("http://localhost/admin/settings", { method: "POST", signal });
}

async function expectsRedirect(action: () => Promise<ProfileActionResult>): Promise<Response> {
  let thrown: unknown = null;
  try {
    await action();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(Response);
  return thrown as Response;
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  resetIdentityCacheForTests();
  writeSession({ token: "tok-profile", name: "Ravi" });
  setRespond((url) => (url.endsWith("/users/me") ? ownerResponse() : jsonResponse({})));
});
afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("profileSettingsAction: session loss and permission refusals", () => {
  it("clears the session and redirects to /login on a 401", async () => {
    setRespond(() => jsonResponse({ error_code: "UNAUTHORIZED", message: "gone" }, 401));

    const redirect = await expectsRedirect(() =>
      profileSettingsAction(
        postRequest(),
        actionPost({ intent: "profile-details", name: "Ravi", email: "" }),
      ),
    );

    expect(redirect.headers.get("Location")).toBe("/login");
    expect(readSession()).toBeNull();
  });

  it("shows a server 403 as a card error and keeps the person signed in", async () => {
    setRespond((url) => {
      if (url.endsWith("/users/me")) return ownerResponse();
      return jsonResponse({ error_code: "FORBIDDEN", message: "no" }, 403);
    });

    const result = await profileSettingsAction(
      postRequest(),
      actionPost({
        intent: "profile-company",
        companyName: "Acme",
        businessTypesReady: "1",
        businessTypeCodes: "electrical",
      }),
    );

    expect(result).toEqual({
      kind: "profile",
      state: "error",
      section: "company",
      message: "You are not allowed to do this.",
    });
    expect(readSession()?.token).toBe("tok-profile");
  });

  it("refuses the logo card for a member with a redirect, not a sign-out", async () => {
    setRespond((url) =>
      url.endsWith("/users/me")
        ? jsonResponse({
            id: "u-me",
            role: "employee",
            name: "Meera",
            platformAdmin: false,
          })
        : jsonResponse({}),
    );

    const redirect = await expectsRedirect(() =>
      profileSettingsAction(postRequest(), actionPost({ intent: "profile-logo-remove" })),
    );

    expect(redirect.headers.get("Location")).toContain("/admin?denied=");
    expect(readSession()?.token).toBe("tok-profile");
    expect(sentRequests().some((req) => req.method === "DELETE")).toBe(false);
  });

  it("passes a signed-out redirect through without turning it into a card error", async () => {
    clearSession();

    const redirect = await expectsRedirect(() =>
      profileSettingsAction(
        postRequest(),
        actionPost({ intent: "profile-details", name: "Ravi", email: "" }),
      ),
    );

    expect(redirect.headers.get("Location")).toBe("/login");
    expect(sentRequests()).toHaveLength(0);
  });

  it("rethrows an aborted navigation instead of returning a card error", async () => {
    const controller = new AbortController();
    controller.abort();

    let thrown: unknown = null;
    try {
      await profileSettingsAction(
        postRequest(controller.signal),
        actionPost({ intent: "profile-details", name: "Ravi", email: "" }),
      );
    } catch (error) {
      thrown = error;
    }

    expect((thrown as Error).name).toBe("AbortError");
    expect(sentRequests()).toHaveLength(0);
  });
});
