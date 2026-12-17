import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";

// R2-03 small-target regression guards: breadcrumb, sort and row links in the
// admin tables and the attendance/jobs/import shells missed the 24px WCAG
// 2.5.8 target minimum (some were 17-20px high). Compact table links use the
// 24px token; standalone breadcrumb links grow to 44px on a coarse pointer
// while keeping the dense desktop top bar. Every link carries the 2px brand
// focus ring.

const COMPONENTS = "../features/admin/components";
const IMPORT = "../features/admin/employeeImport";

function readCss(...parts: string[]): string {
  return readFileSync(join(import.meta.dir, ...parts), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
}

/** One top-level rule block by exact selector. */
function block(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
}

/** One rule block inside an at-rule, e.g. @media (any-pointer: coarse). */
function mediaBlock(css: string, query: string, selector: string): string {
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (
    new RegExp(`@media\\s*${escapedQuery}\\s*\\{[^}]*?${escapedSelector}\\s*\\{([^}]*)\\}`).exec(
      css,
    )?.[1] ?? ""
  );
}

function expectFocusRing(css: string, selector: string) {
  const ring = block(css, `${selector}:focus-visible`);
  expect(ring).toMatch(/outline:\s*2px solid var\(--color-border-focus\)/);
  expect(ring).toMatch(/outline-offset:\s*2px/);
}

function expectCompactLink(css: string, selector: string, ringSelector = selector) {
  const rule = block(css, selector);
  expect(rule).toMatch(/display:\s*inline-flex/);
  expect(rule).toMatch(/align-items:\s*center/);
  expect(rule).toMatch(/min-height:\s*var\(--space-6\)/);
  expectFocusRing(css, ringSelector);
}

function expectStandaloneCrumb(css: string, selector: string) {
  expectCompactLink(css, selector);
  const coarse = mediaBlock(css, "(any-pointer: coarse)", selector);
  expect(coarse).toMatch(/min-height:\s*var\(--touch-min\)/);
}

const CSS = {
  customers: readCss(COMPONENTS, "CustomersTable.module.css"),
  members: readCss(COMPONENTS, "MembersTable.module.css"),
  jobs: readCss(COMPONENTS, "JobsTable.module.css"),
  importBreadcrumb: readCss(IMPORT, "ImportBreadcrumb.module.css"),
  attendance: readCss("AdminAttendancePage.module.css"),
  jobsPage: readCss("AdminJobsPage.module.css"),
};

describe("Admin interactive target minimums (R2-03)", () => {
  it("gives the customers and members sort links a 24px target and focus ring", () => {
    expectCompactLink(CSS.customers, ".sortLink");
    expectCompactLink(CSS.members, ".sortLink");
  });

  it("gives member name links a 24px target, wrapping and focus ring", () => {
    expectCompactLink(CSS.members, ".name", "a.name");
    expect(block(CSS.members, ".name")).toMatch(/overflow-wrap:\s*anywhere/);
    expect(block(CSS.members, ".name")).toMatch(/min-width:\s*0/);
  });

  it("gives jobs and attendance employee links a 24px target, wrapping and focus ring", () => {
    expectCompactLink(CSS.jobs, ".employeeLink");
    expect(block(CSS.jobs, ".employeeLink")).toMatch(/max-width:\s*100%/);
    expect(block(CSS.jobs, ".employeeLink")).toMatch(/overflow-wrap:\s*anywhere/);
    expectCompactLink(CSS.attendance, ".employeeLink");
    expect(block(CSS.attendance, ".employeeLink")).toMatch(/max-width:\s*100%/);
    expect(block(CSS.attendance, ".employeeLink")).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it("grows import, attendance and jobs breadcrumb links to 44px on a coarse pointer", () => {
    expectStandaloneCrumb(CSS.importBreadcrumb, ".root");
    expectStandaloneCrumb(CSS.attendance, ".crumbRoot");
    expectStandaloneCrumb(CSS.jobsPage, ".crumbRoot");
  });
});
