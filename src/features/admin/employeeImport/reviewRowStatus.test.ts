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
      word: "Mobile error",
      short: "Mobile",
      level: "error",
    });
    expect(rowStatusWord(result([warning("Bank account number")]))).toEqual({
      word: "Bank account warning",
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
      { word: "1 error, 1 warning", short: "1 error", level: "error" },
    );
    expect(
      rowStatusWord(result([warning("Skills"), warning("Date of joining (DD/MM/YYYY)")])),
    ).toEqual({ word: "2 warnings", short: "2 warnings", level: "warning" });
  });

  test("counted words use the singular correctly", () => {
    expect(rowStatusWord(result([warning("Skills")])).word).toBe("Skills warning");
  });

  test("a hidden-column issue still produces a word, so the row is never a dead end", () => {
    const word = rowStatusWord(result([error("UAN", "UAN must be exactly 12 digits.")]));
    expect(word.word).toBe("UAN error");
    expect(word.level).toBe("error");
  });
});

describe("rowLevel", () => {
  test("an error beats a warning; a warning beats ready", () => {
    expect(rowLevel(result([warning("Skills"), error("Mobile number")]))).toBe("error");
    expect(rowLevel(result([warning("Skills")]))).toBe("warning");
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
    expect(columnLabel("Date of joining (DD/MM/YYYY)")).toBe("Date of joining");
    expect(columnLabel("UAN")).toBe("UAN");
  });
});

describe("issuesForColumn", () => {
  test("returns only the issues on the cell's catalogue column", () => {
    const r = result([error("Mobile number", "one"), warning("Skills", "two")]);
    expect(issuesForColumn(r, "Mobile number").map((i) => i.message)).toEqual(["one"]);
    expect(issuesForColumn(r, "UAN")).toEqual([]);
    expect(issuesForColumn(undefined, "Mobile number")).toEqual([]);
  });
});
