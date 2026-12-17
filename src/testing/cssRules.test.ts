import { describe, expect, it } from "bun:test";
import { cssRules, declarationMap, hasMedia, ruleDeclarations } from "./cssRules";

describe("declarationMap", () => {
  it("returns a lowercased property map tolerant of whitespace and missing semicolons", () => {
    const block = `COLOR: blue;
      grid-template-columns:
        minmax(0,1fr)
        auto;
      --Custom-Token: Left`;
    expect(declarationMap(block)).toEqual({
      color: "blue",
      "grid-template-columns": "minmax(0, 1fr) auto",
      "--Custom-Token": "Left",
    });
  });

  it("skips comments, malformed entries and keeps colons inside values", () => {
    const block = `/* outline: 2px solid red; */
      background: url("data:image/svg+xml;utf8,x");
      not-a-declaration;
      content: "a;b"`;
    expect(declarationMap(block)).toEqual({
      background: 'url("data:image/svg+xml;utf8,x")',
      content: '"a;b"',
    });
  });
});

describe("cssRules", () => {
  it("lists top-level and nested rules with media context and skips non-container at-rules", () => {
    const css = `@import url("x.css");
@property --fade { syntax: "<length>"; inherits: false; }
.keyframes { color: red; }
@media (min-width: 768px) {
  .wide { display: grid; }
  @supports (display: grid) {
    .nested { gap: 1rem; }
  }
}
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }`;

    const rules = cssRules(css);
    expect(rules.map((rule) => [rule.selectors, rule.media])).toEqual([
      [[".keyframes"], null],
      [[".wide"], "@media (min-width: 768px)"],
      [[".nested"], "@media (min-width: 768px) @supports (display: grid)"],
    ]);
    expect(rules[1].declarations).toEqual({ display: "grid" });
  });

  it("expands selector lists order-independently and ignores comments and quoted braces", () => {
    const css = `/* .ghost { color: red; } */
.quote::before { content: "}"; color: blue; }
.a ,
.b { color: green; }`;

    const rules = cssRules(css);
    expect(rules.map((rule) => rule.selectors)).toEqual([[".quote::before"], [".a", ".b"]]);
    expect(rules[0].declarations).toEqual({ content: '"}"', color: "blue" });
  });
});

describe("hasMedia", () => {
  it("matches exact conditional preludes regardless of whitespace", () => {
    const css = `@media (min-width: 768px) { .a { color: red; } }
@media (max-width: 560px) { .b { color: blue; } }`;

    expect(hasMedia(css, "@media (min-width: 768px)")).toBe(true);
    expect(hasMedia(css, "@media  (min-width:  768px)")).toBe(true);
    expect(hasMedia(css, "@media (min-width: 1024px)")).toBe(false);
  });
});

describe("ruleDeclarations", () => {
  it("matches selector lists order-independently as an exact set", () => {
    const css = `.a, .b { color: red; }
.wrap .actions .demoCta { color: purple; }
.actions .demoCta { padding-inline: var(--space-3); }`;

    expect(ruleDeclarations(css, ".a, .b").color).toBe("red");
    expect(ruleDeclarations(css, [".b", ".a"]).color).toBe("red");
    expect(() => ruleDeclarations(css, ".a")).toThrow(/expected exactly one CSS rule for \.a/);
    expect(ruleDeclarations(css, ".actions .demoCta")["padding-inline"]).toBe("var(--space-3)");
    expect(ruleDeclarations(css, ".actions .demoCta").color).toBeUndefined();
  });

  it("does not match a suffix of another selector", () => {
    const css = `.cardActive { color: green; }
.card { color: blue; }`;

    expect(ruleDeclarations(css, ".card").color).toBe("blue");
    expect(ruleDeclarations(css, ".cardActive").color).toBe("green");
  });

  it("strips comments and ignores commented-out rules", () => {
    const css = `/* .target { color: red; } */
.target {
  /* outline: 2px solid red; */
  color: blue;
}`;
    expect(ruleDeclarations(css, ".target")).toEqual({ color: "blue" });
  });

  it("searches only top-level rules by default and an exact media block when asked", () => {
    const css = `@media (min-width: 768px) {
  .labels { display: grid; }
}
.labels { display: flex; }`;

    expect(ruleDeclarations(css, ".labels").display).toBe("flex");
    expect(ruleDeclarations(css, ".labels", { media: "@media (min-width: 768px)" }).display).toBe(
      "grid",
    );
    expect(() => ruleDeclarations(css, ".labels", { media: "@media (min-width: 1024px)" })).toThrow(
      /expected exactly one CSS rule for \.labels/,
    );
  });

  it("rejects missing, ambiguous and empty selectors", () => {
    expect(() => ruleDeclarations(".a { color: red; }", ".ghost")).toThrow(
      /expected exactly one CSS rule for \.ghost/,
    );
    expect(() => ruleDeclarations(".a { color: red; } .a { color: blue; }", ".a")).toThrow(
      /expected exactly one CSS rule for \.a/,
    );
    expect(() => ruleDeclarations(".a { color: red; }", "  ")).toThrow(
      /expected exactly one CSS rule for \(empty\)/,
    );
  });

  it("ignores nested at-rules inside a rule body", () => {
    const css = `.target { color: blue; @media (min-width: 768px) { color: red; } }`;
    expect(ruleDeclarations(css, ".target")).toEqual({ color: "blue" });
  });
});
