import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { ruleDeclarations } from "../../../testing/cssRules";
import { readCssModule } from "../../../testing/cssSource";
import { DataTable, TableScroll } from "./Table";

afterEach(cleanup);

describe("DataTable: scroll region and table semantics", () => {
  it("puts the table in a labelled, keyboard-focusable region", () => {
    render(
      <DataTable
        columns={["Employee", "Monthly gross", "Change"]}
        rows={[
          [{ text: "Asha V" }, { text: "₹20,000.00" }, { text: "+ ₹1,000.00" }],
          [{ text: "Ravi K" }, { text: "₹18,000.00" }, { text: "—" }],
        ]}
        label="Salary revisions table"
      />,
    );
    const region = screen.getByRole("region", { name: "Salary revisions table" });
    expect(region).toHaveAttribute("tabindex", "0");
    const table = within(region).getByRole("table", { name: "Salary revisions table" });
    // Header cells name the columns; each first cell names its row.
    const columnHeaders = within(table).getAllByRole("columnheader");
    expect(columnHeaders.map((header) => header.textContent)).toEqual([
      "Employee",
      "Monthly gross",
      "Change",
    ]);
    for (const header of columnHeaders) expect(header).toHaveAttribute("scope", "col");
    const rowHeaders = within(table).getAllByRole("rowheader");
    expect(rowHeaders.map((header) => header.textContent)).toEqual(["Asha V", "Ravi K"]);
    for (const header of rowHeaders) expect(header).toHaveAttribute("scope", "row");
  });

  it("names the region from the columns when no explicit label is passed", () => {
    render(
      <DataTable
        columns={["Component", "Status"]}
        rows={[[{ text: "Basic salary" }, { text: "Active", status: true }]]}
      />,
    );
    expect(screen.getByRole("region", { name: "Component, Status table" })).toHaveAttribute(
      "tabindex",
      "0",
    );
    expect(screen.getByRole("table", { name: "Component, Status table" })).toBeInTheDocument();
  });

  it("still renders the empty message without a table region", () => {
    render(<DataTable columns={["Name"]} rows={[]} empty="No revisions yet." />);
    expect(screen.getByText("No revisions yet.")).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("TableScroll: shared wrapper for page-owned tables", () => {
  it("wraps an arbitrary table as a labelled, focusable region without changing it", () => {
    render(
      <TableScroll label="Customers table">
        <table>
          <thead>
            <tr>
              <th scope="col">Customer</th>
              <th scope="col">Phone</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Asha V</td>
              <td>+91 90000 00001</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>,
    );
    const region = screen.getByRole("region", { name: "Customers table" });
    expect(region).toHaveAttribute("tabindex", "0");
    const table = within(region).getByRole("table");
    expect(within(table).getAllByRole("columnheader")).toHaveLength(2);
    expect(within(table).getByRole("cell", { name: "Asha V" })).toBeInTheDocument();
  });

  it("keeps a caller's extra class alongside the shared scroll class", () => {
    const pageTableWrap = "pageTableWrap";
    const { container } = render(
      <TableScroll label="Jobs table" className={pageTableWrap}>
        <table />
      </TableScroll>,
    );
    const region = container.querySelector('[role="region"]');
    expect(region?.className).toContain("pageTableWrap");
    expect(region?.className.split(" ").length).toBeGreaterThan(1);
  });
});

describe("Table: shared scroll-region stylesheet contract", () => {
  const css = readCssModule(import.meta.dir, "Table.module.css");

  it("contains wide tables in a scroll region that pads by the table fade band", () => {
    const region = ruleDeclarations(css, ".scrollRegion");
    expect(region).toMatchObject({
      position: "relative",
      "min-width": "0",
      "max-width": "100%",
      "overflow-x": "auto",
      "overscroll-behavior-x": "contain",
      "scroll-padding-inline": "var(--table-fade-size)",
    });
  });

  it("draws the passing 2px focus ring on the focusable scroll region", () => {
    const focus = ruleDeclarations(css, ".scrollRegion:focus-visible");
    expect(focus).toMatchObject({
      outline: "2px solid var(--color-border-focus)",
      "outline-offset": "2px",
    });
  });
});
