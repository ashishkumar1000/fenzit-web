import { describe, expect, it } from "bun:test";
import { render, screen, within } from "@testing-library/react";
import { RolePill } from "../features/admin/components/RolePill";
import { renderAt, row, setUpEmployeesPageTests, team } from "../testing/employeesPageKit";

// The team table's role pill (28-5 D10): "Owner" means the one admin who can
// never be removed or demoted (28-2's `isOwner`), not the console role value.
// Every other company admin reads "Admin" — including when an older backend
// sends no flag at all.

setUpEmployeesPageTests();

describe("AdminEmployeesPage: the role pill", () => {
  it("shows Owner only for the real owner and Admin for every other admin", async () => {
    const owner = row("u-owner", "Ravi Kumar", "company_admin", "active");
    owner.isOwner = true;
    // The second admin's row carries the fixture's explicit false; the
    // absent-field shape is covered directly below.
    const second = row("u-admin", "Priya Nair", "company_admin", "active");
    team.rows = [owner, second];

    renderAt("/admin/company/employees");
    // The page h1 is just the greeting; the role pill sits beside it.
    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).not.toContain("Owner");
    expect(heading.textContent).not.toContain("Admin");
    const rows = await screen.findAllByRole("row");
    const rowFor = (name: string): HTMLElement => {
      const found = rows.find((candidate) => within(candidate).queryByText(name) !== null);
      if (found === undefined) throw new Error(`no row for ${name}`);
      return found;
    };

    const ownerRow = rowFor("Ravi Kumar");
    expect(within(ownerRow).getByText("Owner")).toBeInTheDocument();

    const adminRow = rowFor("Priya Nair");
    expect(within(adminRow).getByText("Admin")).toBeInTheDocument();
    expect(within(adminRow).queryByText("Owner")).toBeNull();
  });

  it("names the admin filter word Admin, never Owner", async () => {
    team.rows = [row("u-admin", "Priya Nair", "company_admin", "active")];
    renderAt("/admin/company/employees?role=company_admin");
    await screen.findByText("Priya Nair");

    // The chip's accessible name is its label plus the chosen word.
    expect(screen.getByRole("button", { name: /Role.*Admin/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Role.*Owner/ })).toBeNull();
  });
});

describe("RolePill: an older backend's missing flag", () => {
  it("reads Admin when isOwner is not sent at all", () => {
    render(<RolePill role="company_admin" />);
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.queryByText("Owner")).toBeNull();
  });
});
