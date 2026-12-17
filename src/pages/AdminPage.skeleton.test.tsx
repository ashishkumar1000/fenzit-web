import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import { resetLeaveSummaryCacheForTests } from "../features/admin/leaveSummaryCache";
import { resetIdentityCacheForTests } from "../features/admin/identityCache";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The console shell's route-change skeleton (CAP-2): while a different
// console page's loader is still pending past the show delay, the old page is
// swapped for the target archetype's skeleton (dashboard, detail, calendar,
// table), then the new route resolves.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let role: "owner" | "staff" | "member" = "owner";
let pending: Array<(response: Response) => void> | null = null;

beforeEach(() => {
  role = "owner";
  pending = null;
  installFetchMock();
  resetIdentityCacheForTests();
  resetLeaveSummaryCacheForTests();
  window.localStorage.removeItem("fenzit.console.sidebar");
  setRespond((url) => {
    if (url.endsWith("/users/me")) return jsonResponse(meFor(role));
    if (url.endsWith("/attendance/leave/summary")) {
      return jsonResponse({ activeEmployees: 1, counts: { pending: 0 } });
    }
    if (pending !== null) {
      return new Promise<Response>((resolve) => {
        pending?.push(resolve);
      });
    }
    return jsonResponse({}, 500);
  });
});

afterEach(() => {
  restoreFetchMock();
  resetIdentityCacheForTests();
  resetLeaveSummaryCacheForTests();
  window.localStorage.clear();
  cleanup();
});

function meFor(who: "owner" | "staff" | "member"): Record<string, unknown> {
  if (who === "staff") {
    return { id: "u-staff", role: null, name: "Ravi Staff", platformAdmin: true };
  }
  if (who === "member") {
    return { id: "u-emp", role: "employee", name: "Priya", platformAdmin: false };
  }
  return {
    id: "u-owner",
    role: "company_admin",
    name: "Ravi Kumar",
    platformAdmin: false,
    isOwner: true,
    subscription: { validUntil: "2999-01-01T00:00:00Z", access: "active" },
  };
}

function releasePending(): void {
  const waiting = pending ?? [];
  pending = null;
  for (const resolve of waiting) resolve(jsonResponse({}, 500));
}

async function expectSkeletonThenResolve(
  path: string,
  who: "owner" | "staff" | "member" = "owner",
  expectedHiddenBlocks = 24,
): Promise<void> {
  cleanup();
  resetIdentityCacheForTests();
  resetLeaveSummaryCacheForTests();
  window.localStorage.removeItem("fenzit.console.sidebar");
  role = who;
  writeSession({ token: "tok-1", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: ["/admin/help"] });
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Help & Support" });

  pending = [];
  let navigation: Promise<void> = Promise.resolve();
  act(() => {
    navigation = router.navigate(path);
  });
  // Only after the 300ms delay does the skeleton replace the old page.
  await waitFor(
    () => expect(screen.queryByRole("heading", { level: 1, name: "Help & Support" })).toBeNull(),
    { timeout: 2500 },
  );
  // The target archetype's decorative skeleton blocks fill the content
  // region while the loader is pending (RegionSkeleton.test counts them the
  // same way: no class assertions, only aria-hidden leaves).
  await waitFor(() => {
    const main = screen.getByRole("main");
    expect(main.querySelectorAll("[aria-hidden='true']").length).toBe(expectedHiddenBlocks);
  });
  await waitFor(() => expect(pending?.length ?? 0).toBeGreaterThan(0));
  releasePending();
  await act(async () => {
    await navigation;
  });
  await waitFor(() => expect(router.state.location.pathname).toBe(path));
}

describe("Console: route-change target skeletons", () => {
  it("shows the dashboard skeleton for the company overview", async () => {
    // 1 heading block + 4 tiles × 3 lines + 3 rows × (row + 3 cells) + list.
    await expectSkeletonThenResolve("/admin/company", "owner", 1 + 12 + 13);
    expect(await screen.findByRole("heading", { level: 1 }, { timeout: 3000 })).toHaveTextContent(
      "Hello, Ravi Kumar",
    );
  });

  it("shows the detail skeleton for a job and an employee profile", async () => {
    // 2 heading lines + 1 panel title + 5 rows × (row + 3 cells) + list.
    await expectSkeletonThenResolve("/admin/company/jobs/j1", "owner", 2 + 1 + 1 + 5 + 15);
    await expectSkeletonThenResolve("/admin/company/employees/u-1", "owner", 2 + 1 + 1 + 5 + 15);
  });

  it("shows the detail skeleton for the holiday upload and staff config pages", async () => {
    await expectSkeletonThenResolve("/admin/company/holidays/upload", "owner", 2 + 1 + 1 + 5 + 15);
    await expectSkeletonThenResolve("/admin/config", "staff", 2 + 1 + 1 + 5 + 15);
  });

  it("shows the detail skeleton for the member Me page", async () => {
    await expectSkeletonThenResolve("/admin/me", "member", 2 + 1 + 1 + 5 + 15);
  });

  it("shows the calendar skeleton for holidays and the table skeleton otherwise", async () => {
    // 1 heading block + a 5-row list + a 4-row list, each row one cell.
    await expectSkeletonThenResolve("/admin/company/holidays", "owner", 1 + 11 + 9);
    // 1 heading block + 8 rows of 5 cells + list + row wrappers.
    await expectSkeletonThenResolve("/admin/company/customers", "owner", 1 + 1 + 8 + 8 * 5);
  });
});
