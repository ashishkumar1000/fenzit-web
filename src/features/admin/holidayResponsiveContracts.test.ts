import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";

/**
 * Static contract guards for the live QA responsive/a11y/print fixes. happy-dom
 * has no layout engine, so these pin the CSS rules that prevent the observed
 * blowouts/clipping; real 320/360/768/1280 + print PDF checks stay a live gate.
 */

const SRC = join(import.meta.dir, "..", "..");
const css = (path: string): string => readFileSync(join(SRC, path), "utf8");

describe("Holiday layout and print contracts", () => {
  it("wraps the calendar past list, inspector text and schedule cells instead of overflowing", () => {
    const calendar = css("pages/AdminHolidaysPage.module.css");
    expect(calendar).toMatch(/\.pastRow\s*\{[^}]*min-width:\s*0[^}]*overflow-wrap:\s*anywhere/);
    expect(calendar).toMatch(/\.bannerName\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(calendar).toMatch(/\.weekendName\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(calendar).toMatch(
      /\.calGrid\s*\{[^}]*grid-template-columns:\s*repeat\(7,\s*minmax\(88px,\s*1fr\)\)/,
    );

    const inspector = css("features/admin/components/HolidayInspectorSidebar.module.css");
    expect(inspector).toMatch(/\.sidebar\s*\{[^}]*overflow-x:\s*hidden/);
    expect(inspector).toMatch(/\.dateTitle\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(inspector).toMatch(/\.holidayDot\s*\{[^}]*overflow-wrap:\s*anywhere/);

    const schedule = css("pages/HolidaysSchedulePage.module.css");
    expect(schedule).toMatch(/\.table\s*\{[^}]*table-layout:\s*fixed/);
    expect(schedule).toMatch(/\.nameStrong\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(schedule).toMatch(/\.chip\s*\{[^}]*white-space:\s*normal/);
  });

  it("gives key controls 44px targets and the dropzone a visible focus ring", () => {
    const calendar = css("pages/AdminHolidaysPage.module.css");
    for (const selector of [".addTop", ".yearChip", ".navButton", ".linkish"]) {
      expect(calendar).toMatch(
        new RegExp(
          `${selector.replace(".", "\\.")}\\s*\\{[^}]*min-height:\\s*var\\(--touch-min\\)`,
        ),
      );
    }
    const schedule = css("pages/HolidaysSchedulePage.module.css");
    for (const selector of [".ghostButton", ".primaryButton", ".pill", ".editBtn"]) {
      expect(schedule).toMatch(
        new RegExp(
          `${selector.replace(".", "\\.")}\\s*\\{[^}]*min-height:\\s*var\\(--touch-min\\)`,
        ),
      );
    }
    expect(schedule).toMatch(/\.pill\s*\{[^}]*min-width:\s*var\(--touch-min\)/);
    const inspector = css("features/admin/components/HolidayInspectorSidebar.module.css");
    for (const selector of [".editDate", ".close", ".deleteButton", ".primaryButton"]) {
      expect(inspector).toMatch(
        new RegExp(
          `${selector.replace(".", "\\.")}\\s*\\{[^}]*min-height:\\s*var\\(--touch-min\\)`,
        ),
      );
    }
    const upload = css("pages/AdminHolidayUploadPage.module.css");
    expect(upload).toMatch(/\.dropzone:focus-within\s*\{[^}]*outline:\s*2px solid/);
    expect(upload).toMatch(/\.dropzone\s*\{[^}]*position:\s*relative/);
    expect(upload).toMatch(/\.stepButton\s*\{[^}]*min-height:\s*var\(--touch-min\)/);
    expect(upload).toMatch(/\.doneLink\s*\{[^}]*min-height:\s*var\(--touch-min\)/);
    expect(upload).toMatch(/\.againButton\s*\{[^}]*min-height:\s*var\(--touch-min\)/);
    expect(upload).toMatch(/\.modalGhost\s*\{[^}]*min-height:\s*var\(--touch-min\)/);
    expect(upload).toMatch(/\.modalPrimary\s*\{[^}]*min-height:\s*var\(--touch-min\)/);
  });

  it("ships print rules that hide shell chrome/actions and unclip the schedule table", () => {
    const shell = css("pages/AdminPage.module.css");
    expect(shell).toMatch(
      /@media print\s*\{[\s\S]*?\.skipLink,\s*\.sidebar\s*\{[^}]*display:\s*none/,
    );
    expect(css("features/admin/components/Tabs.module.css")).toMatch(
      /@media print\s*\{[\s\S]*?\.bar\s*\{[^}]*display:\s*none/,
    );
    const calendar = css("pages/AdminHolidaysPage.module.css");
    expect(calendar).toMatch(/@media print\s*\{[\s\S]*?\.headActions[\s\S]*?display:\s*none/);
    expect(calendar).toMatch(/@media print\s*\{[\s\S]*?\.calGrid\s*\{[^}]*overflow:\s*visible/);
    const schedule = css("pages/HolidaysSchedulePage.module.css");
    expect(schedule).toMatch(/@media print\s*\{[\s\S]*?\.filters\s*\{[^}]*display:\s*none/);
    expect(schedule).toMatch(/@media print\s*\{[\s\S]*?\.tableWrap\s*\{[^}]*overflow:\s*visible/);
    expect(schedule).toMatch(
      /@media print\s*\{[\s\S]*?\.table th:nth-child\(6\)[\s\S]*?display:\s*none/,
    );
    expect(css("features/admin/components/HolidayInspectorSidebar.module.css")).toMatch(
      /@media print\s*\{[\s\S]*?\.sidebar\[open\]\s*\{[^}]*display:\s*none/,
    );
    expect(css("features/admin/components/HolidayModal.module.css")).toMatch(
      /@media print\s*\{[\s\S]*?\.dialog\[open\]\s*\{[^}]*display:\s*none/,
    );
  });

  it("defines forced-colors outlines for selected states and modal overscroll containment", () => {
    expect(css("pages/AdminHolidaysPage.module.css")).toMatch(
      /@media \(forced-colors:\s*active\)\s*\{[\s\S]*?\.yearChip\[data-active="true"\][\s\S]*?Highlight/,
    );
    expect(css("pages/HolidaysSchedulePage.module.css")).toMatch(
      /@media \(forced-colors:\s*active\)\s*\{[\s\S]*?\.pill\[data-on="true"\][\s\S]*?Highlight/,
    );
    expect(css("features/admin/components/HolidayModal.module.css")).toMatch(
      /\.dialog:modal\s*\{[^}]*overscroll-behavior:\s*contain/,
    );
    expect(css("features/admin/components/HolidayModal.module.css")).toMatch(
      /\.dialog::backdrop\s*\{[^}]*overscroll-behavior:\s*contain/,
    );
    expect(css("features/admin/components/HolidayInspectorSidebar.module.css")).toMatch(
      /\.sidebar:modal\s*\{[^}]*overscroll-behavior:\s*contain/,
    );
  });
});
