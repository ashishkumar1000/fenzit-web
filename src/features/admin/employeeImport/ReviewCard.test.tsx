import { describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ImportRow, RowIssue, RowResult } from "./employeeImportApi";
import { ReviewCard } from "./ReviewCard";
import type { ReviewHandlers } from "./reviewTableTypes";

// One employee on a phone: the placeholders never leave a blank card, the
// metadata keeps its screen-reader labels, the first problem offers Fix only
// when its column has a cell, and the card's Save/Cancel stay separate from
// the table's blur-save.

const ROW: ImportRow = {
  rowNumber: 2,
  fullName: "Asha Rao",
  mobile: "9000000001",
  role: "Employee",
  office: "Mumbai",
};

function result(issues: RowIssue[], status: RowResult["status"] = "error"): RowResult {
  return { rowNumber: 2, status, issues };
}

const MOBILE_ISSUE: RowIssue = {
  column: "Mobile number",
  level: "error",
  message: "Must be 10 digits.",
};
const NAME_ISSUE: RowIssue = {
  column: "Full name",
  level: "warning",
  message: "Check the spelling.",
};

type Calls = {
  started: Array<{ cell: unknown; current: string }>;
  drafts: string[];
  finished: Array<{ cell: unknown; current: string; save: boolean; focus: boolean }>;
  toggled: number[];
  removed: number[];
  refocus: Array<{ rowNumber: number; key: unknown; result: boolean }>;
};

function handlers(over: Partial<ReviewHandlers> = {}, refocusResult = false) {
  const calls: Calls = {
    started: [],
    drafts: [],
    finished: [],
    toggled: [],
    removed: [],
    refocus: [],
  };
  const value: ReviewHandlers = {
    editing: null,
    draft: "",
    openRow: null,
    consumeRefocus: (rowNumber, key) => {
      calls.refocus.push({ rowNumber, key, result: refocusResult });
      return refocusResult;
    },
    onStartEdit: (cell, current) => calls.started.push({ cell, current }),
    onDraft: (draft) => calls.drafts.push(draft),
    onFinish: (cell, current, save, focus) => calls.finished.push({ cell, current, save, focus }),
    onToggleRow: (rowNumber) => calls.toggled.push(rowNumber),
    onCloseRow: () => undefined,
    consumeStatusRefocus: () => false,
    onRemove: (rowNumber) => calls.removed.push(rowNumber),
    ...over,
  };
  return { value, calls };
}

function mount(
  props: {
    row?: ImportRow;
    result?: RowResult;
    handlers?: Partial<ReviewHandlers>;
    refocusResult?: boolean;
  } = {},
) {
  const built = handlers(props.handlers, props.refocusResult);
  render(
    <ReviewCard
      row={props.row ?? ROW}
      result={props.result}
      offices={[{ id: "o-1", name: "Mumbai" }]}
      roles={["Employee"]}
      handlers={built.value}
    />,
  );
  return built.calls;
}

describe("ReviewCard: identity and metadata", () => {
  it("names missing required values instead of showing a blank name or mobile", () => {
    mount({ row: { rowNumber: 7 } });
    expect(screen.getByText("Name not entered")).toBeInTheDocument();
    expect(screen.getByText("Mobile number not entered")).toBeInTheDocument();
    expect(screen.getByText("Row 7")).toBeInTheDocument();
  });

  it("shows the mobile value and only the optional metadata that is filled", () => {
    mount({ row: { rowNumber: 7, mobile: "9000000007" } });
    expect(screen.getByText("9000000007")).toBeInTheDocument();
    expect(screen.queryByText(/Access type:/)).toBeNull();
    expect(screen.queryByText(/Office:/)).toBeNull();

    cleanup();
    mount();
    expect(screen.getByText("Mobile number:")).toBeInTheDocument();
    expect(screen.getByText("Access type:")).toBeInTheDocument();
    expect(screen.getByText("Office:")).toBeInTheDocument();
  });
});

describe("ReviewCard: problems and fixing", () => {
  it("shows the first issue with its column label and starts an in-place fix", () => {
    const calls = mount({ result: result([MOBILE_ISSUE]) });
    expect(screen.getByText("Mobile:")).toBeInTheDocument();
    expect(screen.getByText("Must be 10 digits.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Fix" }));
    expect(calls.started).toEqual([
      { cell: { rowNumber: 2, key: "mobile" }, current: "9000000001" },
    ]);
  });

  it("moves focus to Fix when the card consumed the refocus for that cell", () => {
    const calls = mount({ result: result([MOBILE_ISSUE]), refocusResult: true });
    expect(calls.refocus).toEqual([{ rowNumber: 2, key: "mobile", result: true }]);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Fix" }));
  });

  it("offers no Fix for an issue whose column has no cell to edit", () => {
    const calls = mount({
      result: result([{ column: "Unknown column", level: "error", message: "No cell." }]),
    });
    expect(screen.getByText("No cell.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Fix" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Remove employee" }));
    expect(calls.removed).toEqual([2]);
  });

  it("a card's Save and Cancel pass the original value and finish the edit", () => {
    const calls = mount({
      result: result([MOBILE_ISSUE]),
      handlers: { editing: { rowNumber: 2, key: "mobile" }, draft: "9000000099" },
    });
    const input = screen.getByRole("textbox", { name: "Mobile number, row 2" });
    expect(input).toHaveValue("9000000099");
    fireEvent.change(input, { target: { value: "9000000011" } });
    expect(calls.drafts).toEqual(["9000000011"]);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(calls.finished).toEqual([
      { cell: { rowNumber: 2, key: "mobile" }, current: "9000000001", save: true, focus: true },
    ]);

    fireEvent.blur(input);
    expect(calls.finished).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(calls.finished[1]).toEqual({
      cell: { rowNumber: 2, key: "mobile" },
      current: "9000000001",
      save: false,
      focus: true,
    });
  });

  it("keeps the remove action off the card while a fix is open", () => {
    mount({
      result: result([MOBILE_ISSUE]),
      handlers: { editing: { rowNumber: 2, key: "mobile" }, draft: "9000000001" },
    });
    expect(screen.queryByRole("button", { name: "Remove employee" })).toBeNull();
  });

  it("lists every issue on the row only when the problems toggle is open", () => {
    const calls = mount({ result: result([MOBILE_ISSUE, NAME_ISSUE]) });
    expect(screen.getByText("Mobile:")).toBeInTheDocument();
    expect(screen.queryByText("Check the spelling.")).toBeNull();
    const toggle = screen.getByRole("button", { name: "View all 2 problems" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(calls.toggled).toEqual([2]);

    cleanup();
    const openCalls = mount({
      result: result([MOBILE_ISSUE, NAME_ISSUE]),
      handlers: { openRow: 2 },
    });
    const hide = screen.getByRole("button", { name: "Hide problems" });
    expect(hide).toHaveAttribute("aria-expanded", "true");
    const list = screen.getByRole("list");
    expect(within(list).getByText("Check the spelling.")).toBeInTheDocument();
    expect(within(list).getByText("Must be 10 digits.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove employee" }));
    expect(openCalls.removed).toEqual([2]);
  });

  it("a ready row has no problem block and no problems toggle", () => {
    mount({ result: result([], "ready") });
    expect(screen.queryByRole("button", { name: "Fix" })).toBeNull();
    expect(screen.queryByRole("button", { name: /problems/ })).toBeNull();
  });
});
