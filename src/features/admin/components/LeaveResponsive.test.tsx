import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { cssRules, hasMedia, ruleDeclarations } from "../../../testing/cssRules";
import { stripCssComments } from "../../../testing/cssSource";
import type { LeaveRow } from "../companyApi";
import { LeaveCalendarGrid } from "./LeaveCalendarGrid";

// Responsive contracts for the Leave calendar and request list: the grid
// keeps every day reachable as a full-width row on phones (and the seven
// column month grid from 640px up), names chips and badges never break
// mid-word, and the request list's toolbar rows wrap instead of widening.
// The CSS assertions pin the mobile rules that happy-dom cannot lay out.

function cssOf(file: string): string {
  return readFileSync(join(import.meta.dir, file), "utf8");
}

function expectRule(
  css: string,
  selector: string,
  expected: Record<string, string>,
  media: string | null = null,
): void {
  const rule = ruleDeclarations(css, selector, { media });
  for (const [property, value] of Object.entries(expected)) {
    expect(rule[property], `${selector} ${property}`).toBe(value);
  }
}

function away(
  overrides: Partial<LeaveRow> & Pick<LeaveRow, "id" | "startDate" | "endDate">,
): LeaveRow {
  return {
    employeeId: overrides.id,
    employeeName: "Asha V",
    employeeCode: "EMP-001",
    leaveTypeId: "t-earned",
    leaveTypeCode: "earned",
    leaveTypeName: "Earned Leave",
    part: "full_day",
    reason: "",
    createdAt: "2026-11-10T04:30:00.000Z",
    workingDays: 1,
    totalDays: 1,
    employeeAvatarUrl: null,
    dates: [{ date: overrides.startDate, state: "approved" }],
    status: "approved",
    ...overrides,
  };
}

describe("LeaveCalendarGrid: responsive calendar cells", () => {
  it("keeps full names and holiday labels in the accessible content and titles", () => {
    const rows = [
      away({
        id: "r-1",
        employeeId: "u-1",
        employeeName: "Asha V",
        startDate: "2026-12-01",
        endDate: "2026-12-01",
      }),
      away({
        id: "r-2",
        employeeId: "u-2",
        employeeName: "Bunty R",
        employeeCode: "EMP-002",
        leaveTypeId: "t-sick",
        leaveTypeCode: "sick",
        leaveTypeName: "Sick Leave",
        startDate: "2026-12-01",
        endDate: "2026-12-01",
      }),
      away({
        id: "r-3",
        employeeId: "u-3",
        employeeName: "Chitra S",
        leaveTypeId: "t-earned",
        leaveTypeCode: "earned",
        leaveTypeName: "Earned Leave",
        startDate: "2026-12-25",
        endDate: "2026-12-25",
      }),
    ];
    const byDate = new Map<string, LeaveRow[]>([
      ["2026-12-01", [rows[0], rows[1]]],
      ["2026-12-25", [rows[2]]],
    ]);
    const opened: string[] = [];
    render(
      <LeaveCalendarGrid
        month="2026-12"
        byDate={byDate}
        holidayNames={
          new Map([
            ["2026-12-25", "Christmas"],
            ["2026-12-31", "Winter Closure"],
          ])
        }
        today="2026-12-10"
        openDay={(date) => opened.push(date)}
      />,
    );
    // The region stays a labelled keyboard stop, and every weekday header
    // is still in the calendar for the desktop grid.
    const region = screen.getByRole("region", { name: "Leave calendar, 2026-12" });
    expect(region.tabIndex).toBe(0);
    for (const day of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) {
      expect(within(region).getAllByText(day).length).toBeGreaterThan(0);
    }
    // The mobile row carries its own weekday label (hidden from AT because
    // the button's name already carries the full date); all 31 days are in
    // DOM order so Saturday is reachable without a sideways scroll.
    const first = screen.getByRole("button", { name: "2026-12-01: Asha V, Bunty R away" });
    expect(within(first).getByText("Tue").getAttribute("aria-hidden")).toBe("true");
    expect(within(first).getByText("Asha V").closest("[title]")?.getAttribute("title")).toBe(
      "Asha V • EL",
    );
    expect(within(first).getByText("Bunty R").closest("[title]")?.getAttribute("title")).toBe(
      "Bunty R • SL",
    );
    expect(within(first).getByText("2 on leave")).toBeInTheDocument();
    fireEvent.click(first);
    expect(opened).toEqual(["2026-12-01"]);
    // The holiday cell keeps the full holiday name in text and title even
    // where the desktop cell ellipsises it.
    const holidayCell = screen.getByRole("button", {
      name: "2026-12-25: Chitra S away — office closed for Christmas",
    });
    expect(within(holidayCell).getByText("Christmas • 1 Leave")).toBeInTheDocument();
    expect(within(holidayCell).getByText("Office Closed")).toBeInTheDocument();
    expect(screen.getByTitle("Winter Closure")).toHaveTextContent("Winter Closure");
    // Every day of the month is a cell (31 real days + 2 leading blanks).
    expect(region.children.length).toBe(7 + 2 + 31);
  });

  it("ships the phone row list, 640px+ seven-column grid and wrapping person chips", () => {
    const css = cssOf("LeaveCalendarGrid.module.css");
    const source = stripCssComments(css);
    // Phone-first single column; the 7-column month grid returns at 640px.
    expectRule(css, ".grid", { "grid-template-columns": "minmax(0, 1fr)" });
    expectRule(
      css,
      ".grid",
      { "grid-template-columns": "repeat(7, minmax(0, 1fr))" },
      "@media (min-width: 640px)",
    );
    expect(source).not.toMatch(/repeat\(7,\s*minmax\(44px,\s*1fr\)\)/);
    // No mid-word breaking: chips and names wrap at spaces, never with
    // `anywhere` which produced the one-letter-per-line cells.
    expect(source).not.toMatch(/overflow-wrap:\s*anywhere/);
    expectRule(css, ".chip", { "overflow-wrap": "break-word" });
    // The mobile row shows the weekday beside the date and hides it once the
    // seven-column grid header returns at 640px.
    expectRule(css, ".dayWeekday", {
      "font-size": "var(--font-size-xs)",
      "text-transform": "uppercase",
      color: "var(--color-text-muted)",
    });
    expectRule(css, ".dayWeekday", { display: "none" }, "@media (min-width: 640px)");
    expectRule(css, ".day", { "min-height": "var(--touch-min)" });
    // Person chips wrap at every width — the desktop grid must not ellipsise
    // or clip names/tags (WCAG 1.4.12).
    expectRule(css, ".person", { "flex-wrap": "wrap", "max-width": "100%" });
    expectRule(css, ".personName, .personTag", {
      "white-space": "normal",
      "overflow-wrap": "break-word",
      "max-width": "100%",
    });
    for (const rule of cssRules(css)) {
      if (!rule.selectors.some((selector) => /\.person(Name|Tag)?\b/.test(selector))) continue;
      expect(rule.declarations["white-space"]).not.toBe("nowrap");
      expect(rule.declarations["text-overflow"]).not.toBe("ellipsis");
      expect(rule.declarations.overflow).not.toBe("hidden");
      expect(rule.declarations["line-clamp"]).toBeUndefined();
      expect(rule.declarations["-webkit-line-clamp"]).toBeUndefined();
    }
  });

  it("keeps the calendar tab controls fluid and the modal content bounded", () => {
    const calendarTab = cssOf("LeaveCalendarTab.module.css");
    expectRule(calendarTab, ".layout", { "min-width": "0" });
    expectRule(calendarTab, ".controls", { "min-width": "0" });
    expectRule(calendarTab, ".search", { width: "100%", "min-width": "0" });
    expect(stripCssComments(calendarTab)).not.toMatch(/min-width:\s*200px/);
    expect(hasMedia(calendarTab, "@media (max-width: 479px)")).toBe(true);
    expectRule(calendarTab, ".navStep", { width: "var(--touch-min)" });

    const dayModal = cssOf("LeaveDayModal.module.css");
    expectRule(dayModal, ".frame", { "grid-template-columns": "minmax(0, 1fr)" });
    expectRule(dayModal, ".step", { width: "var(--touch-min)" });
    expectRule(dayModal, ".close", { width: "var(--touch-min)" });
    expectRule(dayModal, ".doneBtn", { "min-height": "var(--touch-min)" });
    expect(hasMedia(dayModal, "@media (max-width: 560px)")).toBe(true);
    expect(stripCssComments(dayModal)).not.toMatch(/overflow-wrap:\s*anywhere/);
  });
});

describe("LeaveRequestsTab: responsive list and toolbar", () => {
  it("lets the search, toolbar and request rows shrink and wrap inside the card", () => {
    const css = cssOf("LeaveRequestsTab.module.css");
    const source = stripCssComments(css);
    // The old fixed search min-width widened the single grid column and
    // clipped every row on the right; the input is now fluid.
    expect(source).not.toMatch(/min-width:\s*320px/);
    expectRule(css, ".search", { width: "100%", "min-width": "0" });
    expectRule(css, ".toolbarRight", { "min-width": "0" });
    expectRule(css, ".searchForm", { "min-width": "0" });
    // Phone rows put name/dates over the leave-type and status chips in
    // one wrapping row, so chips stay visible instead of being cut off.
    expectRule(css, ".rowBadges", { "flex-wrap": "wrap" });
    expectRule(
      css,
      ".row",
      { "grid-template-columns": "auto minmax(0, 1fr)" },
      "@media (max-width: 639px)",
    );
    expectRule(css, ".rowMain, .rowBadges", { "grid-column": "2" }, "@media (max-width: 639px)");
    expectRule(css, ".rowSub", { "white-space": "normal" }, "@media (max-width: 639px)");
    expect(source).not.toMatch(/overflow-wrap:\s*anywhere/);
    expectRule(css, ".pill, .pillActive", { "min-height": "var(--touch-min)" });
  });
});

describe("LeaveRequestActions: revoke touch targets", () => {
  it("keeps the Revoke trigger, reason input and dialog actions at the 44px floor", () => {
    const css = cssOf("LeaveRequestActions.module.css");
    expectRule(css, ".revokeButton", { "min-height": "var(--touch-min)" });
    expectRule(css, ".field input", { "min-height": "var(--touch-min)" });
    expectRule(css, ".dialogActions .action", { "min-height": "var(--touch-min)" });
  });
});
