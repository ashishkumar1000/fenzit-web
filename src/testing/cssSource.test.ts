import { describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  canonicalCss,
  classTokens,
  cssBlock,
  cssRuleSelectors,
  declarations,
  hasRawColour,
  mediaBlock,
  readCssModule,
  splitSelectorList,
  stripCssComments,
} from "./cssSource";

describe("stripCssComments", () => {
  it("removes single-line and multi-line comments", () => {
    const css = `/* top\n * multi-line\n */\n.a { color: red; /* inline\n comment */ }`;

    expect(stripCssComments(css)).toBe("\n.a { color: red;  }");
  });

  it("keeps comment markers inside quoted strings", () => {
    const css = `.a::before { content: "/* not a comment */"; }`;

    expect(stripCssComments(css)).toBe(css);
  });

  it("removes commented-out braces and declarations", () => {
    const css = `.a { /* .b { color: red; } */ color: blue; }`;

    expect(stripCssComments(css)).toBe(".a {  color: blue; }");
  });

  it("throws a clear error for an unclosed comment", () => {
    expect(() => stripCssComments(".a { /* never closed")).toThrow(/Unclosed CSS comment/);
  });
});

describe("cssBlock", () => {
  it("returns the contents of a block found by literal selector", () => {
    const css = `.a { color: red; }\n.b { color: blue; }`;

    expect(cssBlock(css, ".b").trim()).toBe("color: blue;");
  });

  it("accepts a selector marker that already includes the opening brace", () => {
    const css = `.a { color: red; }`;

    expect(cssBlock(css, ".a {").trim()).toBe("color: red;");
  });

  it("finds a block by regular expression marker", () => {
    const css = `.navLink { color: red; }\n.navLink:focus-visible { outline: 2px solid blue; }`;

    expect(cssBlock(css, /\.navLink:focus-visible\s*\{/).trim()).toBe("outline: 2px solid blue;");
  });

  it("strips comments before matching so commented-out rules are ignored", () => {
    const css = `/* .target { color: red; } */\n.target { color: blue; }`;

    expect(cssBlock(css, ".target").trim()).toBe("color: blue;");
  });

  it("keeps nested at-rule blocks balanced", () => {
    const css = `@media (min-width: 768px) {
  .cardLogo { --lockup-w: 156px; }
  .detail { text-wrap: balance; }
}`;
    const media = cssBlock(css, /@media \(min-width: 768px\)\s*\{/);

    expect(media).toContain(".cardLogo { --lockup-w: 156px; }");
    expect(media).toContain(".detail { text-wrap: balance; }");
    expect(cssBlock(media, ".detail").trim()).toBe("text-wrap: balance;");
  });

  it("ignores braces inside comments when balancing a block", () => {
    const css = `.a { /* } */ color: red; } .b { color: blue; }`;

    expect(cssBlock(css, ".a").trim()).toBe("color: red;");
    expect(cssBlock(css, ".b").trim()).toBe("color: blue;");
  });

  it("ignores braces inside quoted strings when balancing a block", () => {
    const css = `.a::before { content: "}"; color: red; } .b { color: blue; }`;

    expect(cssBlock(css, ".a::before").trim()).toBe('content: "}"; color: red;');
  });

  it("does not mutate the caller's global regex state", () => {
    const css = `.a { color: red; } .a { color: blue; }`;
    const marker = /\.a\s*\{/g;

    expect(cssBlock(css, marker).trim()).toBe("color: red;");
    expect(cssBlock(css, marker).trim()).toBe("color: red;");
  });

  it("throws a clear error when the marker is missing or only in a comment", () => {
    const css = `/* .ghost { color: red; } */ .real { color: blue; }`;

    expect(() => cssBlock(css, ".ghost")).toThrow(/Missing CSS rule: \.ghost/);
    expect(() => cssBlock(css, /\.missing\s*\{/)).toThrow(/Missing CSS rule: \/\\\.missing/);
  });

  it("throws a clear error for an unclosed block", () => {
    expect(() => cssBlock(".a { color: red;", ".a")).toThrow(/Unclosed CSS block: \.a/);
    expect(() => cssBlock(".a { color: red;", /\.a\s*\{/)).toThrow(/Unclosed CSS block/);
  });

  it("rejects an empty literal marker", () => {
    expect(() => cssBlock(".a { color: red; }", "   ")).toThrow(/empty selector marker/);
  });
});

describe("cssRuleSelectors", () => {
  it("lists style-rule selectors in order and expands comma lists", () => {
    const css = `.a, .b { color: red; } .c { color: blue; }`;

    expect(cssRuleSelectors(css)).toEqual([".a", ".b", ".c"]);
  });

  it("excludes at-rule preludes but includes selectors nested inside conditional at-rules", () => {
    const css = `@import url("x.css");
@media (min-width: 768px) {
  .cardLogo { --lockup-w: 156px; }
  @supports (display: grid) {
    .detail { text-wrap: balance; }
  }
}
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
@font-face { font-family: X; src: url(x.woff2); }`;

    expect(cssRuleSelectors(css)).toEqual([".cardLogo", ".detail"]);
  });

  it("does not split commas inside functional pseudo-classes or ignore comments", () => {
    const css = `/* .ghost { color: red; } */
:is(.a, .b) > .c { color: blue; }
.name[data-label="a,b"] { color: green; }`;

    expect(cssRuleSelectors(css)).toEqual([":is(.a, .b) > .c", '.name[data-label="a,b"]']);
  });

  it("returns an empty list for declaration-only CSS", () => {
    expect(cssRuleSelectors("color: red; background: blue;")).toEqual([]);
  });
});

describe("hasRawColour", () => {
  it("detects hex colours in three and six digit forms", () => {
    expect(hasRawColour(".a { color: #fff; }")).toBe(true);
    expect(hasRawColour(".a { color: #1a2b3c; }")).toBe(true);
    expect(hasRawColour(".a { border-color: #ABCDEF; }")).toBe(true);
    expect(hasRawColour(".a { outline-color: #fff8; }")).toBe(true);
    expect(hasRawColour("color: #000000;")).toBe(true);
  });

  it("detects rgb(), rgba() and hsl() colours with optional spacing", () => {
    expect(hasRawColour(".a { color: rgb(0, 0, 0); }")).toBe(true);
    expect(hasRawColour(".a { background: rgba(0, 0, 0, 0.5); }")).toBe(true);
    expect(hasRawColour(".a { color: HSL(120 50% 50%); }")).toBe(true);
    expect(hasRawColour(".a { box-shadow: 0 0 0 1px rgb (0 0 0 / 0.1); }")).toBe(true);
  });

  it("ignores colours that only appear in comments", () => {
    const css = `/* color: #fff; background: rgb(0, 0, 0); */
.a { color: var(--color-text); }`;

    expect(hasRawColour(css)).toBe(false);
  });

  it("ignores token and named colour declarations", () => {
    const css = `.a { color: var(--color-text-strong); border-color: transparent; outline-color: currentColor; }`;

    expect(hasRawColour(css)).toBe(false);
  });

  it("does not treat hex-like id selectors as raw colours", () => {
    const css = `#fade { color: var(--color-text); } #abc { background: none; }`;

    expect(hasRawColour(css)).toBe(false);
  });
});

describe("declarations", () => {
  it("splits declarations, trims whitespace and drops empty entries", () => {
    const block = `  color: red;  display: block ;
    padding: 0;  `;

    expect(declarations(block)).toEqual(["color: red", "display: block", "padding: 0"]);
  });

  it("keeps a final declaration without a trailing semicolon", () => {
    expect(declarations("min-height: var(--touch-min); outline: none")).toEqual([
      "min-height: var(--touch-min)",
      "outline: none",
    ]);
  });

  it("strips comments and keeps semicolons inside strings or parentheses", () => {
    const block = `content: "a;b"; /* note; here */
background: url("data:image/svg+xml;utf8,x"); var(--x, calc(1px + 2px));`;

    expect(declarations(block)).toEqual([
      'content: "a;b"',
      'background: url("data:image/svg+xml;utf8,x")',
      "var(--x, calc(1px + 2px))",
    ]);
  });

  it("skips nested at-rule blocks and returns only direct declarations", () => {
    const block = `position: relative;
@media (min-width: 768px) {
  position: sticky;
  inset: 0;
}
overflow-x: auto;`;

    expect(declarations(block)).toEqual(["position: relative", "overflow-x: auto"]);
  });

  it("returns an empty array for an empty or comment-only block", () => {
    expect(declarations("   ")).toEqual([]);
    expect(declarations("/* nothing here */")).toEqual([]);
  });
});

describe("readCssModule", () => {
  it("reads a co-located stylesheet with comments stripped", () => {
    const dir = mkdtempSync(join(tmpdir(), "css-source-"));
    try {
      writeFileSync(
        join(dir, "sample.module.css"),
        "/* .ghost { color: red; } */\n.real { color: blue; }",
      );
      expect(readCssModule(dir, "sample.module.css")).toBe("\n.real { color: blue; }");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("classTokens", () => {
  it("splits className into exact tokens and drops empty spacing", () => {
    const element = document.createElement("div");
    element.className = "  alpha\tbeta  gamma ";
    expect(classTokens(element)).toEqual(["alpha", "beta", "gamma"]);
    element.className = "   ";
    expect(classTokens(element)).toEqual([]);
  });
});

describe("canonicalCss", () => {
  it("collapses whitespace and normalizes comma spacing outside quoted strings", () => {
    expect(canonicalCss("  .a   >   .b ,  .c  ")).toBe(".a > .b, .c");
    expect(canonicalCss("minmax(0,1fr)   auto")).toBe("minmax(0, 1fr) auto");
    expect(canonicalCss('.name[data-label="a,b"]')).toBe('.name[data-label="a,b"]');
    expect(canonicalCss('content: "a  b"')).toBe('content: "a  b"');
  });
});

describe("splitSelectorList", () => {
  it("splits top-level commas only and canonicalizes each selector", () => {
    expect(splitSelectorList('.a , .b:is(.c, .d), .name[data-label="a,b"]')).toEqual([
      ".a",
      ".b:is(.c, .d)",
      '.name[data-label="a,b"]',
    ]);
  });
});

describe("mediaBlock", () => {
  const css = `.base { color: red; }
@media (min-width: 768px) {
  .first { color: blue; }
  .second { color: green; }
}
@media (min-width: 1024px) {
  .second { color: black; }
}`;

  it("returns the whole media body even when another rule comes first", () => {
    const wide = mediaBlock(css, 768);
    expect(cssBlock(wide, ".first").trim()).toBe("color: blue;");
    expect(cssBlock(wide, ".second").trim()).toBe("color: green;");
    expect(mediaBlock(css, 1024)).toContain(".second { color: black; }");
  });

  it("matches the whole media prelude regardless of whitespace", () => {
    const compact = `@media(min-width:768px) { .a { color: blue; } }`;
    expect(mediaBlock(compact, 768)).toContain(".a { color: blue; }");
  });

  it("ignores commented-out media blocks and braces in strings", () => {
    const source = `/* @media (min-width: 768px) { .ghost { color: red; } } */
@media (min-width: 768px) {
  .quote::before { content: "}"; }
  .real { color: blue; }
}`;
    const wide = mediaBlock(source, 768);
    expect(cssBlock(wide, ".real").trim()).toBe("color: blue;");
    expect(() => cssBlock(wide, ".ghost")).toThrow(/Missing CSS rule/);
  });

  it("throws a clear error when the exact media block is missing", () => {
    expect(() => mediaBlock(css, 600)).toThrow(/Missing CSS media block: \(min-width: 600px\)/);
    expect(() =>
      mediaBlock(
        "@media (min-width: 768px) and (prefers-reduced-motion: reduce) { .a { color: red; } }",
        768,
      ),
    ).toThrow(/Missing CSS media block/);
  });
});
