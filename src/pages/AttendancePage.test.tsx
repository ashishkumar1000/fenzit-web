import { describe, expect, it } from "bun:test";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { TRIAL_DAYS } from "../config/trial";
import { ruleDeclarations } from "../testing/cssRules";
import { readCssModule } from "../testing/cssSource";
import { AttendancePage } from "./AttendancePage";

const COMPONENTS = "../features/attendance/components";
const FORCED_COLORS = "@media (forced-colors: active)";

function renderPage() {
  return render(
    <MemoryRouter>
      <AttendancePage />
    </MemoryRouter>,
  );
}

describe("AttendancePage: headings and calls to action", () => {
  it("keeps one h1 and the CTA heading inside main", () => {
    renderPage();

    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("heading", {
        level: 1,
        name: "Attendance and leave, without the register",
      }),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole("heading", { level: 2, name: "See it working for your team" }),
    ).toBeInTheDocument();
  });

  it("keeps the full feature list link named, reachable and pointed at /features", () => {
    renderPage();

    const link = within(screen.getByRole("main")).getByRole("link", {
      name: "See the full feature list",
    });
    expect(link).toHaveAttribute("href", "/features");
  });
});

describe("AttendancePage: full feature list touch target and focus ring", () => {
  const css = readCssModule(import.meta.dir, "AttendancePage.module.css");

  it("gives the CTA link a 44px minimum touch height without shrinking its text", () => {
    const link = ruleDeclarations(css, ".ctaLink");
    expect(link.display).toBe("inline-flex");
    expect(link["align-items"]).toBe("center");
    expect(link["min-height"]).toBe("var(--touch-min)");
    // Inherits the body-sized paragraph text; no smaller override.
    expect(link["font-size"]).toBeUndefined();
    expect(ruleDeclarations(css, ".ctaMore")["font-size"]).toBe("var(--font-size-base)");
  });

  it("keeps the 2px inverse focus-visible ring offset by 2px on the primary CTA panel", () => {
    const focus = ruleDeclarations(css, ".ctaLink:focus-visible");
    expect(focus.outline).toBe("2px solid var(--color-on-primary)");
    expect(focus["outline-offset"]).toBe("2px");
  });

  it("gives the FAQ summary the border-focus ring with a small radius", () => {
    const focus = ruleDeclarations(css, ".faqSummary:focus-visible");
    expect(focus.outline).toBe("2px solid var(--color-border-focus)");
    expect(focus["outline-offset"]).toBe("-2px");
    expect(focus["border-radius"]).toBe("var(--radius-lg)");
  });
});

describe("AttendancePage: FAQ state, trial copy, and art contracts", () => {
  it("opens only the first FAQ item by default", () => {
    const { container } = renderPage();
    const details = [...container.querySelectorAll("details")];

    expect(details).toHaveLength(5);
    expect(details.map((item) => item.hasAttribute("open"))).toEqual([
      true,
      false,
      false,
      false,
      false,
    ]);
  });

  it("renders the TRIAL_DAYS length in the eyebrow and CTA copy", () => {
    renderPage();
    const main = screen.getByRole("main");

    expect(
      within(main).getByText(`${TRIAL_DAYS} days free · DPIIT Recognised Startup`),
    ).toBeInTheDocument();
    expect(main.textContent).toContain(`start with ${TRIAL_DAYS} days free.`);
    expect(main.textContent).toContain("Want the whole picture? See the full feature list.");
    expect(main.querySelectorAll('[role="status"], [role="alert"], [aria-live]')).toHaveLength(0);
  });

  it("hides every inline SVG from assistive tech and keeps text out of illustrations", () => {
    renderPage();
    const main = screen.getByRole("main");
    const svgs = main.querySelectorAll("svg");

    expect(svgs.length).toBeGreaterThan(0);
    for (const svg of svgs) {
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.getAttribute("focusable")).toBe("false");
      expect(svg.querySelector("text")).toBeNull();
    }
  });

  it("keeps forced-colors art mappings, CTA boundaries, and inverse focus outline", () => {
    const read = (file: string) =>
      readCssModule(import.meta.dir, `${COMPONENTS}/${file}.module.css`);

    for (const file of ["AttendanceArt", "AttendanceLeaveArt"]) {
      const forced = ruleDeclarations(read(file), ".art", { media: FORCED_COLORS });
      expect(forced["--art-ink"], file).toBe("CanvasText");
      expect(forced["--art-accent"], file).toBe("Highlight");
    }
    const problem = ruleDeclarations(read("AttendanceProblemArt"), ".art", {
      media: FORCED_COLORS,
    });
    expect(problem["--art-warn"]).toBe("CanvasText");
    expect(problem["--art-warn-tint"]).toBe("Canvas");

    const ctaArt = read("AttendanceCtaArt");
    expect(ruleDeclarations(ctaArt, ".art")["pointer-events"]).toBe("none");
    expect(ruleDeclarations(ctaArt, ".art", { media: FORCED_COLORS }).display).toBe("none");
    const mobileTop = ruleDeclarations(ctaArt, ".mobileTop");
    expect(mobileTop.inset).toBe("0 0 auto 0");

    const page = readCssModule(import.meta.dir, "AttendancePage.module.css");
    expect(ruleDeclarations(page, ".ctaPanel", { media: FORCED_COLORS })["border-color"]).toBe(
      "CanvasText",
    );
    expect(ruleDeclarations(page, ".ctaStores", { media: FORCED_COLORS }).border).toBe(
      "1px solid CanvasText",
    );
    expect(
      ruleDeclarations(page, ".ctaLink:focus-visible", { media: FORCED_COLORS })["outline-color"],
    ).toBe("Highlight");
  });
});
