import { describe, expect, it } from "bun:test";
import {
  emptyDescription,
  emptyTitle,
  initialsOf,
  isEsiExclusionsResult,
} from "./esiExclusionCopy";

describe("esiExclusionCopy", () => {
  it("names the default empty roster and its guidance", () => {
    expect(emptyTitle("", "all")).toBe("No one on the pay roster yet");
    expect(emptyDescription("", "all")).toBe(
      "Employees appear here once they are active on payroll.",
    );
  });

  it("distinguishes a search miss from a scoped empty state", () => {
    expect(emptyTitle("zzz", "all")).toBe("No one matches");
    expect(emptyDescription("zzz", "all")).toBe("Try a different name or employee code.");
    expect(emptyTitle("", "with")).toBe("No employees have an ESI number");
    expect(emptyTitle("", "missing")).toBe("Everyone has an ESI number");
    expect(emptyDescription("", "with")).toBe(
      "Add an ESI number in an employee's profile to include them here.",
    );
    expect(emptyDescription("", "missing")).toBe(
      "ESI can apply to every employee on the pay roster.",
    );
  });

  it("takes up to two initials and falls back to a question mark", () => {
    expect(initialsOf("Asha Varma")).toBe("AV");
    expect(initialsOf("  ")).toBe("?");
    expect(initialsOf(null)).toBe("?");
  });

  it("recognises only an object carrying the expected kind", () => {
    expect(
      isEsiExclusionsResult({ kind: "esi-exclusions-save", state: "done" }, "esi-exclusions-save"),
    ).toBe(true);
    expect(isEsiExclusionsResult({ kind: "other", state: "done" }, "esi-exclusions-save")).toBe(
      false,
    );
    expect(isEsiExclusionsResult(null, "esi-exclusions-save")).toBe(false);
  });
});
