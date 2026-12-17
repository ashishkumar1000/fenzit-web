import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "bun:test";
import type { ReactElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { CustomersFilters, EmployeesFilters, JobsFilters } from "../adminBrowseLoaders";
import { SearchBox as CustomersSearchBox } from "./CustomersFilterBar";
import { SearchBox as EmployeesSearchBox } from "./EmployeesFilterBar";
import { SearchBox as JobsSearchBox } from "./JobsFilterBar";

const CUSTOMERS_FILTERS: CustomersFilters = {
  q: "",
  bucket: "all",
  sort: "created_new",
  page: 1,
  pageSize: 10,
};
const EMPLOYEES_FILTERS: EmployeesFilters = {
  q: "",
  status: "all",
  role: "all",
  jobSetting: "all",
  sort: "joined_new",
  page: 1,
  pageSize: 10,
};
const JOBS_FILTERS: JobsFilters = {
  q: "",
  status: "",
  skill: "",
  priority: "",
  sort: "latest",
  page: 1,
  pageSize: 10,
};

afterEach(cleanup);

function renderSearchBox(element: ReactElement): HTMLElement {
  const router = createMemoryRouter([{ path: "*", element }], {
    initialEntries: ["/admin/company/customers"],
  });
  return render(<RouterProvider router={router} />).container;
}

const SEARCH_BOXES = [
  {
    name: "customers",
    element: <CustomersSearchBox filters={CUSTOMERS_FILTERS} />,
    label: "Search customers",
  },
  {
    name: "employees",
    element: <EmployeesSearchBox filters={EMPLOYEES_FILTERS} />,
    label: "Search employees",
  },
  { name: "jobs", element: <JobsSearchBox filters={JOBS_FILTERS} />, label: "Search jobs" },
];

describe("admin filter bar search: keyboard hint", () => {
  it.each(SEARCH_BOXES)(
    "$name keeps an accessible search label and a desktop-only ⌘K hint",
    (box) => {
      const container = renderSearchBox(box.element);
      const input = screen.getByRole("searchbox", { name: box.label });
      const kbd = container.querySelector("kbd");
      expect(kbd).not.toBeNull();
      expect(kbd?.textContent).toBe("⌘K");
      expect(kbd?.getAttribute("aria-hidden")).toBe("true");
      expect(kbd?.className).toMatch(/searchKbd/);
      fireEvent.keyDown(window, { key: "k", metaKey: true });
      expect(document.activeElement).toBe(input);
    },
  );

  it.each(["Customers", "Employees", "Jobs"])(
    "%sFilterBar hides the keyboard hint on phones and coarse pointers",
    (prefix) => {
      const css = readFileSync(
        join(import.meta.dir, `${prefix}FilterBar.module.css`),
        "utf8",
      ).replace(/\/\*[\s\S]*?\*\//g, "");
      const hidingBlocks = mediaBlocksOf(css).filter((block) =>
        /\.searchKbd\s*\{[^}]*display:\s*none/s.test(block.body),
      );
      const hidable = hidingBlocks.length > 0;
      const hidesForPhoneWidth = hidingBlocks.some((block) => capsPhoneWidth(block.prelude));
      const hidesForCoarsePointer = hidingBlocks.some((block) =>
        /pointer:\s*coarse/.test(block.prelude),
      );
      expect(
        hidable && hidesForPhoneWidth && hidesForCoarsePointer,
        `${prefix}FilterBar hides .searchKbd for phone widths and coarse pointers`,
      ).toBe(true);
    },
  );
});

function capsPhoneWidth(prelude: string): boolean {
  const maxWidth = prelude.match(/max-width:\s*(\d+)px/);
  if (maxWidth && Number(maxWidth[1]) <= 767) return true;
  const range = prelude.match(/width\s*(<=?)\s*(\d+)px/);
  if (!range) return false;
  const limit = Number(range[2]);
  return range[1] === "<" ? limit <= 768 : limit <= 767;
}

function mediaBlocksOf(css: string): Array<{ prelude: string; body: string }> {
  const blocks: Array<{ prelude: string; body: string }> = [];
  let index = 0;
  while ((index = css.indexOf("@media", index)) !== -1) {
    const open = css.indexOf("{", index);
    if (open === -1) break;
    let depth = 1;
    let cursor = open + 1;
    while (cursor < css.length && depth > 0) {
      if (css[cursor] === "{") depth += 1;
      else if (css[cursor] === "}") depth -= 1;
      cursor += 1;
    }
    blocks.push({
      prelude: css.slice(index, open).replace(/\s+/g, " ").trim(),
      body: css.slice(open + 1, cursor - 1),
    });
    index = cursor;
  }
  return blocks;
}
