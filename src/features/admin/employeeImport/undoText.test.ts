import { describe, expect, it } from "bun:test";
import { BLOCKER_PREVIEW, blockerText } from "./undoText";

// The blocked-undo sentence stays short: the first ten names are listed, and
// any more are counted rather than turning an alert into a wall of names.

function blockers(count: number): Array<{ name: string; reason: string }> {
  return Array.from({ length: count }, (_, index) => ({
    name: `Person ${index + 1}`,
    reason: "Has logged in",
  }));
}

describe("blockerText", () => {
  it("names the only blocker without a count", () => {
    expect(blockerText(blockers(1))).toBe("Person 1");
  });

  it("joins ten blockers and adds no suffix at the preview boundary", () => {
    const text = blockerText(blockers(BLOCKER_PREVIEW));
    expect(text).toBe(
      "Person 1, Person 2, Person 3, Person 4, Person 5, Person 6, Person 7, Person 8, Person 9, Person 10",
    );
    expect(text).not.toContain("more");
  });

  it("lists ten names and counts the rest beyond the preview", () => {
    expect(blockerText(blockers(BLOCKER_PREVIEW + 2))).toBe(
      "Person 1, Person 2, Person 3, Person 4, Person 5, Person 6, Person 7, Person 8, Person 9, Person 10, and 2 more",
    );
  });

  it("returns an empty sentence for no blockers", () => {
    expect(blockerText([])).toBe("");
  });
});
