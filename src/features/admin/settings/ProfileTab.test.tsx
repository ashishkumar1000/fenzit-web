import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { EmploymentView } from "../payrollViews";
import type { ProfileView } from "./settingsLoaders";
import { ProfileTab } from "./ProfileTab";

afterEach(cleanup);

const employment: EmploymentView = {
  userId: "u-me",
  employeeCode: "EMP-014",
  joinDate: "2026-01-12",
  exitDate: null,
  pan: "ABCDE1234F",
  dateOfBirth: "1990-04-18",
  fatherName: "Ramesh Rao",
  motherName: "Sunita Rao",
  spouseName: "Meera Rao",
  pfAccountNumber: null,
  uanNumber: null,
  esiNumber: "9876543210",
  designation: "Field Supervisor",
  department: "Operations",
  bankAccountNumber: "1234567890",
  ifscCode: "HDFC0001234",
  bankName: "HDFC Bank",
};

const member: ProfileView = {
  id: "u-me",
  name: "Meera Rao",
  email: "meera@example.com",
  countryCode: "+91",
  phoneNumber: "9876543210",
  employeeCode: "EMP-014",
  role: "employee",
  roleLabel: "Employee",
  status: "active",
  avatarUrl: null,
  employment,
  company: {
    name: "Rao Sharma Electricals",
    gstin: null,
    address: "12 MG Road",
    stateCode: "KA",
    upiVpa: null,
    logoUrl: null,
    selectedTypes: [{ code: "electrical", label: "Electrical" }],
  },
};

const owner: ProfileView = {
  ...member,
  name: "Ashok Rao",
  role: "company_admin",
  roleLabel: "Company owner",
};

function renderTab(profile: ProfileView, catalog: boolean) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/settings",
        element: (
          <ProfileTab
            profile={profile}
            businessTypes={
              catalog
                ? {
                    ok: true,
                    data: [
                      { code: "electrical", label: "Electrical" },
                      { code: "hvac", label: "HVAC" },
                    ],
                  }
                : { ok: false }
            }
          />
        ),
      },
    ],
    { initialEntries: ["/admin/settings"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("ProfileTab — locked facts are readable, not disabled inputs", () => {
  it("shows the phone number as text with the admin reason", () => {
    renderTab(member, false);

    expect(screen.getByText("+91 98765 43210")).toBeTruthy();
    expect(screen.getByText("Managed by your company admin.")).toBeTruthy();
    expect(screen.getByText("Read-only account record")).toBeTruthy();
    // No form control carries the phone number: the value cannot be posted.
    expect(document.querySelector('input[value="+91 98765 43210"]')).toBeNull();
  });

  it("lists the locked identity facts, with the joining date in the hero", () => {
    renderTab(member, false);

    for (const label of ["Employee code", "Role", "Status", "Company"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByText(/Member since 12 Jan 2026/)).toBeTruthy();
  });

  it("keeps the payroll identifiers read-only inside the disclosure", () => {
    renderTab(member, false);

    expect(screen.getByText("Payroll details")).toBeTruthy();
    expect(screen.getByText("Read-only · 5 on record")).toBeTruthy();
    expect(screen.getByText("ABCDE1234F")).toBeTruthy();
    expect(screen.getByText("9876543210")).toBeTruthy();
    expect(document.querySelector('input[name="pan"]')).toBeNull();
    expect(document.querySelector('input[name="bankAccountNumber"]')).toBeNull();
    expect(screen.getByText("Ask your admin to change these.")).toBeTruthy();
  });

  it("makes the personal fields editable with labelled inputs", () => {
    renderTab(member, false);

    expect((screen.getByLabelText("Date of birth") as HTMLInputElement).type).toBe("date");
    expect((screen.getByLabelText("Full name") as HTMLInputElement).value).toBe("Meera Rao");
    expect((screen.getByLabelText("Email") as HTMLInputElement).type).toBe("email");
    expect((screen.getByLabelText("Designation") as HTMLInputElement).value).toBe(
      "Field Supervisor",
    );
  });

  it("does not show the organisation area to a member", () => {
    renderTab(member, false);

    expect(screen.queryByText("Brand")).toBeNull();
    expect(screen.queryByText("Company details")).toBeNull();
  });
});

describe("ProfileTab — the owner's organisation area", () => {
  it("shows the brand well and the company card with the selected types", () => {
    renderTab(owner, true);

    expect(screen.getByText("Brand")).toBeTruthy();
    expect(screen.getByText("Company details")).toBeTruthy();
    expect(screen.getByLabelText("Add organisation logo")).toBeTruthy();
    const electrical = screen.getByLabelText("Electrical") as HTMLInputElement;
    const hvac = screen.getByLabelText("HVAC") as HTMLInputElement;
    expect(electrical.checked).toBe(true);
    expect(hvac.checked).toBe(false);
  });

  it("keeps the saved types visible when the catalog read failed", () => {
    renderTab(owner, false);

    const electrical = screen.getByLabelText("Electrical") as HTMLInputElement;
    expect(electrical.checked).toBe(true);
    expect(screen.getByText(/Could not load the full list/)).toBeTruthy();
  });

  it("shows the state as a locked fact, not an input", () => {
    renderTab(owner, true);

    expect(screen.getByText("KA")).toBeTruthy();
    expect(document.querySelector('input[name="stateCode"]')).toBeNull();
  });
});
