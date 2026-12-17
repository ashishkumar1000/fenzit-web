import { describe, expect, it } from "bun:test";
import { useState } from "react";
import { act } from "@testing-library/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";
import type { CustomersFilters, JobsFilters } from "../adminBrowseLoaders";
import type { CustomerRow } from "../companyApi";
import { SearchBox } from "./CustomersFilterBar";
import { Pager } from "./CustomersPager";
import { CustomersTable } from "./CustomersTable";
import { ClearAllButton } from "./JobsFilterBar";
import { ManagerPicker } from "./ManagerPicker";
import { ConsoleFilterDropdown } from "./ConsoleFilterDropdown";

// Admin list controls' remaining navigation and empty-state contracts:
// the search box resyncs with the URL and submits a trimmed query, the pager
// reports an invalid page or navigates to a valid one, the customer table
// reports its active sort direction, the jobs clear-all resets every filter,
// the manager picker blocks Enter and explains an empty list, and the filter
// dropdown renders chips and its no-match line.

const CUSTOMERS: CustomersFilters = {
  q: "",
  bucket: "all",
  sort: "created_new",
  page: 1,
  pageSize: 10,
};

function customer(overrides: Partial<CustomerRow> = {}): CustomerRow {
  return {
    id: "c-1",
    customerCode: "C-001",
    name: "Asha V",
    countryCode: "+91",
    phoneNumber: "9800000000",
    address: "MG Road",
    city: null,
    jobCount: 2,
    lastJobDate: null,
    ...overrides,
  };
}

describe("Customers search and pager", () => {
  it("resyncs the search box when the URL changes and navigates on submit", () => {
    let setTerm!: (q: string) => void;
    function Harness() {
      const [filters, setFilters] = useState<CustomersFilters>(CUSTOMERS);
      setTerm = (q: string) => setFilters({ ...CUSTOMERS, q });
      return <SearchBox filters={filters} />;
    }
    const router = createMemoryRouter([{ path: "*", element: <Harness /> }], {
      initialEntries: ["/admin/company/customers"],
    });
    render(<RouterProvider router={router} />);
    const input = screen.getByLabelText("Search customers") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "  Asha  " } });
    fireEvent.submit(input.closest("form")!);
    expect(router.state.location.search).toBe("?q=Asha");

    act(() => setTerm("reset-term"));
    expect((screen.getByLabelText("Search customers") as HTMLInputElement).value).toBe(
      "reset-term",
    );
  });

  it("rejects a bad go-to page and navigates for a valid page", () => {
    const router = createMemoryRouter(
      [
        {
          path: "*",
          element: <Pager filters={CUSTOMERS} page={1} pages={5} />,
        },
      ],
      { initialEntries: ["/admin/company/customers"] },
    );
    render(<RouterProvider router={router} />);
    const input = screen.getByLabelText("Go to Page");
    fireEvent.change(input, { target: { value: "9" } });
    fireEvent.submit(input.closest("form")!);
    expect(screen.getByRole("alert").textContent).toBe(
      "Please enter a page number between 1 and 5.",
    );
    expect(router.state.location.search).toBe("");

    fireEvent.change(input, { target: { value: "3" } });
    fireEvent.submit(input.closest("form")!);
    expect(router.state.location.search).toBe("?page=3");
  });
});

describe("CustomersTable sort directions", () => {
  it("marks the name descending and recent-activity columns as descending", () => {
    const { rerender } = render(
      <MemoryRouter>
        <CustomersTable
          rows={[customer()]}
          sort="name_za"
          filters={{ ...CUSTOMERS, sort: "name_za" }}
        />
      </MemoryRouter>,
    );
    const headers = screen.getAllByRole("columnheader");
    expect(headers[0]?.getAttribute("aria-sort")).toBe("descending");
    expect(headers[4]?.getAttribute("aria-sort")).toBe("none");

    rerender(
      <MemoryRouter>
        <CustomersTable
          rows={[customer()]}
          sort="recent_activity"
          filters={{ ...CUSTOMERS, sort: "recent_activity" }}
        />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole("columnheader")[4]?.getAttribute("aria-sort")).toBe("descending");
  });
});

describe("Jobs clear-all", () => {
  it("clears every filter and returns to page one", () => {
    const dirty: JobsFilters = {
      q: "leak",
      status: "completed",
      skill: "s-1",
      priority: "urgent",
      sort: "soonest",
      page: 3,
      pageSize: 25,
    };
    const router = createMemoryRouter(
      [{ path: "*", element: <ClearAllButton filters={dirty} /> }],
      { initialEntries: ["/admin/company/jobs?q=leak&page=3"] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole("button", { name: "Clear All Filters" }));

    expect(router.state.location.pathname).toBe("/admin/company/jobs");
    expect(router.state.location.search).toBe("?pageSize=25");
  });
});

describe("ManagerPicker empty state and Enter guard", () => {
  it("explains an empty roster and a search miss without submitting Enter", () => {
    render(
      <ManagerPicker
        members={[]}
        memberId={null}
        selectedId={null}
        managerName={null}
        onSelect={() => {}}
        rosterFailed={false}
        onRetry={() => {}}
      />,
    );
    expect(screen.getByText("No one can be picked right now.")).toBeTruthy();

    const search = screen.getByLabelText("Search your team");
    const enter = new KeyboardEvent("keydown", { key: "Enter", cancelable: true, bubbles: true });
    fireEvent(search, enter);
    expect(enter.defaultPrevented).toBe(true);

    fireEvent.change(search, { target: { value: "zzz" } });
    expect(screen.getByText("No one matches that search.")).toBeTruthy();
  });
});

describe("ConsoleFilterDropdown chips and no-match line", () => {
  it("renders an option chip and says when nothing matches the search", () => {
    render(
      <ConsoleFilterDropdown
        label="Priority"
        valueLabel="All"
        value=""
        defaultValue=""
        searchPlaceholder="Search priorities…"
        options={[
          {
            value: "urgent",
            chip: { label: "Urgent", tone: "violet" },
            text: "Only urgent jobs",
          },
        ]}
        apply={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Priority/ }));
    expect(screen.getByText("Urgent")).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText("Search priorities…"), {
      target: { value: "zzz" },
    });
    expect(screen.getByText("No options match.")).toBeTruthy();
  });
});
