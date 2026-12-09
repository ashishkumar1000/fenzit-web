import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ImportRow, RowResult } from "./employeeImportApi";
import { ReviewTable } from "./ReviewTable";

const rows: ImportRow[] = [
  { rowNumber: 2, fullName: "Asha Rao", mobile: "9000000001" },
  { rowNumber: 3, fullName: "Bhim Sen", mobile: "12345" },
  { rowNumber: 4, fullName: "Cara Das", mobile: "9000000003", employeeCode: "EMP-9" },
];

const results: RowResult[] = [
  { rowNumber: 2, status: "ready", issues: [] },
  {
    rowNumber: 3,
    status: "error",
    issues: [{ column: "Mobile number", level: "error", message: "Must be 10 digits." }],
  },
  {
    rowNumber: 4,
    status: "warning",
    issues: [
      { column: "Bank account number", level: "warning", message: "Old account 1234 is kept." },
    ],
  },
];

const originalMatchMedia = window.matchMedia;

function setMatchMedia(matches: boolean) {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

beforeAll(() => {
  // Desktop: the table, not the phone cards.
  setMatchMedia(false);
});

afterAll(() => {
  window.matchMedia = originalMatchMedia;
});

function mount() {
  return render(
    <ReviewTable
      rows={rows}
      results={new Map(results.map((r) => [r.rowNumber, r]))}
      offices={[]}
      roles={["Employee"]}
      onEdit={() => undefined}
      onRemove={() => undefined}
    />,
  );
}

describe("ReviewTable", () => {
  test("shows the sheet row number, every column and one row per employee", () => {
    mount();
    expect(screen.getByRole("columnheader", { name: "#" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Full name, row 2" })).toBeInTheDocument();
  });

  test("gives an ESI-number issue its own editable cell", () => {
    render(
      <ReviewTable
        rows={[
          {
            rowNumber: 5,
            fullName: "Dev Rao",
            mobile: "9000000005",
            esiNumber: "12345678901",
          },
        ]}
        results={
          new Map([
            [
              5,
              {
                rowNumber: 5,
                status: "error" as const,
                issues: [
                  {
                    column: "ESI number",
                    level: "error" as const,
                    message: "ESI number must contain exactly 10 numbers.",
                  },
                ],
              },
            ],
          ])
        }
        offices={[]}
        roles={["Employee"]}
        onEdit={() => undefined}
        onRemove={() => undefined}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "ESI number" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /ESI number, row 5/ })).toHaveTextContent(
      "12345678901",
    );
  });

  test("opening a cell shows its editor, and Enter closes it for good", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Mobile number, row 2" }));
    const input = screen.getByRole("textbox", { name: "Mobile number, row 2" });
    expect(input).toHaveValue("9000000001");
    expect(document.activeElement).toBe(input);

    const notPrevented = fireEvent.keyDown(input, { key: "Enter" });

    // preventDefault is the actual fix: it stops the browser activating the
    // cell button that takes focus back, which is what re-opened the editor.
    expect(notPrevented).toBe(false);
    expect(screen.queryByRole("textbox", { name: "Mobile number, row 2" })).not.toBeInTheDocument();
    expect(document.activeElement?.tagName).toBe("BUTTON");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Mobile number, row 2");
  });

  test("typing after the editor opens does not select the whole value again", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Full name, row 2" }));
    const input = screen.getByRole("textbox", {
      name: "Full name, row 2",
    }) as HTMLInputElement;

    // The seeded text is selected when the editor opens, so a click and type
    // replaces it.
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe("Asha Rao".length);

    fireEvent.change(input, { target: { value: "Asha Rao K" } });

    // The caret must stay put once the owner types. Re-selecting on every
    // render made the second character wipe out the first.
    expect(input.selectionStart).toBe(input.selectionEnd);
  });

  test("Enter saves the typed value through onEdit", () => {
    const edits: unknown[] = [];
    render(
      <ReviewTable
        rows={rows}
        results={new Map(results.map((r) => [r.rowNumber, r]))}
        offices={[]}
        roles={["Employee"]}
        onEdit={(...args) => edits.push(args)}
        onRemove={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mobile number, row 2" }));
    const input = screen.getByRole("textbox", { name: "Mobile number, row 2" });
    fireEvent.change(input, { target: { value: "9000000099" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(edits).toEqual([[2, "mobile", "9000000099"]]);
  });

  test("a blur save does not pull focus back to the cell", () => {
    const edits: unknown[] = [];
    render(
      <ReviewTable
        rows={rows}
        results={new Map(results.map((r) => [r.rowNumber, r]))}
        offices={[]}
        roles={["Employee"]}
        onEdit={(...args) => edits.push(args)}
        onRemove={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mobile number, row 2" }));
    const input = screen.getByRole("textbox", { name: "Mobile number, row 2" });
    fireEvent.change(input, { target: { value: "9000000099" } });
    fireEvent.blur(input);

    expect(edits).toEqual([[2, "mobile", "9000000099"]]);
    expect(screen.queryByRole("textbox", { name: "Mobile number, row 2" })).not.toBeInTheDocument();
    // The user clicked elsewhere; focus must not be yanked back to the cell.
    expect(document.activeElement?.getAttribute("aria-label")).not.toBe("Mobile number, row 2");
  });

  test("Escape cancels the edit and keeps the old value", () => {
    const edits: unknown[] = [];
    render(
      <ReviewTable
        rows={rows}
        results={new Map(results.map((r) => [r.rowNumber, r]))}
        offices={[]}
        roles={["Employee"]}
        onEdit={(...args) => edits.push(args)}
        onRemove={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mobile number, row 2" }));
    const input = screen.getByRole("textbox", { name: "Mobile number, row 2" });
    fireEvent.change(input, { target: { value: "9000000099" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Mobile number, row 2" })).not.toBeInTheDocument();
    expect(edits).toHaveLength(0);
  });

  test("only one cell is open at a time", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Mobile number, row 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Full name, row 3" }));
    expect(screen.queryByRole("textbox", { name: "Mobile number, row 2" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Full name, row 3" })).toBeInTheDocument();
  });

  test("the status cell opens the complete list of a row's issues", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: /Bank account needs checking, row 4/ }));
    const done = screen.getByRole("button", { name: "Done" });
    const strip = done.closest("tr");
    expect(strip).not.toBeNull();
    expect(within(strip as HTMLElement).getByText(/Old account 1234 is kept/)).toBeInTheDocument();
    fireEvent.click(done);
    expect(screen.queryByRole("button", { name: "Done" })).not.toBeInTheDocument();
  });

  test("on a phone the same rows become labelled cards with an in-place Fix", () => {
    setMatchMedia(true);
    try {
      mount();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      expect(screen.getByText("Bhim Sen")).toBeInTheDocument();
      // The metadata keeps its labels for a screen reader even though the
      // design hides them visually.
      expect(screen.getAllByText("Mobile number:").length).toBeGreaterThan(0);
      fireEvent.click(screen.getAllByRole("button", { name: "Fix" })[0]);
      expect(screen.getByRole("textbox", { name: "Mobile number, row 3" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    } finally {
      setMatchMedia(false);
    }
  });
});
