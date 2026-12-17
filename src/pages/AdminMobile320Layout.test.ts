import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";

// P2-05 regression guards: the 320px layouts only broke because a flex/grid
// child kept its min-content width (Chart.js canvas, nowrap action buttons,
// non-wrapping holiday header). These read the paired CSS modules directly,
// the same way HolidaysSchedulePage.test.tsx guards its table wrapper.

const COMPONENTS = "../features/admin/components";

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

/** Every rule selector in a CSS module, excluding at-rules. */
function selectors(css: string): string[] {
  return [...css.matchAll(/([^{}]+)\{/g)]
    .map((match) => match[1].trim())
    .filter((selector) => !selector.startsWith("@"));
}

const CSS = {
  overview: readCss("AdminCompanyPage.module.css"),
  trendChart: readCss(COMPONENTS, "TrendChart.module.css"),
  customers: readCss("AdminCustomersPage.module.css"),
  employees: readCss("AdminEmployeesPage.module.css"),
  holidays: readCss("AdminHolidaysPage.module.css"),
  addCustomer: readCss(COMPONENTS, "AddCustomerDialog.module.css"),
  addEmployee: readCss(COMPONENTS, "AddEmployeeDialog.module.css"),
  customersExport: readCss(COMPONENTS, "CustomersExport.module.css"),
  employeesExport: readCss(COMPONENTS, "EmployeesExport.module.css"),
  dialogChrome: readCss(COMPONENTS, "JobSettingsDialog.module.css"),
  schedule: readCss("HolidaysSchedulePage.module.css"),
  blueBanner: readCss(COMPONENTS, "BlueBanner.module.css"),
  lifecycleCard: readCss("../features/admin/config/form/LifecycleCard.module.css"),
};

describe("Admin 320px layouts (P2-05)", () => {
  it("lets the overview chart cards shrink to the page gutter and keeps the canvas inside them", () => {
    expect(CSS.overview).toMatch(
      /\.chartGrid\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/,
    );
    expect(CSS.overview).toMatch(
      /@media \(min-width:\s*1024px\)\s*\{\s*\.chartGrid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    );
    expect(CSS.overview).toMatch(/\.chartCard\s*\{[^}]*min-width:\s*0/);
    expect(CSS.overview).toMatch(/\.presetGroup\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(CSS.overview).toMatch(/\.axisRow\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(CSS.overview).toMatch(/\.footerCluster\s*\{[^}]*flex-wrap:\s*wrap/);

    const chartBox = block(CSS.trendChart, ".chartBox");
    expect(chartBox).toMatch(/min-width:\s*0/);
    expect(chartBox).toMatch(/max-width:\s*100%/);
    // react-chartjs-2 renders the canvas without a className prop here, so
    // the module caps the sole child inside the chartBox wrapper.
    expect(CSS.trendChart).toMatch(/\.chartBox canvas\s*\{[^}]*max-width:\s*100%/);
  });

  it.each([
    ["customers", CSS.customers, CSS.addCustomer, CSS.customersExport],
    ["employees", CSS.employees, CSS.addEmployee, CSS.employeesExport],
  ])(
    "wraps the %s action row and keeps each control's 44px wrap rules inside its own module",
    (_page, pageCss, addCss, exportCss) => {
      const row = block(pageCss, ".pageActions");
      expect(row).toMatch(/display:\s*flex/);
      expect(row).toMatch(/flex-wrap:\s*wrap/);
      expect(row).toMatch(/max-width:\s*100%/);
      expect(row).toMatch(/min-width:\s*0/);

      // The page module styles the row container only. No rule mentioning
      // .pageActions may select descendants/universal children, so the
      // sibling <dialog> and its footer buttons never inherit row rules.
      const pageActionSelectors = selectors(pageCss).filter((selector) =>
        selector.includes(".pageActions"),
      );
      expect(pageActionSelectors).toEqual([".pageActions"]);
      expect(pageCss).not.toMatch(/\.pageActions\s*(?:>\s*\*|button\b|dialog\b)/);

      const addButton = block(addCss, ".addButton");
      expect(addButton).toMatch(/min-height:\s*var\(--touch-min\)/);
      expect(addButton).toMatch(/max-width:\s*100%/);
      expect(addButton).toMatch(/white-space:\s*normal/);

      const exportWrap = block(exportCss, ".exportWrap");
      expect(exportWrap).toMatch(/max-width:\s*100%/);
      expect(exportWrap).toMatch(/min-width:\s*0/);

      const secondaryButton = block(exportCss, ".secondaryButton");
      expect(secondaryButton).toMatch(/min-height:\s*var\(--touch-min\)/);
      expect(secondaryButton).toMatch(/max-width:\s*100%/);
      expect(secondaryButton).toMatch(/white-space:\s*normal/);
    },
  );

  it("keeps the shared dialog capped at 420px and outside the page action-row rules", () => {
    const dialog = block(CSS.dialogChrome, ".dialog");
    expect(dialog).toMatch(/width:\s*100%/);
    expect(dialog).toMatch(/max-width:\s*420px/);

    for (const pageCss of [CSS.customers, CSS.employees]) {
      const pageActionSelectors = selectors(pageCss).filter((selector) =>
        selector.includes(".pageActions"),
      );
      expect(pageActionSelectors).toEqual([".pageActions"]);
    }
  });

  it("wraps the long-weekend header and gives the How? chip a contained 44px focusable target", () => {
    const weekendSelectors = selectors(CSS.holidays).filter((selector) =>
      selector.includes(".weekendHead"),
    );
    expect(weekendSelectors).toEqual([".weekendHead"]);
    expect(block(CSS.holidays, ".weekendHead")).toMatch(/flex-wrap:\s*wrap/);

    const chip = block(CSS.holidays, ".howChip");
    expect(chip).toMatch(/display:\s*inline-flex/);
    expect(chip).toMatch(/min-height:\s*var\(--touch-min\)/);
    expect(chip).toMatch(/min-width:\s*var\(--touch-min\)/);

    const focus = block(CSS.holidays, ".howChip:focus-visible");
    expect(focus).toMatch(/outline:\s*2px solid var\(--color-border-focus\)/);
    expect(focus).toMatch(/outline-offset:\s*2px/);
  });
});

// R2-03: the overview chart controls, admin breadcrumbs, holiday See Full List
// link, help banner crumb and config Test link were 20-23px high. Compact
// controls grow to the 24px AA minimum (token spacing), standalone links also
// reach 44px on touch while desktop stays dense, and each carries a 2px ring.
describe("Admin interactive targets on the overview, crumbs, holidays, help and config (R2-03)", () => {
  function expectTarget(css: string, selector: string, ring: "token" | "dark" = "token") {
    const rule = block(css, selector);
    expect(rule).toMatch(/display:\s*inline-flex/);
    expect(rule).toMatch(/align-items:\s*center/);
    expect(rule).toMatch(/min-height:\s*var\(--space-6\)/);

    const focus = block(css, `${selector}:focus-visible`);
    if (ring === "dark") {
      expect(focus).toMatch(/outline:\s*2px solid #fff/);
    } else {
      expect(focus).toMatch(/outline:\s*2px solid var\(--color-border-focus\)/);
    }
    expect(focus).toMatch(/outline-offset:\s*2px/);
  }

  it("sizes every listed control to at least 24px with its focus ring", () => {
    expectTarget(CSS.schedule, ".crumbLink");
    expectTarget(CSS.blueBanner, ".crumbRoot", "dark");
    expectTarget(CSS.lifecycleCard, ".test");
    expectTarget(CSS.overview, ".crumbRoot");
    expectTarget(CSS.overview, ".footerLink");
    expectTarget(CSS.overview, ".csvButton");
    expectTarget(CSS.customers, ".crumbRoot");
    expectTarget(CSS.employees, ".crumbRoot");
    expectTarget(CSS.holidays, ".crumbLink");
    expectTarget(CSS.holidays, ".seeAll");
  });

  it("sizes the legend toggles to 24px while keeping the inline chip layout", () => {
    const legend = block(CSS.overview, ".legendItem");
    expect(legend).toMatch(/display:\s*inline-flex/);
    expect(legend).toMatch(/align-items:\s*center/);
    expect(legend).toMatch(/min-height:\s*var\(--space-6\)/);

    const focus = block(CSS.overview, ".legendToggle:focus-visible");
    expect(focus).toMatch(/outline:\s*2px solid var\(--color-border-focus\)/);
    expect(focus).toMatch(/outline-offset:\s*2px/);
  });

  it.each([
    ["schedule and upload crumbs", CSS.schedule, ".crumbLink"],
    ["help banner crumb", CSS.blueBanner, ".crumbRoot"],
    ["overview crumb", CSS.overview, ".crumbRoot"],
    ["customers crumb", CSS.customers, ".crumbRoot"],
    ["employees crumb", CSS.employees, ".crumbRoot"],
    ["holidays crumb", CSS.holidays, ".crumbLink"],
    ["holidays See Full List link", CSS.holidays, ".seeAll"],
  ])(
    "grows the %s to 44px on a coarse pointer while keeping the dense desktop row",
    (_name, css, selector) => {
      expect(block(css, selector)).toMatch(/min-height:\s*var\(--space-6\)/);
      const coarse = mediaBlock(css, "(any-pointer: coarse)", selector);
      expect(coarse).toMatch(/min-height:\s*var\(--touch-min\)/);
    },
  );
});
