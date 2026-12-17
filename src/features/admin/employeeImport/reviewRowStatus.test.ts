import { describe, expect, test } from "bun:test";
import type { RowIssue, RowResult } from "./employeeImportApi";
import { columnLabel, issuesForColumn, rowLevel, rowStatusWord } from "./reviewRowStatus";

function result(issues: RowIssue[]): RowResult {
  const level = issues.some((i) => i.level === "error")
    ? "error"
    : issues.length > 0
      ? "warning"
      : "ready";
  return { rowNumber: 2, status: level, issues };
}

const error = (column: string, message = "problem"): RowIssue => ({
  column,
  level: "error",
  message,
});
const warning = (column: string, message = "note"): RowIssue => ({
  column,
  level: "warning",
  message,
});

describe("rowStatusWord", () => {
  test("a row with no issues is Ready, and a missing result is neutral", () => {
    expect(rowStatusWord(result([]))).toEqual({ word: "Ready", short: "Ready", level: "ready" });
    expect(rowStatusWord(undefined).word).toBe("Ready");
    expect(rowStatusWord(undefined).level).toBe("neutral");
  });

  test("one issue names the column and the severity", () => {
    expect(rowStatusWord(result([error("Mobile number")]))).toEqual({
      word: "Mobile needs fixing",
      short: "Mobile",
      level: "error",
    });
    expect(rowStatusWord(result([warning("Bank account number")]))).toEqual({
      word: "Bank account needs checking",
      short: "Bank account",
      level: "warning",
    });
  });

  test("several issues are counted, and the wire message is never parsed", () => {
    expect(rowStatusWord(result([error("Mobile number"), error("Full name")]))).toEqual({
      word: "2 errors",
      short: "2 errors",
      level: "error",
    });
    expect(rowStatusWord(result([error("Mobile number"), warning("Bank account number")]))).toEqual(
      { word: "1 error, 1 needs checking", short: "1 error", level: "error" },
    );
    expect(
      rowStatusWord(result([warning("Work skills"), warning("Joining date (DD/MM/YYYY)")])),
    ).toEqual({ word: "2 items need checking", short: "2 items need checking", level: "warning" });
  });

  test("counted words use the singular correctly", () => {
    expect(rowStatusWord(result([warning("Work skills")])).word).toBe("Work skills needs checking");
  });

  test("a hidden-column issue still produces a word, so the row is never a dead end", () => {
    const word = rowStatusWord(
      result([error("UAN number", "UAN must contain exactly 12 numbers.")]),
    );
    expect(word.word).toBe("UAN number needs fixing");
    expect(word.level).toBe("error");
  });
});

describe("rowLevel", () => {
  test("an error beats a warning; a warning beats ready", () => {
    expect(rowLevel(result([warning("Work skills"), error("Mobile number")]))).toBe("error");
    expect(rowLevel(result([warning("Work skills")]))).toBe("warning");
    expect(rowLevel(result([]))).toBe("ready");
  });

  test("a server verdict without issues is trusted", () => {
    expect(rowLevel({ rowNumber: 2, status: "error", issues: [] })).toBe("error");
  });
});

describe("columnLabel", () => {
  test("shortens the catalogue headers a chip cannot hold", () => {
    expect(columnLabel("Mobile number")).toBe("Mobile");
    expect(columnLabel("Bank account number")).toBe("Bank account");
    expect(columnLabel("Joining date (DD/MM/YYYY)")).toBe("Joining date");
    expect(columnLabel("UAN number")).toBe("UAN number");
  });

  test("trims an unknown column's bracketed note, keeping the raw name when nothing is left", () => {
    expect(columnLabel("Work skills (free text)")).toBe("Work skills");
    expect(columnLabel("()")).toBe("()");
  });
});

describe("issuesForColumn", () => {
  test("returns only the issues on the cell's catalogue column", () => {
    const r = result([error("Mobile number", "one"), warning("Work skills", "two")]);
    expect(issuesForColumn(r, "Mobile number").map((i) => i.message)).toEqual(["one"]);
    expect(issuesForColumn(r, "UAN number")).toEqual([]);
    expect(issuesForColumn(undefined, "Mobile number")).toEqual([]);
  });
});
