import { describe, expect, it } from "bun:test";
import { ruleDeclarations } from "../../../testing/cssRules";
import { readCssModule } from "../../../testing/cssSource";

// The shared focus-ring contract for `.phoneBox:focus-within`,
// `.numberInput:focus-visible` and `.cardForm .phoneBox` lives in
// `src/app/focusRingTokens.test.ts`. These assertions cover the combined
// selector lists that only this stylesheet owns.
describe("ContactForms stylesheet contracts", () => {
  const css = readCssModule(import.meta.dir, "ContactForms.module.css");

  it("keeps every filled-card control on the override rule without an outline", () => {
    const cardBox = ruleDeclarations(css, [
      ".cardForm .input",
      ".cardForm .textarea",
      ".cardForm .phoneBox",
    ]);
    expect(cardBox.background).toBe("var(--color-surface-sunken)");
    expect(cardBox["border-color"]).toBe("transparent");
    expect(Object.keys(cardBox).filter((property) => property.startsWith("outline"))).toEqual([]);
  });

  it("shares the 2px focus ring between the borderless input and textarea", () => {
    const sharedFocus = ruleDeclarations(css, [".input:focus-visible", ".textarea:focus-visible"]);
    expect(sharedFocus).toMatchObject({
      outline: "2px solid var(--color-border-focus)",
      "outline-offset": "2px",
    });
  });
});
