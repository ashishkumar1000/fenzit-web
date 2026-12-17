import { describe, expect, it } from "bun:test";
import { ApiError } from "../../../services/api";
import { undoFailure } from "./undoFailure";

// One reading of an undo refusal: blocked (with the named people), already
// undone, and any other failure mapped through the error-code table.

describe("undoFailure", () => {
  it("reads a blocked undo's message and its blocker list", () => {
    const people = [
      { name: "Asha Rao", reason: "Signed in" },
      { name: "Bhim Sen", reason: "Has a job" },
    ];
    const failure = undoFailure(
      new ApiError(409, "blocked", "IMPORT_UNDO_BLOCKED", { blockers: people }),
    );
    expect(failure).toEqual({
      kind: "blocked",
      message:
        "These employees are already using Fenzit, so this import cannot be reversed. No changes were made.",
      blockers: people,
    });
  });

  it("keeps a blocked undo with a malformed body usable, with no names to list", () => {
    const missing = undoFailure(new ApiError(409, "blocked", "IMPORT_UNDO_BLOCKED"));
    expect(missing).toMatchObject({ kind: "blocked", blockers: [] });
    const badShape = undoFailure(
      new ApiError(409, "blocked", "IMPORT_UNDO_BLOCKED", { blockers: "Asha" }),
    );
    expect(badShape).toMatchObject({ kind: "blocked", blockers: [] });
  });

  it("reads an already-undone reply as its own kind", () => {
    expect(undoFailure(new ApiError(409, "gone", "IMPORT_ALREADY_UNDONE"))).toEqual({
      kind: "already",
    });
  });

  it("maps every other failure through the plain-English error table", () => {
    expect(undoFailure(new ApiError(500, "boom"))).toEqual({
      kind: "other",
      message: "Something went wrong. Please try again in a few moments.",
    });
    expect(undoFailure(new ApiError(403, "no", "FORBIDDEN"))).toEqual({
      kind: "other",
      message: "You are not allowed to do this.",
    });
    expect(undoFailure(new Error("unknown"))).toEqual({
      kind: "other",
      message: "Something went wrong. Please try again.",
    });
  });
});
