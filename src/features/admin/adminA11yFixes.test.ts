// Contract guard for the admin-only accessibility fixes: readable metadata
// tokens (WCAG AA text contrast), a unique labelled sidebar landmark, and the
// passing 2px border-focus ring on admin controls and dialog/import states.
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ruleDeclarations } from "../../testing/cssRules";
import { readCssModule } from "../../testing/cssSource";

const SRC_ROOT = join(import.meta.dir, "..", "..");
const FOCUS_RING = {
  outline: "2px solid var(--color-border-focus)",
  "outline-offset": "2px",
};

function readCss(relativePath: string): string {
  return readCssModule(SRC_ROOT, relativePath);
}

const tokensCss = readCssModule(SRC_ROOT, "styles/tokens.css");

function tokenValue(name: string): string {
  const match = new RegExp(`${name}:\\s*([^;]+);`).exec(tokensCss);
  if (!match) throw new Error(`Missing token ${name}`);
  return match[1].trim();
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((part) => part + part)
          .join("")
      : value;
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function resolveColor(value: string): string {
  const token = /^var\((--[a-z0-9-]+)\)$/i.exec(value.trim());
  return token ? tokenValue(token[1]) : value.trim();
}

describe("admin text contrast tokens", () => {
  it("uses muted text, not disabled text, for overview axis labels and separators", () => {
    const css = readCss("pages/AdminCompanyPage.module.css");
    const muted = tokenValue("--color-text-muted");
    const surface = tokenValue("--color-surface-card");
    expect(contrast(muted, surface)).toBeGreaterThanOrEqual(4.5);
    for (const selector of [".axisRow", ".bannerMetaSoft", ".footerSoft"]) {
      expect(ruleDeclarations(css, selector).color).toBe("var(--color-text-muted)");
    }
  });

  it("gives the overview footer stat a green token that passes on the card", () => {
    const css = readCss("pages/AdminCompanyPage.module.css");
    const stat = ruleDeclarations(css, ".footerStat");
    expect(stat.color).toBe("var(--color-status-done-fg)");
    expect(
      contrast(resolveColor(stat.color), tokenValue("--color-surface-card")),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the leave calendar person tag at full opacity for AA contrast", () => {
    const css = readCss("features/admin/components/LeaveCalendarGrid.module.css");
    const tag = ruleDeclarations(css, ".personTag");
    expect(tag.opacity).toBeUndefined();
    const person = ruleDeclarations(css, ".person");
    expect(
      contrast(resolveColor(person.color), resolveColor(person.background)),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("uses a darker blue pill for the holidays Current badge", () => {
    const css = readCss("pages/AdminHolidaysPage.module.css");
    const mark = ruleDeclarations(css, '.yearChip[data-active="true"] .currentMark');
    expect(mark.background).toBe("var(--color-primary-active)");
    expect(mark.color).toBe("var(--color-text-on-color)");
    expect(
      contrast(resolveColor(mark.color), resolveColor(mark.background)),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the staff muted token on the passing neutral scale and uses white banner text", () => {
    const muted = tokenValue("--color-text-muted");
    expect(contrast(muted, "#e9f2ff")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(muted, tokenValue("--color-surface-card"))).toBeGreaterThanOrEqual(4.5);

    const blueBanner = readCss("features/admin/components/BlueBanner.module.css");
    // Jira-styled pages inherit the console's neutral muted token, not the
    // old #626f86 which only reached 4.49:1 on the sunken blue surface.
    expect(ruleDeclarations(blueBanner, ".frame")["--color-text-muted"]).toBeUndefined();
    for (const selector of [".eyebrow", ".crumbs", ".crumbRoot"]) {
      expect(ruleDeclarations(blueBanner, selector).color).toBe("var(--color-text-on-color)");
    }
    expect(contrast(tokenValue("--color-text-on-color"), "#0c66e4")).toBeGreaterThanOrEqual(4.5);

    const config = readCss("pages/AdminConfigPage.module.css");
    expect(ruleDeclarations(config, ".page")["--color-text-muted"]).toBeUndefined();
    expect(ruleDeclarations(config, ".eyebrow").color).toBe("var(--color-text-on-color)");
  });

  it("gives the help topic count an explicit passing muted ink", () => {
    const css = readCss("pages/AdminHelpPage.module.css");
    expect(ruleDeclarations(css, ".topicCount").color).toBe("var(--color-text-muted)");
  });
});

describe("attendance page contrast, forced colors and touch contracts", () => {
  it("uses AA-safe status tokens for worked and late tallies", () => {
    const css = readCss("pages/AdminAttendancePage.module.css");
    const surface = tokenValue("--color-surface-card");
    const worked = ruleDeclarations(css, ".worked");
    const late = ruleDeclarations(css, ".late");
    expect(worked.color).toBe("var(--color-status-done-fg)");
    expect(late.color).toBe("var(--color-status-warning-fg)");
    expect(contrast(resolveColor(worked.color), surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(resolveColor(late.color), surface)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps selected chip and pager states visible in forced colors and print tables unclipped", () => {
    const filterCss = readCss("features/admin/components/AttendanceFilterBar.module.css");
    expect(
      ruleDeclarations(filterCss, ".chipActive", { media: "@media (forced-colors: active)" })
        .border,
    ).toBe("2px solid Highlight");
    const pagerCss = readCss("features/admin/components/AttendancePager.module.css");
    expect(
      ruleDeclarations(pagerCss, ".pagerActive", { media: "@media (forced-colors: active)" })
        .border,
    ).toBe("2px solid Highlight");
    const pageCss = readCss("pages/AdminAttendancePage.module.css");
    expect(ruleDeclarations(pageCss, ".tableWrap", { media: "@media print" }).overflow).toBe(
      "visible",
    );
  });

  it("gives attendance controls 44px coarse targets", () => {
    const filterCss = readCss("features/admin/components/AttendanceFilterBar.module.css");
    expect(
      ruleDeclarations(filterCss, [".chip", ".chipActive", ".clearAll"], {
        media: "@media (any-pointer: coarse)",
      })["min-height"],
    ).toBe("var(--touch-min)");
    const pageCss = readCss("pages/AdminAttendancePage.module.css");
    expect(
      ruleDeclarations(pageCss, ".employeeLink", { media: "@media (any-pointer: coarse)" })[
        "min-height"
      ],
    ).toBe("var(--touch-min)");
    const exportCss = readCss("features/admin/components/AttendanceExport.module.css");
    expect(
      ruleDeclarations(exportCss, ".secondaryButton", { media: "@media (any-pointer: coarse)" })[
        "min-height"
      ],
    ).toBe("var(--touch-min)");
    const dropdownCss = readCss("features/admin/components/ConsoleFilterDropdown.module.css");
    expect(
      ruleDeclarations(
        dropdownCss,
        [".trigger", ".triggerOpen", ".search", ".option", ".reset", ".apply"],
        { media: "@media (any-pointer: coarse)" },
      )["min-height"],
    ).toBe("var(--touch-min)");
    const scopeCss = readCss("features/admin/components/ScopeMultiSelect.module.css");
    expect(
      ruleDeclarations(scopeCss, [".trigger", ".triggerOpen", ".search", ".option", ".done"], {
        media: "@media (any-pointer: coarse)",
      })["min-height"],
    ).toBe("var(--touch-min)");
    const scopeFocus = ruleDeclarations(scopeCss, [
      ".trigger:focus-visible",
      ".triggerOpen:focus-visible",
      ".search:focus-visible",
      ".option:focus-visible",
      ".done:focus-visible",
    ]);
    expect(scopeFocus.outline).toBe("2px solid var(--color-border-focus)");
    expect(scopeFocus["outline-offset"]).toBe("2px");
    expect(
      ruleDeclarations(scopeCss, ".checkOn", { media: "@media (forced-colors: active)" }).border,
    ).toBe("2px solid Highlight");
  });
});

describe("admin control focus rings", () => {
  const TARGETS: Array<{ file: string; selectorLists: string[][] }> = [
    {
      file: "pages/AdminCompanyPage.module.css",
      selectorLists: [
        [".managePlan:focus-visible"],
        [".presetLink:focus-visible"],
        [".retry:focus-visible"],
      ],
    },
    {
      file: "pages/AdminJobsPage.module.css",
      selectorLists: [
        [
          ".primaryButton:focus-visible",
          ".chip:focus-visible",
          ".chipActive:focus-visible",
          ".jobLink:focus-visible",
        ],
      ],
    },
    {
      file: "features/admin/components/JobsTable.module.css",
      selectorLists: [[".jobLink:focus-visible"]],
    },
    {
      file: "features/admin/components/JobsFilterBar.module.css",
      selectorLists: [
        [".topSearch:focus-within"],
        [".chip:focus-visible", ".chipActive:focus-visible", ".clearAll:focus-visible"],
      ],
    },
    {
      file: "pages/AdminJobsPage.module.css",
      selectorLists: [[".search:focus-visible"]],
    },
    {
      file: "features/admin/components/JobsExport.module.css",
      selectorLists: [[".secondaryButton:focus-visible"]],
    },
    {
      file: "features/admin/components/LeaveCalendarTab.module.css",
      selectorLists: [
        [
          ".navStep:focus-visible",
          ".thisMonth:focus-visible",
          ".toggleBtn:focus-visible",
          ".filter:focus-visible",
          ".filterActive:focus-visible",
          ".clearFilters:focus-visible",
          ".holidaysLink:focus-visible",
        ],
        [".search:focus-visible"],
      ],
    },
    {
      file: "features/admin/components/LeaveCalendarGrid.module.css",
      selectorLists: [[".day:focus-visible"]],
    },
    {
      file: "features/admin/config/reviews/ReviewFiltersBar.module.css",
      selectorLists: [[".input:focus-visible"]],
    },
    {
      file: "features/admin/components/JobSettingsDialog.module.css",
      selectorLists: [['.switchRow input[type="checkbox"]:focus-visible']],
    },
    {
      file: "features/admin/components/payroll/OverrideDialog.module.css",
      selectorLists: [['.ackFoot input[type="checkbox"]:focus-visible']],
    },
    {
      file: "features/admin/employeeImport/FilterChip.module.css",
      selectorLists: [[".chip:focus-visible"]],
    },
    {
      file: "features/admin/components/HolidayModal.module.css",
      selectorLists: [[".input:focus-visible"]],
    },
    {
      file: "features/admin/components/CustomersFilterBar.module.css",
      selectorLists: [[".topSearch:focus-within"]],
    },
    {
      file: "features/admin/components/EmployeesFilterBar.module.css",
      selectorLists: [[".topSearch:focus-within"]],
    },
    {
      file: "pages/AdminHolidaysPage.module.css",
      selectorLists: [
        [".addTop:focus-visible"],
        [".yearChip:focus-visible"],
        [".navButton:focus-visible"],
        [".cell:focus-visible"],
        [".linkish:focus-visible"],
      ],
    },
    {
      file: "pages/AdminHelpPage.module.css",
      selectorLists: [[".contactLink:focus-visible"]],
    },
    {
      file: "pages/AdminConfigPage.module.css",
      selectorLists: [[".backLink:focus-visible"]],
    },
    {
      file: "features/admin/components/payroll/ComponentsPanel.module.css",
      selectorLists: [[".addButton:focus-visible", ".editButton:focus-visible"]],
    },
    {
      file: "features/admin/components/payroll/DeductionsPanel.module.css",
      selectorLists: [[".addButton:focus-visible"], [".iconButton:focus-visible"]],
    },
    {
      file: "features/admin/components/payroll/StructuresPanel.module.css",
      selectorLists: [
        [
          ".addRevisionButton:focus-visible",
          ".addButton:focus-visible",
          ".editButton:focus-visible",
        ],
      ],
    },
    {
      file: "features/admin/components/payroll/panelChrome.module.css",
      selectorLists: [[".footerSave:focus-visible"]],
    },
    {
      file: "features/admin/components/payroll/DivisorCard.module.css",
      selectorLists: [[".option:has(input:focus-visible)"]],
    },
    {
      file: "features/admin/components/payroll/ExtraFormParts.module.css",
      selectorLists: [[".linkButton:focus-visible"]],
    },
    {
      file: "features/admin/components/HolidayModal.module.css",
      selectorLists: [
        [
          ".close:focus-visible",
          ".chip:focus-visible",
          ".quietButton:focus-visible",
          ".saveButton:focus-visible",
        ],
      ],
    },
    {
      file: "features/admin/components/LongWeekendExplainer.module.css",
      selectorLists: [[".close:focus-visible", ".okButton:focus-visible"]],
    },
    {
      file: "features/admin/components/RejectDialog.module.css",
      selectorLists: [[".rejectButton:focus-visible", ".cancelButton:focus-visible"]],
    },
  ];

  it.each(TARGETS)("$file draws the shared 2px border-focus ring", ({ file, selectorLists }) => {
    const css = readCss(file);
    for (const selectors of selectorLists) {
      const rule = ruleDeclarations(css, selectors);
      const label = `${file} ${selectors.join(", ")}`;
      expect(rule.outline, label).toBe(FOCUS_RING.outline);
      expect(rule["outline-offset"], label).toBe(FOCUS_RING["outline-offset"]);
    }
  });

  it("keeps the config tab strip ring inside its scroller with border-focus", () => {
    const css = readCss("features/admin/config/ConfigTabs.module.css");
    const tab = ruleDeclarations(css, ".tab:focus-visible");
    expect(tab.outline).toBe(FOCUS_RING.outline);
    expect(tab["outline-offset"]).toBe("-2px");
    expect(css).not.toContain("--color-ring-focus");
  });

  it("draws a passing ring on every shared admin filter search wrapper", () => {
    for (const file of [
      "features/admin/components/JobsFilterBar.module.css",
      "features/admin/components/CustomersFilterBar.module.css",
      "features/admin/components/EmployeesFilterBar.module.css",
    ]) {
      const css = readCss(file);
      const rule = ruleDeclarations(css, ".topSearch:focus-within");
      expect(rule.outline, file).toBe(FOCUS_RING.outline);
      expect(rule["outline-offset"], file).toBe(FOCUS_RING["outline-offset"]);
      expect(rule["box-shadow"], file).toBeUndefined();
    }
  });

  it("moves the hidden payroll switch checkboxes' ring onto their visible track", () => {
    const statutory = readCss("features/admin/components/payroll/StatutoryPanel.module.css");
    expect(
      ruleDeclarations(statutory, [".switch input:focus-visible", ".rowSwitch input:focus-visible"])
        .outline,
    ).toBe("none");
    expect(
      ruleDeclarations(statutory, [
        ".switch input:focus-visible + .switchTrack",
        ".rowSwitch input:focus-visible + .switchTrack",
      ]).outline,
    ).toBe(FOCUS_RING.outline);

    const esi = readCss("features/admin/components/payroll/EsiSection.module.css");
    expect(ruleDeclarations(esi, ".switch input:focus-visible").outline).toBe("none");
    expect(ruleDeclarations(esi, ".switch input:focus-visible + .switchTrack").outline).toBe(
      FOCUS_RING.outline,
    );
  });

  it("replaces the pale ring token in dialog/import selectors with border-focus", () => {
    const override = readCss("features/admin/components/payroll/OverrideDialog.module.css");
    expect(override).not.toContain("--color-ring-focus");
    expect(ruleDeclarations(override, ".resetAll:focus-visible").outline).toBe(FOCUS_RING.outline);
    const existingSearch = ruleDeclarations(override, ".existingSearch:focus-within");
    expect(existingSearch.outline).toBe(FOCUS_RING.outline);
    expect(existingSearch["outline-offset"]).toBe(FOCUS_RING["outline-offset"]);
    expect(existingSearch["box-shadow"]).toBeUndefined();

    const cell = readCss("features/admin/employeeImport/CellEditor.module.css");
    expect(cell).not.toContain("--color-ring-focus");
    // Flush 2px ring is intentional here: the editor sits inside the review
    // table's horizontal scroller, where an outer-offset outline would clip.
    expect(ruleDeclarations(cell, ".input:focus")["box-shadow"]).toBe(
      "0 0 0 2px var(--color-border-focus)",
    );

    const confirm = readCss("features/admin/employeeImport/ConfirmImportDialog.module.css");
    expect(confirm).not.toContain("--color-ring-focus");
    const option = ruleDeclarations(confirm, ".option:focus-within");
    expect(option.outline).toBe(FOCUS_RING.outline);
    expect(option["outline-offset"]).toBe(FOCUS_RING["outline-offset"]);
    expect(option["box-shadow"]).toBeUndefined();
    expect(ruleDeclarations(confirm, ".radio:focus-visible").outline).toBe("none");
  });

  it("suppresses the DivisorCard radio's UA ring because the option carries the ring", () => {
    const css = readCss("features/admin/components/payroll/DivisorCard.module.css");
    expect(ruleDeclarations(css, '.option input[type="radio"]:focus-visible').outline).toBe("none");
    const option = ruleDeclarations(css, ".option:has(input:focus-visible)");
    expect(option.outline).toBe(FOCUS_RING.outline);
    expect(option["outline-offset"]).toBe(FOCUS_RING["outline-offset"]);
  });

  it("gives the holidays calendar and import-history scroll strips room for the ring", () => {
    const space1 = Number.parseFloat(tokenValue("--space-1"));
    expect(space1).toBeGreaterThanOrEqual(4);
    const holidays = readCss("pages/AdminHolidaysPage.module.css");
    const grid = ruleDeclarations(holidays, ".calGrid");
    expect(grid.padding).toBe("var(--space-1)");
    expect(grid["scroll-padding"]).toBe("var(--space-1)");
    expect(ruleDeclarations(holidays, ".cell")["scroll-margin"]).toBe("var(--space-1)");
    const holidaysTsx = readFileSync(join(SRC_ROOT, "pages", "AdminHolidaysPage.tsx"), "utf8");
    expect(holidaysTsx).toContain("revealCalendarCell(event.currentTarget)");

    const history = readCss("features/admin/employeeImport/ImportHistory.module.css");
    const filters = ruleDeclarations(history, ".filters");
    expect(filters.padding).toBe("var(--space-1)");
    expect(filters.margin).toBe("calc(-1 * var(--space-1))");
    expect(filters["scroll-padding"]).toBe("var(--space-1)");
    expect(
      ruleDeclarations(history, ".filters", { media: "@media (min-width: 768px)" }).padding,
    ).toBe("0");
    const historyTsx = readFileSync(
      join(SRC_ROOT, "features", "admin", "employeeImport", "ImportHistory.tsx"),
      "utf8",
    );
    expect(historyTsx).toContain("revealFilterChip(event.target)");
  });

  it("keeps shared tab strips inside their scroller at the bottom edge", () => {
    const css = readCss("features/admin/components/Tabs.module.css");
    expect(ruleDeclarations(css, ".bar")["padding-bottom"]).toBe("1px");
  });

  it("gives the config platform switch one border-focus ring and suppresses the inner radio ring", () => {
    const css = readCss("features/admin/config/form/PlatformSwitch.module.css");
    expect(css).not.toContain("--color-ring-focus");
    expect(ruleDeclarations(css, ".radio:focus-visible").outline).toBe("none");
    const option = ruleDeclarations(css, ".option:has(.radio:focus-visible)");
    expect(option.outline).toBe(FOCUS_RING.outline);
    expect(option["outline-offset"]).toBe(FOCUS_RING["outline-offset"]);
  });
});

describe("admin landmark semantics", () => {
  it("labels the console sidebar and keeps the leave calendar rail out of the landmark list", () => {
    const page = readFileSync(join(SRC_ROOT, "pages", "AdminPage.tsx"), "utf8");
    expect(page).toMatch(/<aside\s+id="console-sidebar"[\s\S]*?aria-label="Console sidebar"/);
    const calendar = readFileSync(
      join(SRC_ROOT, "features", "admin", "components", "LeaveCalendarTab.tsx"),
      "utf8",
    );
    expect(calendar).not.toContain("<aside");
    expect(calendar).toContain("<div className={styles.rail}>");
  });
});
