// Shared guard for the public focus-ring contract: public/non-admin stylesheets
// draw focus with the 2px `--color-border-focus` outline (or the inverse
// `--color-on-primary` outline on a primary surface), never the pale
// `--color-ring-focus` tint. Admin stylesheets may still use the tint where
// listed below. Parsing is comment-stripped and selector-list aware so
// declaration order or selector grouping cannot hide a regression.
import { describe, expect, it } from "bun:test";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { ruleDeclarations } from "../testing/cssRules";
import { readCssModule } from "../testing/cssSource";

const SRC_ROOT = join(import.meta.dir, "..");
const RING_TOKEN = "--color-ring-focus";
const FOCUS_OUTLINE = "2px solid var(--color-border-focus)";
const INVERSE_FOCUS_OUTLINE = "2px solid var(--color-on-primary)";
const FOCUS_OFFSET = "2px";

function readCss(relativePath: string): string {
  return readCssModule(SRC_ROOT, relativePath);
}

function cssFilesUnder(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...cssFilesUnder(full));
    else if (entry.name.endsWith(".css")) {
      files.push(relative(SRC_ROOT, full).split(sep).join("/"));
    }
  }
  return files.sort();
}

function isAdminStylesheet(relativePath: string): boolean {
  return (
    relativePath.startsWith("features/admin/") || /^pages\/Admin[^/]*\.css$/.test(relativePath)
  );
}

const PUBLIC_FOCUS_MODULES: string[] = [
  "components/ui/DpiitBadge.module.css",
  "features/landing/components/Header.module.css",
  "features/landing/components/HeaderMenu.module.css",
  "features/landing/components/Features.module.css",
  "features/use-case/components/UseCasePage.module.css",
  "features/landing/components/ContactForms.module.css",
  "pages/AttendancePage.module.css",
  "features/features-page/components/FeaturesCta.module.css",
];

// Current admin stylesheets that use the tint. Kept for documentation and to
// make sure the allowlist is not stale.
const ADMIN_RING_ALLOWLIST: string[] = [];

describe("shared focus-ring token guard", () => {
  it.each(PUBLIC_FOCUS_MODULES)("keeps --color-ring-focus out of %s", (relativePath) => {
    const css = readCss(relativePath);
    expect(css.includes(RING_TOKEN)).toBe(false);
  });

  it("keeps --color-ring-focus out of every public and non-admin stylesheet", () => {
    const nonAdminFiles = cssFilesUnder(SRC_ROOT).filter(
      (relativePath) => relativePath !== "styles/tokens.css" && !isAdminStylesheet(relativePath),
    );
    // Sanity check the walker covers the app stylesheets, not an empty list.
    expect(nonAdminFiles).toContain("components/ui/SkipLink.module.css");
    expect(nonAdminFiles).toContain("pages/HomePage.module.css");

    const offenders = nonAdminFiles.filter((relativePath) =>
      readCss(relativePath).includes(RING_TOKEN),
    );
    expect(offenders).toEqual([]);
  });

  it("allows --color-ring-focus only in admin stylesheets", () => {
    const ringFiles = cssFilesUnder(SRC_ROOT).filter(
      (relativePath) =>
        relativePath !== "styles/tokens.css" && readCss(relativePath).includes(RING_TOKEN),
    );
    const nonAdmin = ringFiles.filter((relativePath) => !isAdminStylesheet(relativePath));
    expect(nonAdmin).toEqual([]);
  });

  it("keeps --color-ring-focus out of every admin stylesheet outside the allowlist", () => {
    const adminFiles = cssFilesUnder(SRC_ROOT).filter(
      (relativePath) => relativePath !== "styles/tokens.css" && isAdminStylesheet(relativePath),
    );
    expect(adminFiles.length).toBeGreaterThan(0);
    const offenders = adminFiles.filter(
      (relativePath) =>
        !ADMIN_RING_ALLOWLIST.includes(relativePath) && readCss(relativePath).includes(RING_TOKEN),
    );
    expect(offenders).toEqual([]);
  });

  it("documents each allowlisted admin stylesheet that uses the soft ring token", () => {
    const allFiles = new Set(cssFilesUnder(SRC_ROOT));
    for (const relativePath of ADMIN_RING_ALLOWLIST) {
      expect(isAdminStylesheet(relativePath), `${relativePath} is admin`).toBe(true);
      expect(allFiles.has(relativePath), `${relativePath} exists`).toBe(true);
      expect(
        readCss(relativePath).includes(RING_TOKEN),
        `${relativePath} still uses ${RING_TOKEN}`,
      ).toBe(true);
    }
  });
});

const FOCUS_TARGETS: Array<{
  file: string;
  selectorLists: string[][];
  offset?: string;
}> = [
  {
    file: "components/ui/DpiitBadge.module.css",
    selectorLists: [[".link:focus-visible", ".verify:focus-visible"]],
  },
  {
    file: "features/landing/components/Header.module.css",
    selectorLists: [
      [
        ".logo:focus-visible",
        ".navLink:focus-visible",
        ".loginLink:focus-visible",
        ".menuButton:focus-visible",
      ],
    ],
  },
  {
    file: "features/landing/components/HeaderMenu.module.css",
    selectorLists: [[".sheetLink:focus-visible"]],
  },
  {
    file: "features/landing/components/Features.module.css",
    selectorLists: [[".more:focus-visible"]],
  },
  {
    file: "features/use-case/components/UseCasePage.module.css",
    selectorLists: [[".siblingLink:focus-visible"], [".faqSummary:focus-visible"]],
  },
  {
    file: "pages/AttendancePage.module.css",
    selectorLists: [[".faqSummary:focus-visible"]],
    offset: "-2px",
  },
];

describe("public focus-ring outline contract", () => {
  it.each(FOCUS_TARGETS)(
    "$file draws the passing 2px focus ring on its target controls",
    ({ file, selectorLists, offset = FOCUS_OFFSET }) => {
      const css = readCss(file);
      for (const selectors of selectorLists) {
        const rule = ruleDeclarations(css, selectors);
        const label = selectors.join(", ");
        expect(rule.outline, `${file} ${label} outline`).toBe(FOCUS_OUTLINE);
        expect(rule["outline-offset"], `${file} ${label} outline-offset`).toBe(offset);
      }
    },
  );

  it("gives AttendancePage's CTA link the inverse on-primary ring on the primary panel", () => {
    const css = readCss("pages/AttendancePage.module.css");
    const rule = ruleDeclarations(css, ".ctaLink:focus-visible");
    expect(rule.outline).toBe(INVERSE_FOCUS_OUTLINE);
    expect(rule["outline-offset"]).toBe(FOCUS_OFFSET);
    expect(css).not.toContain(RING_TOKEN);
  });

  it("gives FeaturesPage's CTA links the inverse on-primary ring on the primary panel", () => {
    const css = readCss("features/features-page/components/FeaturesCta.module.css");
    const rule = ruleDeclarations(css, ".link:focus-visible");
    expect(rule.outline).toBe(INVERSE_FOCUS_OUTLINE);
    expect(rule["outline-offset"]).toBe(FOCUS_OFFSET);
    expect(css).not.toContain(RING_TOKEN);
  });
});

describe("ContactForms focus-ring contract", () => {
  const file = "features/landing/components/ContactForms.module.css";

  it("puts the 2px border-focus outline on the shared phone box", () => {
    const css = readCss(file);
    const rule = ruleDeclarations(css, ".phoneBox:focus-within");
    expect(rule["border-color"]).toBe("var(--color-border-focus)");
    expect(rule.outline).toBe(FOCUS_OUTLINE);
    expect(rule["outline-offset"]).toBe(FOCUS_OFFSET);
  });

  it("removes the inner input ring and keeps the filled-card override free of outlines", () => {
    const css = readCss(file);
    expect(ruleDeclarations(css, ".numberInput:focus-visible").outline).toBe("none");

    const cardOverride = ruleDeclarations(css, [
      ".cardForm .input",
      ".cardForm .textarea",
      ".cardForm .phoneBox",
    ]);
    expect(cardOverride.background).toBe("var(--color-surface-sunken)");
    expect(cardOverride["border-color"]).toBe("transparent");
    const outlineDeclarations = Object.keys(cardOverride).filter((property) =>
      property.startsWith("outline"),
    );
    expect(outlineDeclarations).toEqual([]);
  });
});
