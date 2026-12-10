import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { SESSION_KEY, writeSession } from "../services/session";
import { resetIdentityCacheForTests } from "../features/admin/identityCache";
import { resetLeaveSummaryCacheForTests } from "../features/admin/leaveSummaryCache";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// Coming back to the browser tab must not re-run every loader. It does so only
// on the blocked screen, or for an owner whose plan end time has passed.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let meCalls = 0;

beforeEach(() => {
  installFetchMock();
  resetLeaveSummaryCacheForTests();
  writeSession({ token: "t-return", name: "Ravi Kumar" });
  meCalls = 0;
});

afterEach(() => {
  cleanup();
  restoreFetchMock();
  window.localStorage.removeItem(SESSION_KEY);
});

function serve(role: string, subscription: Record<string, unknown>): void {
  setRespond((url) => {
    if (url.endsWith("/users/me")) {
      meCalls += 1;
      return jsonResponse({
        id: "u-1",
        name: "Ravi Kumar",
        role,
        isOwner: role === "company_admin",
        platformAdmin: false,
        email: null,
        countryCode: "+91",
        phoneNumber: "9000000000",
        employeeCode: null,
        status: "active",
        subscription,
      });
    }
    if (url.endsWith("/attendance/leave/summary")) {
      return jsonResponse({
        activeEmployees: 1,
        counts: { pending: 0, approved: 0, revoked: 0, cancelled: 0, rejected: 0 },
      });
    }
    throw new TypeError(`offline in tests: ${url}`);
  });
}

async function openAndReturn(returns = 1): Promise<number> {
  const router = createMemoryRouter(routes, { initialEntries: ["/admin"] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("navigation", {}, { timeout: 3000 }).catch(() => undefined);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  const before = meCalls;
  let afterFirst = before;
  for (let i = 0; i < returns; i += 1) {
    // The 30s identity cache is skipped, so a revalidation really asks again.
    resetIdentityCacheForTests();
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    if (i === 0) afterFirst = meCalls;
  }
  // With several returns, report only what the later ones added.
  return returns > 1 ? meCalls - afterFirst : meCalls - before;
}

describe("Console: browser tab return", () => {
  it("fires no request for an owner whose plan is still running", async () => {
    serve("company_admin", { validUntil: "2999-01-01T00:00:00.000Z", access: "active" });
    expect(await openAndReturn()).toBe(0);
  });

  it("fires no request for an owner with no end date", async () => {
    serve("company_admin", { validUntil: null, access: "active" });
    expect(await openAndReturn()).toBe(0);
  });

  it("fires no request for a non-owner", async () => {
    serve("technician", { validUntil: "2020-01-01T00:00:00.000Z", access: "active" });
    expect(await openAndReturn()).toBe(0);
  });

  it("revalidates once for an owner whose plan end time has passed", async () => {
    serve("company_admin", { validUntil: "2020-01-01T00:00:00.000Z", access: "active" });
    expect(await openAndReturn()).toBeGreaterThan(0);
  });

  it("refreshes only once when the server still says active after the end date", async () => {
    serve("company_admin", { validUntil: "2020-01-01T00:00:00.000Z", access: "active" });
    // The first return refreshes; a second return adds nothing.
    expect(await openAndReturn(2)).toBe(0);
  });

  it("revalidates on the blocked screen, so a renewal can lift it", async () => {
    serve("company_admin", { validUntil: "2020-01-01T00:00:00.000Z", access: "expired" });
    expect(await openAndReturn()).toBeGreaterThan(0);
  });
});
