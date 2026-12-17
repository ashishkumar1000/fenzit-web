// Contract guard for the admin text-clipping fixes (WCAG 1.4.12): the
// employees Reports-to chain, payroll audit labels/sentences and leave
// calendar person chips wrap instead of clipping, ellipsising or line-clamping
// meaningful text at every viewport and text-spacing/zoom setting.
import { describe, expect, it } from "bun:test";
import { join } from "node:path";
import { cssRules, ruleDeclarations } from "../../testing/cssRules";
import { readCssModule } from "../../testing/cssSource";

const SRC_ROOT = join(import.meta.dir, "..", "..");

function readCss(relativePath: string): string {
  return readCssModule(SRC_ROOT, relativePath);
}

function expectWrapsWithoutClipping(
  css: string,
  selector: string | string[],
  pattern: RegExp,
): void {
  const style = ruleDeclarations(css, selector);
  expect(style["white-space"]).toBe("normal");
  expect(style["overflow-wrap"]).toBe("break-word");
  expect(style.overflow).toBeUndefined();
  expect(style["text-overflow"]).toBeUndefined();
  expect(style["line-clamp"]).toBeUndefined();
  expect(style["-webkit-line-clamp"]).toBeUndefined();
  for (const rule of cssRules(css)) {
    if (!rule.selectors.some((item) => pattern.test(item))) continue;
    expect(rule.declarations["white-space"]).not.toBe("nowrap");
    expect(rule.declarations.overflow).not.toBe("hidden");
    expect(rule.declarations["text-overflow"]).not.toBe("ellipsis");
    expect(rule.declarations["line-clamp"]).toBeUndefined();
    expect(rule.declarations["-webkit-line-clamp"]).toBeUndefined();
  }
}

describe("admin text clipping: employees Reports-to cell", () => {
  const css = readCss("features/admin/components/MembersTable.module.css");

  it("wraps the full reporting chain instead of clamping it to two lines", () => {
    const cell = ruleDeclarations(css, ".reportsTo");
    expect(cell.display).toBe("grid");
    expect(cell["max-width"]).toBe("14rem");
    expectWrapsWithoutClipping(css, ".reportsToValue", /\.reportsToValue\b/);
    expect(ruleDeclarations(css, ".reportsToValue").display).toBeUndefined();
    expect(ruleDeclarations(css, ".reportsToValue")["-webkit-box-orient"]).toBeUndefined();
  });
});

describe("admin text clipping: payroll audit rows", () => {
  const css = readCss("features/admin/components/payroll/AuditPanel.module.css");

  it("wraps audit labels and sentences instead of single-line ellipsis", () => {
    expectWrapsWithoutClipping(css, ".label", /\.label\b/);
    expectWrapsWithoutClipping(css, ".summary", /\.summary\b/);
  });
});

describe("admin text clipping: leave calendar person chips", () => {
  const css = readCss("features/admin/components/LeaveCalendarGrid.module.css");

  it("wraps person names and tags at every breakpoint without ellipsis", () => {
    const person = ruleDeclarations(css, ".person");
    expect(person["flex-wrap"]).toBe("wrap");
    expect(person["max-width"]).toBe("100%");
    expectWrapsWithoutClipping(css, ".personName, .personTag", /\.person(Name|Tag)\b/);
  });

  it("wraps holiday chips, day progress and last-day labels instead of clipping", () => {
    expectWrapsWithoutClipping(css, ".holidayChip", /\.holidayChip\b/);
    expectWrapsWithoutClipping(css, ".dayProgress", /\.dayProgress\b/);
    expectWrapsWithoutClipping(css, ".lastDay", /\.lastDay\b/);

    const tabCss = readCss("features/admin/components/LeaveCalendarTab.module.css");
    expectWrapsWithoutClipping(tabCss, ".holidayName", /\.holidayName\b/);
  });
});

describe("admin text clipping: leave calendar stress-only overlaps", () => {
  it("lets the section card header wrap its meta below the title instead of colliding", () => {
    const cardCss = readCss("features/admin/components/SectionCard.module.css");
    const head = ruleDeclarations(cardCss, ".head");
    expect(head.display).toBe("flex");
    expect(head["flex-wrap"]).toBe("wrap");
    expect(head["justify-content"]).toBe("space-between");
    const headText = ruleDeclarations(cardCss, ".headText");
    expect(headText.flex).toBe("1 1 12rem");
    expect(headText["min-width"]).toBe("0");
    const meta = ruleDeclarations(cardCss, ".meta");
    expect(meta["min-width"]).toBe("0");
    expect(meta["max-width"]).toBe("100%");
    expect(meta["overflow-wrap"]).toBe("anywhere");
  });

  it("sizes the upcoming-holiday date tile to its content so the month never overlaps the name", () => {
    const tabCss = readCss("features/admin/components/LeaveCalendarTab.module.css");
    const tile = ruleDeclarations(tabCss, ".dateTile");
    expect(tile.width).toBe("auto");
    expect(tile["min-width"]).toBe("var(--space-10)");
    expect(tile["flex-shrink"]).toBe("0");
    expect(tile.padding).toBe("var(--space-1) var(--space-1)");
    const row = ruleDeclarations(tabCss, ".holidayRow");
    expect(row.display).toBe("flex");
    const body = ruleDeclarations(tabCss, ".holidayBody");
    expect(body["min-width"]).toBe("0");
    const name = ruleDeclarations(tabCss, ".holidayName");
    expect(name["white-space"]).toBe("normal");
    expect(name["overflow-wrap"]).toBe("break-word");
  });
});
