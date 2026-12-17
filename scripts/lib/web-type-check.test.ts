import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkWebType } from "./web-type-check";

const TOKENS_CSS = `:root {
  --font-size-xs: 0.75rem;
  --font-size-base: 1rem;
  --font-weight-regular: 400;
  --font-weight-bold: 700;
  --font-weight-extra: 800;
  --leading-normal: 1.5;
  --leading-display: 1.1;
  --tracking-normal: 0;
  --tracking-caps: 0.06em;
}
`;

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "check-web-type-"));
  write("src/styles/tokens.css", TOKENS_CSS);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Writes a file under the temp repo root, creating parent folders. */
function write(relativePath: string, text: string): void {
  const path = join(root, relativePath);
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
}

function run(files?: string[]): string[] {
  return checkWebType({ root, files });
}

describe("checkWebType", () => {
  it("passes tokenized typography, token spacing, allowed keywords, and ≤2px optical offsets", () => {
    write(
      "src/a.module.css",
      `.root {
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
  line-height: var(--leading-normal);
  letter-spacing: var(--tracking-caps);
  font-size: inherit;
  font-weight: inherit;
  line-height: normal;
  letter-spacing: inherit;
  padding: 1px var(--space-2);
  margin-inline: 2px;
  gap: var(--space-3);
  margin-top: calc(-1 * (var(--space-6) + 10px));
  padding-block: auto;
  inset: 50%;
  padding-left: env(safe-area-inset-left);
}
`,
    );

    expect(run(["src/a.module.css"])).toEqual([]);
  });

  it.each([
    ["font-size: 16px", "font-size must be a --font-size-* token"],
    ["font-weight: 600", "font-weight must be a --font-weight-* token"],
    ["line-height: 1.5", "line-height must be a --leading-* token"],
    ["letter-spacing: -0.01em", "letter-spacing must be a --tracking-* token"],
  ])("rejects raw typography declaration %s", (declaration, message) => {
    write("src/a.module.css", `.root {\n  ${declaration};\n}\n`);

    const problems = run(["src/a.module.css"]);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("src/a.module.css:2:");
    expect(problems[0]).toContain(message);
  });

  it("rejects an undefined type token", () => {
    write("src/a.module.css", ".root {\n  font-size: var(--font-size-huge);\n}\n");

    const problems = run(["src/a.module.css"]);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("undefined type token --font-size-huge");
  });

  it("rejects the retired 11px 2xs token", () => {
    write("src/a.module.css", ".root {\n  font-size: var(--font-size-2xs);\n}\n");

    const problems = run(["src/a.module.css"]);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("--font-size-2xs (11px) is retired on web");
  });

  it("rejects the retired 800 weight token even though the shared theme still defines it", () => {
    write("src/a.module.css", ".root {\n  font-weight: var(--font-weight-extra);\n}\n");

    const problems = run(["src/a.module.css"]);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("font-weight-extra (800) is retired on web");
  });

  it("rejects raw spacing above 2px in shorthands, longhands, and logical properties", () => {
    write(
      "src/a.module.css",
      `.root {
  padding: 4px var(--space-3);
  margin-block-start: -3px;
  padding-inline-start: 3px;
  gap: 8px;
  margin: 1px 4px;
}
`,
    );

    const problems = run(["src/a.module.css"]);

    expect(problems).toHaveLength(5);
    for (const problem of problems) {
      expect(problem).toContain("use a --space-* token");
    }
    expect(problems.map((problem) => problem.split(":")[1])).toEqual(["2", "3", "4", "5", "6"]);
  });

  it("ignores declarations inside block comments and keeps the real line numbers", () => {
    write(
      "src/a.module.css",
      `/* example
  font-size: 99px;
  padding: 40px;
*/
.root {
  padding: 8px;
}
`,
    );

    const problems = run(["src/a.module.css"]);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("src/a.module.css:6: padding: 8px");
  });

  it("reports every problem across multiple files, not only the first", () => {
    write("src/a.module.css", ".root {\n  padding: 4px;\n}\n");
    write("src/b.module.css", ".root {\n  font-size: 14px;\n  gap: 12px;\n}\n");

    const problems = run(["src/a.module.css", join(root, "src/b.module.css")]);

    expect(problems).toHaveLength(3);
    expect(problems.filter((p) => p.startsWith("src/a.module.css:"))).toHaveLength(1);
    expect(problems.filter((p) => p.startsWith("src/b.module.css:"))).toHaveLength(2);
  });

  it("scans every CSS Module under src by default", () => {
    write("src/pages/clean.module.css", ".root {\n  padding: var(--space-2);\n}\n");
    write("src/pages/nested/bad.module.css", ".root {\n  margin-top: 6px;\n}\n");

    const problems = run();

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("src/pages/nested/bad.module.css:2:");
  });
});
