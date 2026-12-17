import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { AdminLayout } from "./AdminPage";
import { writeSession } from "../services/session";
import { resetLeaveSummaryCacheForTests } from "../features/admin/leaveSummaryCache";
import { resetIdentityCacheForTests } from "../features/admin/identityCache";
import { breakStorage, restoreStorage } from "../testing/brokenStorage";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// Console shell identity surfaces: the company brand/logo fallback, the user
// avatar fallback, storage refusal on the sidebar rail, and the blocked-plan
// "Check now" revalidation dropping the identity cache first.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let me: Record<string, unknown>;
let meCalls: number;

beforeEach(() => {
  meCalls = 0;
  me = {
    id: "u-owner",
    role: "company_admin",
    name: "Ravi Kumar",
    platformAdmin: false,
    email: null,
    countryCode: "+91",
    phoneNumber: "9000000000",
    employeeCode: null,
    status: "active",
    isOwner: true,
    subscription: { validUntil: "2999-01-01T00:00:00Z", access: "active" },
  };
  installFetchMock();
  resetIdentityCacheForTests();
  resetLeaveSummaryCacheForTests();
  window.localStorage.removeItem("fenzit.console.sidebar");
  setRespond((url) => {
    if (url.endsWith("/users/me")) {
      meCalls += 1;
      return jsonResponse(me);
    }
    if (url.endsWith("/attendance/leave/summary")) {
      return jsonResponse({ activeEmployees: 1, counts: { pending: 0 } });
    }
    return jsonResponse({}, 500);
  });
});

afterEach(() => {
  restoreStorage();
  restoreFetchMock();
  resetIdentityCacheForTests();
  resetLeaveSummaryCacheForTests();
  window.localStorage.clear();
  cleanup();
});

function renderAdmin(entry = "/admin/help"): void {
  writeSession({ token: "tok-1", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
}

describe("Console: the company brand row", () => {
  it("shows the company logo and falls back to its last two initials when the image fails", async () => {
    me = {
      ...me,
      tenant: { companyName: "Acme Services", logoUrl: "https://files.test/logo.png" },
    };
    renderAdmin();
    const aside = await screen.findByRole("complementary", { name: "Console sidebar" });
    const brand = within(aside).getByTitle("Acme Services");
    expect(brand.textContent).toContain("Acme Services");
    const image = brand.querySelector("img") as HTMLImageElement;
    expect(image.getAttribute("src")).toBe("https://files.test/logo.png");
    expect(image.getAttribute("alt")).toBe("");

    fireEvent.error(image);
    expect(brand.querySelector("img")).toBeNull();
    expect(brand.textContent).toContain("AS");
  });

  it("uses a single-word company's first initial when no logo is configured", async () => {
    me = { ...me, tenant: { companyName: "Acme", logoUrl: null } };
    renderAdmin();
    const aside = await screen.findByRole("complementary", { name: "Console sidebar" });
    const brand = within(aside).getByTitle("Acme");
    expect(brand.querySelector("img")).toBeNull();
    expect(brand.textContent).toContain("A");
  });
});

describe("Console: the user avatar", () => {
  it("shows the avatar image and falls back to initials when it fails", async () => {
    me = { ...me, name: "Ravi Kumar", avatarUrl: "https://files.test/avatar.png" };
    renderAdmin();
    const aside = await screen.findByRole("complementary", { name: "Console sidebar" });
    const chip = within(aside).getByTitle("Ravi Kumar (Company Owner)");
    const image = chip.querySelector("img") as HTMLImageElement;
    expect(image.getAttribute("src")).toBe("https://files.test/avatar.png");
    fireEvent.error(image);
    expect(chip.querySelector("img")).toBeNull();
    expect(chip.textContent).toContain("RK");
  });

  it("shows initials without an image when no avatar link exists", async () => {
    me = { ...me, name: "Ravi Kumar", avatarUrl: null };
    renderAdmin();
    const aside = await screen.findByRole("complementary", { name: "Console sidebar" });
    const chip = within(aside).getByTitle("Ravi Kumar (Company Owner)");
    expect(chip.querySelector("img")).toBeNull();
    expect(chip.textContent).toContain("RK");
  });
});

describe("Console: storage refusal on the sidebar rail", () => {
  function layout(): Record<string, unknown> {
    return {
      status: "ok",
      name: "Ravi Kumar",
      role: "owner",
      userId: "u-owner",
      avatarUrl: null,
      companyName: null,
      companyLogoUrl: null,
      subscription: {
        validUntil: "2999-01-01T00:00:00Z",
        planName: "Enterprise",
        billingCycle: "Annual",
        autoRenews: true,
        access: "active",
        daysLeft: null,
        renewalDue: false,
        trial: null,
      },
      pendingLeaves: null,
      isOwner: true,
    };
  }

  function renderLayout(): void {
    const router = createMemoryRouter(
      [
        {
          path: "/admin",
          element: <AdminLayout />,
          loader: () => layout(),
          HydrateFallback: () => null,
          children: [{ index: true, element: <p>Child page</p> }],
        },
      ],
      { initialEntries: ["/admin"] },
    );
    render(<RouterProvider router={router} />);
  }

  it("opens expanded when reading the remembered state throws", async () => {
    breakStorage("getItem");
    renderLayout();
    expect(await screen.findByRole("button", { name: "Collapse sidebar" })).toBeInTheDocument();
    expect(screen.getByText("Child page")).toBeInTheDocument();
  });

  it("still toggles the rail when remembering the choice throws", async () => {
    renderLayout();
    const collapse = await screen.findByRole("button", { name: "Collapse sidebar" });
    breakStorage("setItem");
    fireEvent.click(collapse);
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
  });
});

describe("Console: blocked plan check now", () => {
  it("drops the cached identity and asks the server again before lifting the block", async () => {
    me = {
      ...me,
      subscription: { validUntil: "2020-01-01T00:00:00Z", access: "expired" },
    };
    renderAdmin("/admin");
    expect(
      await screen.findByRole("heading", { name: "Your plan has ended. Renew to continue." }),
    ).toBeInTheDocument();
    const before = meCalls;
    me = {
      ...me,
      subscription: { validUntil: "2999-01-01T00:00:00Z", access: "active" },
      tenant: { companyName: "Acme", logoUrl: null },
    };
    fireEvent.click(screen.getByRole("button", { name: "Already renewed? Check now" }));
    await waitFor(() => expect(meCalls).toBeGreaterThan(before));
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Your plan has ended. Renew to continue." }),
      ).toBeNull(),
    );
    expect(await screen.findByTitle("Acme")).toBeInTheDocument();
  });
});
