import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import { resetToastsForTests } from "../components/ui/toastStore";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The customers page for the owner (route company/customers): the four
// whole-company tiles, the bucket chips, the sort dropdown and the two empty
// states — a tenant with no customers at all says add the first one, while a
// page past the last one says the filters kept nothing and keeps the pager.
// Every endpoint answers by URL, statelessly — the page reloads them
// wholesale on each navigation.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

let customersAnswer: () => Response;
/** The company `/users/me` reports. Tests that need a company-less profile set it to null. */
let meTenant: { id: string } | null = { id: "tenant-1" };

// Initial waits cover the admin access check and the customers loader, and a
// parse/validate can be genuinely slow; under a loaded host the 1s Testing
// Library default flakes. Explicit async waits keep failures visible.
const ASYNC_WAIT = { timeout: 5000 } as const;

function findText(
  matcher: Parameters<typeof screen.findByText>[0],
  options?: Parameters<typeof screen.findByText>[1],
  waitOptions?: Parameters<typeof screen.findByText>[2],
): ReturnType<typeof screen.findByText> {
  return screen.findByText(matcher, options, { ...ASYNC_WAIT, ...waitOptions });
}

function findRole(
  role: Parameters<typeof screen.findByRole>[0],
  options?: Parameters<typeof screen.findByRole>[1],
  waitOptions?: Parameters<typeof screen.findByRole>[2],
): ReturnType<typeof screen.findByRole> {
  return screen.findByRole(role, options, { ...ASYNC_WAIT, ...waitOptions });
}

function findLabelText(
  matcher: Parameters<typeof screen.findByLabelText>[0],
  options?: Parameters<typeof screen.findByLabelText>[1],
  waitOptions?: Parameters<typeof screen.findByLabelText>[2],
): ReturnType<typeof screen.findByLabelText> {
  return screen.findByLabelText(matcher, options, { ...ASYNC_WAIT, ...waitOptions });
}

beforeEach(() => {
  customersAnswer = () =>
    customersEnvelope(seededRows(), 12, { total: 12, new: 5, single: 3, repeat: 4 });
  meTenant = { id: "tenant-1" };
  // Toast state is module-level and shared across files in one Bun test
  // process; clear anything an earlier file left mounted.
  resetToastsForTests();
  installFetchMock();
  setRespond(respondDefault);
});

function customerRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "c-1",
    name: "Sharma General Store",
    customerCode: "CST-001",
    countryCode: "+91",
    phoneNumber: "9900000001",
    address: "12 Nehru Road",
    city: "Delhi",
    jobCount: 7,
    lastJobDate: "2026-11-15T09:30:00Z",
    ...overrides,
  };
}

function seededRows(): Record<string, unknown>[] {
  return [
    customerRow(),
    customerRow({
      id: "c-2",
      name: "Meera Khanna",
      customerCode: "CST-002",
      phoneNumber: "9811100011",
      address: null,
      city: null,
      jobCount: 2,
      lastJobDate: null,
    }),
  ];
}

function customersEnvelope(
  rows: Record<string, unknown>[],
  total: number,
  stats: Record<string, number>,
): Response {
  return jsonResponse({
    data: rows,
    total,
    page: 1,
    pageSize: 10,
    pages: Math.max(1, Math.ceil(total / 10)),
    stats: { total: stats.total, new: stats.new, single: stats.single, repeat: stats.repeat },
  });
}

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-own",
      role: "company_admin",
      name: "Beta Yela",
      platformAdmin: false,
      email: "beta@example.com",
      countryCode: "+91",
      phoneNumber: "9900000001",
      employeeCode: null,
      status: "active",
      tenant: meTenant,
    });
  }
  if (url.includes("/customers/page")) return customersAnswer();
  if (url.includes("/customers/import/validate")) {
    // Two clean rows: the panel counts them and enables the import button.
    return jsonResponse({
      rows: [0, 1].map((rowIndex) => ({
        rowIndex,
        status: "valid",
        reasons: [],
        flags: [],
        existingCustomerId: null,
      })),
      summary: { total: 2, valid: 2, invalid: 0, willUpdateExisting: 0, noMapPin: 2 },
    });
  }
  if (url.includes("/places/geocode")) {
    return jsonResponse({
      formattedAddress: "1 Park St, Bengaluru 560001, India",
      latitude: 12.97,
      longitude: 77.59,
      approximate: false,
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560001",
    });
  }
  if (url.includes("/customers/import/commit")) {
    return jsonResponse({
      batchId: "b-1",
      rows: [0, 1].map((rowIndex) => ({
        rowIndex,
        status: "created",
        customerId: `c-new-${rowIndex}`,
        reasons: [],
      })),
      summary: { total: 2, created: 2, updated: 0, failed: 0 },
    });
  }
  // The add-customer dialog's dial codes, and the import tab's sheet-wide dial
  // code: two countries, so a test can prove the loader's list reaches the
  // panel and not just the built-in India fallback.
  if (url.includes("/country-codes")) {
    return jsonResponse([
      { dialCode: "+91", countryName: "India", iso2: "IN" },
      { dialCode: "+1", countryName: "United States", iso2: "US" },
    ]);
  }
  throw new TypeError(`offline in tests: ${url}`);
}

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  window.sessionStorage.clear();
  cleanup();
  resetToastsForTests();
});

function renderCustomers(entry = "/admin/company/customers"): void {
  const router = createMemoryRouter(routes, { initialEntries: [entry] });
  render(<RouterProvider router={router} />);
}

/** A second render in the same file must clean up first — the helper keeps
 *  the navigation entry honest for follow-up renders in one test. */
function renderCustomersAt2(path: string): void {
  cleanup();
  renderCustomers(path);
}

/** One console tile, found by its label; the value lives under the same
 *  tile's root. The label is the tile's <p> — the same words also name a
 *  bucket chip's link, so the paragraph is the tile's. */
function customerTile(label: string): HTMLElement {
  const labelP = screen.getAllByText(label).find((el) => el.tagName === "P");
  const head = labelP?.closest("div") ?? null;
  const root = head?.parentElement ?? null;
  if (labelP === undefined || head === null || root === null) {
    throw new Error(`no tile labelled ${label}`);
  }
  return root;
}

describe("AdminCustomersPage: the owner's customers page", () => {
  it("shows the four tiles with the whole-company counts from the seeded payload", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    renderCustomers();
    expect(await findText("Sharma General Store")).toBeTruthy();
    expect(screen.getByRole("table", { name: "Customers table" })).toBeInTheDocument();
    expect(screen.getByText("Meera Khanna")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Hello, Beta Yela" })).toBeInTheDocument();
    for (const [label, value] of [
      ["Total Customers", "12"],
      ["New Customers", "5"],
      ["One Job", "3"],
      ["Repeat Customers", "4"],
    ] as const) {
      expect(within(customerTile(label)).getByText(value)).toBeTruthy();
    }
    // The chips carry the same disjoint split as the tiles.
    const group = screen.getByRole("group", { name: "Filter customers by jobs" });
    expect(group.textContent).toContain("All12");
    expect(group.textContent).toContain("New5");
    expect(group.textContent).toContain("One Job3");
    expect(group.textContent).toContain("Repeat Customers4");
    // The two seeded rows read as their own counts, even on a 12-customer book.
    expect(screen.getByText("Showing 1 to 10 of 12 customers")).toBeTruthy();
  });

  it("the sort dropdown offers the five orders and applies one to the address", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    renderCustomers();
    await findText("Sharma General Store");
    fireEvent.click(screen.getByRole("button", { name: "Sort By: Newest Added" }));
    const panel = screen.getByRole("group", { name: "Sort By" });
    for (const word of [
      "Newest Added",
      "Oldest Added",
      "Name (A to Z)",
      "Name (Z to A)",
      "Recently Active",
    ]) {
      expect(within(panel).getByText(word)).toBeTruthy();
    }
    fireEvent.click(within(panel).getByText("Name (A to Z)"));
    fireEvent.click(within(panel).getByRole("button", { name: "Apply" }));
    await waitFor(() => {
      const paged = sentRequests().filter((r) => r.url.includes("/customers/page"));
      expect(paged.some((r) => new URL(r.url).searchParams.get("sort") === "name_az")).toBe(true);
    }, ASYNC_WAIT);
  });

  it("an empty tenant says add the first customer; a page past the last says change the filters", async () => {
    writeSession({ token: "tok-1", name: "Beta" });
    customersAnswer = () => customersEnvelope([], 0, { total: 0, new: 0, single: 0, repeat: 0 });
    renderCustomers();
    expect(
      await findText(
        "No customers added yet. Add your first customer, or create a job for someone. Their details will be saved automatically.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Your customer list starts here" })).toBeTruthy();
    // Nothing to page through when the book itself is empty.
    expect(screen.queryByLabelText("Pages")).toBeNull();

    // A page past the last one: the book has customers, this view has none.
    customersAnswer = () => customersEnvelope([], 8, { total: 8, new: 2, single: 2, repeat: 4 });
    renderCustomersAt2("/admin/company/customers?page=9");
    expect(await findText("No customers found. Try changing your search or filters.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Nothing matched" })).toBeTruthy();
    // The pager stays: the owner may want to go back to page 1.
    expect(screen.getByLabelText("Pages")).toBeTruthy();

    // A search that matches nothing in a company that HAS customers reads the
    // same way — never "add your first customer" to an owner who has eight.
    customersAnswer = () => customersEnvelope([], 0, { total: 8, new: 2, single: 2, repeat: 4 });
    renderCustomersAt2("/admin/company/customers?search=zzz");
    expect(await findText("No customers found. Try changing your search or filters.")).toBeTruthy();
  });
});

/** The panel's file picker, driven the way a browser does. */
function chooseImportFile(text: string): void {
  const input = screen.getByLabelText("Choose a .xlsx or .csv file") as HTMLInputElement;
  Object.defineProperty(input, "files", {
    value: [new File([text], "sheet.csv", { type: "text/csv" })],
    configurable: true,
  });
  fireEvent.change(input);
}

const TWO_IMPORT_ROWS = "name,address,phone\nAsha,1 Park St,9876543210\nRavi,2 Lake Rd,9123456780";

describe("AdminCustomersPage: the Bulk Import tab", () => {
  beforeEach(() => {
    writeSession({ token: "tok-1", name: "Beta" });
  });

  it("opens the shipped panel and never asks for the customer page", async () => {
    renderCustomers("/admin/company/customers?tab=import");
    expect(await findText("Import customers from a sheet")).toBeTruthy();
    expect(screen.getByLabelText("Choose a .xlsx or .csv file")).toBeTruthy();
    // The greeting stays; the list's own furniture does not.
    const heading = screen.getByRole("heading", { level: 1, name: "Hello, Beta Yela" });
    expect(heading.textContent).toBe("Hello, Beta Yela");
    expect(within(heading).queryByText("Admin")).toBeNull();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.queryByText("Total Customers")).toBeNull();
    expect(screen.queryByRole("button", { name: "Add Customer" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Download Customer List/ })).toBeNull();
    // One fetch per tab: the list's endpoint is not called on this one.
    expect(sentRequests().some((r) => r.url.includes("/customers/page"))).toBe(false);
  });

  it("the tab strip moves both ways, and the import tab never refetches the list", async () => {
    renderCustomers();
    expect(await findText("Sharma General Store")).toBeTruthy();
    const pageCalls = (): number =>
      sentRequests().filter((r) => r.url.includes("/customers/page")).length;
    const afterListVisit = pageCalls();
    expect(afterListVisit).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("link", { name: "Bulk Import" }));
    expect(await findText("Import customers from a sheet")).toBeTruthy();
    // The import tab is its own data: opening it asks for no customer page.
    expect(pageCalls()).toBe(afterListVisit);

    fireEvent.click(screen.getByRole("link", { name: "All Customers" }));
    expect(await findText("Sharma General Store")).toBeTruthy();
    // Coming back is exactly one fresh read of the list, not two.
    expect(pageCalls()).toBe(afterListVisit + 1);
  });

  it("carries the list's filters into the tab links and back again", async () => {
    renderCustomers("/admin/company/customers?q=sharma&bucket=repeat&sort=name_az");
    await findText("Sharma General Store");
    const importLink = screen.getByRole("link", { name: "Bulk Import" });
    expect(importLink.getAttribute("href")).toBe(
      "/admin/company/customers?q=sharma&bucket=repeat&sort=name_az&tab=import",
    );

    fireEvent.click(importLink);
    expect(await findText("Import customers from a sheet")).toBeTruthy();
    const back = screen.getByRole("link", { name: "All Customers" });
    // The list's view is remembered — and `tab` itself is not carried back.
    expect(back.getAttribute("href")).toBe(
      "/admin/company/customers?q=sharma&bucket=repeat&sort=name_az",
    );

    fireEvent.click(back);
    await findText("Sharma General Store");
    const pageCalls = sentRequests().filter((r) => r.url.includes("/customers/page"));
    const last = new URL(pageCalls.at(-1)?.url ?? "");
    expect(last.searchParams.get("search")).toBe("sharma");
    expect(last.searchParams.get("filter")).toBe("repeat");
    expect(last.searchParams.get("sort")).toBe("name_az");
  });

  it("keeps the heading outline descending (h1, h2, h3) for screen readers", async () => {
    renderCustomers("/admin/company/customers?tab=import");
    await findText("Import customers from a sheet");
    // The page is the h1, the import panel's card title is the h2, and its
    // empty state sits at h3 — the exact outline, not just "no big jumps".
    const headings = screen.getAllByRole("heading");
    expect(headings.map((h) => Number(h.tagName.slice(1)))).toEqual([1, 2, 3]);
    expect(headings.map((h) => h.textContent)).toEqual([
      "Hello, Beta Yela",
      "Import customers from a sheet",
      "No rows yet.",
    ]);
  });

  it("the dial-code select offers the loader's country list, not the built-in fallback", async () => {
    renderCustomers("/admin/company/customers?tab=import");
    const select = (await findLabelText("Country Code")) as HTMLSelectElement;
    // The fixture answers two countries; the India-only fallback offers one.
    expect(within(select).getByRole("option", { name: "United States (+1)" })).toBeTruthy();
    expect(select.options).toHaveLength(2);
  });

  it("falls back to the list tab for an unknown tab value", async () => {
    renderCustomers("/admin/company/customers?tab=jobs");
    expect(await findText("Sharma General Store")).toBeTruthy();
    expect(screen.getByRole("link", { name: "All Customers" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("refuses to import when the profile carries no company, instead of calling blind", async () => {
    meTenant = null;
    renderCustomers("/admin/company/customers?tab=import");
    expect(await findText("Select a company before importing its customers.")).toBeTruthy();
    expect(screen.queryByLabelText("Choose a .xlsx or .csv file")).toBeNull();
    expect(sentRequests().some((r) => r.url.includes("/customers/import"))).toBe(false);
  });

  it("asks before leaving a loaded sheet when the owner switches tab, and stays on request", async () => {
    renderCustomers("/admin/company/customers?tab=import");
    await findLabelText("Choose a .xlsx or .csv file");
    chooseImportFile(TWO_IMPORT_ROWS);
    // Parsing two rows and validating them is the slow path here; under a
    // loaded suite the default 1s finder has timed out.
    expect(await findText("2 ready, 0 need fixing.")).toBeTruthy();
    // The unsaved-changes blocker registers in an effect; flush it before
    // navigating, or a busy run lets the click through without asking.
    await act(async () => {});
    fireEvent.click(screen.getByRole("link", { name: "All Customers" }));
    expect(await findRole("alertdialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Stay on this page" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    // Still on the import tab, with the sheet intact.
    expect(screen.getByText("2 ready, 0 need fixing.")).toBeTruthy();
  });

  it("sends the owner's own company with every import call", async () => {
    renderCustomers("/admin/company/customers?tab=import");
    await findLabelText("Choose a .xlsx or .csv file");
    chooseImportFile(TWO_IMPORT_ROWS);
    await findText("2 ready, 0 need fixing.");
    const validate = sentRequests().find((r) => r.url.includes("/customers/import/validate"));
    expect(validate?.headers.get("x-company-id")).toBe("tenant-1");

    // A location lookup is the second call that must name the company.
    fireEvent.click(screen.getByRole("button", { name: "Fetch locations for 2 rows" }));
    await waitFor(
      () => {
        const geocodes = sentRequests().filter((r) => r.url.includes("/places/geocode"));
        expect(geocodes).toHaveLength(2);
      },
      { timeout: 5000 },
    );
    const geocodes = sentRequests().filter((r) => r.url.includes("/places/geocode"));
    expect(geocodes.every((r) => r.headers.get("x-company-id") === "tenant-1")).toBe(true);

    // ...and the commit is the third.
    fireEvent.click(await findRole("button", { name: "Import 2 customers" }));
    await waitFor(() => {
      const commit = sentRequests().find((r) => r.url.includes("/customers/import/commit"));
      expect(commit?.headers.get("x-company-id")).toBe("tenant-1");
    }, ASYNC_WAIT);
  });
});
