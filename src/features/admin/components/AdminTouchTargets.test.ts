import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ruleDeclarations } from "../../../testing/cssRules";
import { readCssModule } from "../../../testing/cssSource";

// R2-03: admin controls must clear WCAG 2.5.8 (24×24) and switches must give
// a 44×44 touch target. happy-dom does not lay out CSS Modules, so these pin
// the small set of rules that carry the fix; the live audit measures the rest.

const SRC = join(import.meta.dir, "../../..");

function cssOf(path: string): string {
  return readFileSync(join(SRC, path), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
}

function cssModule(path: string): string {
  const slash = path.lastIndexOf("/");
  return readCssModule(join(SRC, path.slice(0, slash)), path.slice(slash + 1));
}

function rule(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
}

describe("Admin touch targets: Bundle 3 (payroll)", () => {
  it("keeps the payroll crumb and standalone View link at 24px with a visible focus ring", () => {
    const payroll = cssOf("pages/AdminPayrollPage.module.css");
    expect(rule(payroll, ".crumbRoot")).toMatch(/display:\s*inline-flex/);
    expect(rule(payroll, ".crumbRoot")).toMatch(/align-items:\s*center/);
    expect(rule(payroll, ".crumbRoot")).toMatch(/min-height:\s*var\(--space-6\)/);
    expect(rule(payroll, ".crumbRoot:focus-visible")).toMatch(
      /outline:\s*2px solid var\(--color-border-focus\)/,
    );

    const history = cssOf("features/admin/components/payroll/RunsHistoryCard.module.css");
    expect(rule(history, ".viewMore")).toMatch(/display:\s*inline-flex/);
    expect(rule(history, ".viewMore")).toMatch(/min-height:\s*var\(--space-6\)/);
    expect(rule(history, ".viewMore:focus-visible")).toMatch(
      /outline:\s*2px solid var\(--color-border-focus\)/,
    );
  });

  it("stops the InfoTip trigger shrinking and gives it a 44px tap halo", () => {
    const tip = cssOf("features/admin/components/payroll/InfoTip.module.css");
    const trigger = rule(tip, ".trigger");
    expect(trigger).toMatch(/position:\s*relative/);
    expect(trigger).toMatch(/flex:\s*none/);
    expect(trigger).toMatch(/min-inline-size:\s*var\(--space-6\)/);
    expect(trigger).toMatch(/min-block-size:\s*var\(--space-6\)/);
    expect(rule(tip, ".trigger::before")).toMatch(/position:\s*absolute/);
    expect(rule(tip, ".trigger::before")).toMatch(
      /inset:\s*calc\(\(var\(--space-6\) - var\(--touch-min\)\) \/ 2\)/,
    );
    expect(rule(tip, ".trigger:focus-visible")).toMatch(
      /outline:\s*2px solid var\(--color-border-focus\)/,
    );
  });

  it("gives the payroll prose links a 24px box, permanent underline and focus ring", () => {
    for (const [path, selector] of [
      ["features/admin/components/payroll/StagedExtrasNotice.module.css", ".link"],
      ["features/admin/components/payroll/RunsMonthCard.module.css", ".monthLink"],
      ["features/admin/components/payroll/ExtrasPanel.module.css", ".link"],
      ["features/admin/components/payroll/RunsSummaryCard.module.css", ".link"],
    ]) {
      const css = cssModule(path);
      const inline = ruleDeclarations(css, selector);
      expect(inline.display, path).toBe("inline-flex");
      expect(inline["align-items"], path).toBe("center");
      expect(inline["min-height"], path).toBe("var(--space-6)");
      expect(inline["text-decoration"], path).toBe("underline");
      expect(inline["text-underline-offset"], path).toBe("var(--space-1)");

      const focus = ruleDeclarations(css, `${selector}:focus-visible`);
      expect(focus.outline, path).toBe("2px solid var(--color-border-focus)");
      expect(focus["outline-offset"], path).toBe("2px");
    }
  });

  it("gives the skipped-employee link a 44px coarse target and focus ring", () => {
    const css = cssModule("features/admin/components/payroll/RunsSkippedCard.module.css");
    const link = ruleDeclarations(css, ".link");
    expect(link["min-height"]).toBe("var(--space-6)");
    expect(link["text-decoration"]).toBe("underline");
    expect(ruleDeclarations(css, ".link:focus-visible").outline).toBe(
      "2px solid var(--color-border-focus)",
    );
    expect(
      ruleDeclarations(css, ".link", { media: "@media (any-pointer: coarse)" })["min-height"],
    ).toBe("var(--touch-min)");
  });
});

const FOCUS_OUTLINE = "2px solid var(--color-border-focus)";
const COARSE_MEDIA = "@media (any-pointer: coarse)";

describe("Admin touch targets: remaining R2-03 links/buttons", () => {
  it("gives the job-detail crumbs, back link and retry 24px/44px targets with focus rings", () => {
    const css = cssModule("pages/AdminJobDetailPage.module.css");
    for (const selector of [".crumbLink", ".backLink"]) {
      const rule = ruleDeclarations(css, selector);
      expect(rule.display).toBe("inline-flex");
      expect(rule["align-items"]).toBe("center");
      expect(rule["min-height"]).toBe("var(--space-6)");
      expect(rule["text-decoration"]).toBe("underline");
      expect(rule["text-underline-offset"]).toBe("var(--space-1)");
      const focus = ruleDeclarations(css, `${selector}:focus-visible`);
      expect(focus.outline).toBe(FOCUS_OUTLINE);
      expect(focus["outline-offset"]).toBe("2px");
    }
    const retry = ruleDeclarations(css, ".retry");
    expect(retry.display).toBe("inline-flex");
    expect(retry["min-height"]).toBe("var(--space-6)");
    expect(retry["text-decoration"]).toBe("underline");
    const retryFocus = ruleDeclarations(css, ".retry:focus-visible");
    expect(retryFocus.outline).toBe(FOCUS_OUTLINE);
    expect(retryFocus["outline-offset"]).toBe("2px");

    const coarse = ruleDeclarations(css, [".crumbLink", ".backLink", ".retry"], {
      media: COARSE_MEDIA,
    });
    expect(coarse["min-height"]).toBe("var(--touch-min)");
    // The element-qualified rules are gone: the TSX supplies explicit classes.
    expect(css).not.toMatch(/\.crumb\s+a\b/);
    expect(css).not.toMatch(/\.back\s+a\b/);
  });

  it("gives the report history row actions and retry 24px targets with focus rings", () => {
    const css = cssModule("features/admin/ReportHistoryList.module.css");
    const action = ruleDeclarations(css, ".action");
    expect(action.display).toBe("inline-flex");
    expect(action["align-items"]).toBe("center");
    expect(action["min-height"]).toBe("var(--space-6)");
    expect(action["text-decoration"]).toBe("underline");
    const actionFocus = ruleDeclarations(css, ".action:focus-visible");
    expect(actionFocus.outline).toBe(FOCUS_OUTLINE);
    expect(actionFocus["outline-offset"]).toBe("2px");
    expect(ruleDeclarations(css, ".action", { media: COARSE_MEDIA })["min-height"]).toBe(
      "var(--touch-min)",
    );

    const retry = ruleDeclarations(css, ".retry");
    expect(retry.display).toBe("inline-flex");
    expect(retry["min-height"]).toBe("var(--space-6)");
    expect(retry["text-decoration"]).toBe("underline");
    const retryFocus = ruleDeclarations(css, ".retry:focus-visible");
    expect(retryFocus.outline).toBe(FOCUS_OUTLINE);
    expect(retryFocus["outline-offset"]).toBe("2px");
  });

  it("gives the report card link, retry and Download Report button focus rings and targets", () => {
    const css = cssModule("features/admin/ReportExportCard.module.css");
    const link = ruleDeclarations(css, ".link");
    expect(link.display).toBe("inline-flex");
    expect(link["min-height"]).toBe("var(--space-6)");
    expect(link["text-decoration"]).toBe("underline");
    expect(ruleDeclarations(css, ".link:focus-visible").outline).toBe(FOCUS_OUTLINE);

    const retry = ruleDeclarations(css, ".retry");
    expect(retry.display).toBe("inline-flex");
    expect(retry["min-height"]).toBe("var(--space-6)");
    expect(retry["text-decoration"]).toBe("underline");
    expect(ruleDeclarations(css, ".retry:focus-visible").outline).toBe(FOCUS_OUTLINE);

    const button = ruleDeclarations(css, ".button");
    expect(button["min-height"]).toBe("var(--space-6)");
    const buttonFocus = ruleDeclarations(css, ".button:focus-visible");
    expect(buttonFocus.outline).toBe(FOCUS_OUTLINE);
    expect(buttonFocus["outline-offset"]).toBe("2px");
    expect(ruleDeclarations(css, ".button", { media: COARSE_MEDIA })["min-height"]).toBe(
      "var(--touch-min)",
    );
  });

  it("gives the denied banner Dismiss link a 44px coarse target, underline and focus ring", () => {
    const css = cssModule("pages/AdminPage.module.css");
    const link = ruleDeclarations(css, ".deniedLink");
    expect(link.display).toBe("inline-flex");
    expect(link["align-items"]).toBe("center");
    expect(link["min-height"]).toBe("var(--space-6)");
    expect(link["text-decoration"]).toBe("underline");
    expect(link["text-underline-offset"]).toBe("var(--space-1)");
    const focus = ruleDeclarations(css, ".deniedLink:focus-visible");
    expect(focus.outline).toBe(FOCUS_OUTLINE);
    expect(focus["outline-offset"]).toBe("2px");
    expect(ruleDeclarations(css, ".deniedLink", { media: COARSE_MEDIA })["min-height"]).toBe(
      "var(--touch-min)",
    );
  });

  it("gives the employee-profile breadcrumbs 44px coarse targets and focus rings", () => {
    const css = cssModule("pages/AdminEmployeeProfilePage.module.css");
    const crumb = ruleDeclarations(css, ".crumbRoot");
    expect(crumb.display).toBe("inline-flex");
    expect(crumb["align-items"]).toBe("center");
    expect(crumb["min-height"]).toBe("var(--space-6)");
    const focus = ruleDeclarations(css, ".crumbRoot:focus-visible");
    expect(focus.outline).toBe(FOCUS_OUTLINE);
    expect(focus["outline-offset"]).toBe("2px");
    expect(ruleDeclarations(css, ".crumbRoot", { media: COARSE_MEDIA })["min-height"]).toBe(
      "var(--touch-min)",
    );
  });

  it("keeps the import-history file link at 24px desktop, 44px coarse, with an ellipsis and focus ring", () => {
    const css = cssModule("features/admin/employeeImport/ImportHistory.module.css");
    const file = ruleDeclarations(css, ".file");
    expect(file.display).toBe("flex");
    expect(file["align-items"]).toBe("center");
    expect(file["min-width"]).toBe("0");
    expect(file["max-width"]).toBe("100%");
    expect(file["min-height"]).toBe("var(--space-8)");

    const text = ruleDeclarations(css, ".fileText");
    expect(text["min-width"]).toBe("0");
    expect(text.overflow).toBe("hidden");
    expect(text["text-overflow"]).toBe("ellipsis");
    expect(text["white-space"]).toBe("nowrap");

    const desktop = ruleDeclarations(css, ".file", {
      media: "@container (min-width: 900px)",
    });
    expect(desktop["min-height"]).toBe("var(--space-6)");
    expect(desktop.padding).toBe("0");

    expect(ruleDeclarations(css, ".file", { media: COARSE_MEDIA })["min-height"]).toBe(
      "var(--touch-min)",
    );

    const focus = ruleDeclarations(css, [
      ".actionLink:focus-visible",
      ".more:focus-visible",
      ".file:focus-visible",
    ]);
    expect(focus.outline).toBe("2px solid var(--color-border-focus)");
    expect(focus["outline-offset"]).toBe("2px");
  });
});

describe("Admin touch targets: Bundle 4 (leave & settings)", () => {
  it("keeps the leave and settings crumbs, Manage and exception links at 24px", () => {
    for (const path of ["pages/AdminLeavePage.module.css", "pages/AdminSettingsPage.module.css"]) {
      const css = cssOf(path);
      expect(rule(css, ".crumbRoot")).toMatch(/display:\s*inline-flex/);
      expect(rule(css, ".crumbRoot")).toMatch(/min-height:\s*var\(--space-6\)/);
      expect(rule(css, ".crumbRoot:focus-visible")).toMatch(
        /outline:\s*2px solid var\(--color-border-focus\)/,
      );
    }

    const row = cssOf("features/admin/settings/ComponentRow.module.css");
    expect(rule(row, ".manage")).toMatch(/display:\s*inline-flex/);
    expect(rule(row, ".manage")).toMatch(/min-height:\s*var\(--space-6\)/);

    const employee = cssOf("features/admin/settings/EmployeeAppTab.module.css");
    expect(rule(employee, ".exceptionLink")).toMatch(/display:\s*inline-flex/);
    expect(rule(employee, ".exceptionLink")).toMatch(/min-height:\s*var\(--space-6\)/);
  });

  it.each([
    ["components/Switch.module.css", ".track", ".knob"],
    ["components/LeaveTypeEditor.module.css", ".switch", ".switchKnob"],
  ])("gives %s a 44px button box with a drawn track", (path, button, knob) => {
    const css = cssOf(`features/admin/${path}`);
    expect(rule(css, button)).toMatch(/inline-size:\s*var\(--touch-min\)/);
    expect(rule(css, button)).toMatch(/block-size:\s*var\(--touch-min\)/);
    expect(rule(css, `${button}::before`)).toMatch(/content:/);
    expect(rule(css, `${button}::before`)).toMatch(
      /inset-block:\s*calc\(\(var\(--touch-min\) - 22px\) \/ 2\)/,
    );
    expect(rule(css, `${button}[data-on]::before`)).toMatch(/background:\s*var\(--color-primary\)/);
    expect(rule(css, `${button}:focus-visible`)).toMatch(
      /outline:\s*2px solid var\(--color-border-focus\)/,
    );
    expect(rule(css, knob)).toMatch(/position:\s*absolute/);
    expect(rule(css, `${button}[data-on] ${knob}`)).toMatch(/translateX\(18px\)/);
  });
});
