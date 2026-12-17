import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ReactElement } from "react";
import type { EmployeeProfile as Profile } from "../../employeeProfileApi";
import type { MemberRow } from "../../companyApi";
import { getToastsSnapshot, resetToastsForTests } from "../../../../components/ui/toastStore";
import { member } from "../../../../testing/extrasKit";
import { MasterRecordPanel } from "./MasterRecordPanel";
import { ManagerDialog } from "./ManagerDialog";

afterEach(() => {
  resetToastsForTests();
  Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
});

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    userId: "u-a",
    membershipId: "m-a",
    name: "Asha V",
    email: null,
    countryCode: "+91",
    phoneNumber: "9800000000",
    employeeCode: "E-u-a",
    role: "employee",
    status: "active",
    createdAt: "2026-01-01T00:00:00Z",
    avatarUrl: null,
    canCreateJobs: false,
    jobApprovalRequired: false,
    skills: [],
    managerId: null,
    managerName: null,
    chain: [],
    headcount: 0,
    directReports: 0,
    ...overrides,
  };
}

function renderElement(element: ReactElement, action?: () => Promise<unknown>) {
  const router = createMemoryRouter([{ path: "*", element, action }], {
    initialEntries: ["/admin/company/employees/u-a"],
  });
  render(<RouterProvider router={router} />);
}

const fullEmployment = {
  userId: "u-a",
  employeeCode: "E-u-a",
  joinDate: "2026-01-01",
  exitDate: null,
  pan: "ABCPE1234F",
  dateOfBirth: "1990-01-01",
  fatherName: "Ramesh",
  motherName: "Sita",
  spouseName: null,
  pfAccountNumber: "PY/ABC/1/1",
  uanNumber: "100000000000",
  esiNumber: "1234567890",
  designation: "Technician",
  department: "Field",
  bankAccountNumber: "123456789",
  ifscCode: "HDFC0001234",
  bankName: "HDFC Bank",
};

describe("MasterRecordPanel: complete record and copy failure", () => {
  it("hides the setup banner when every statutory field is present and reports a copy failure", async () => {
    renderElement(
      <MasterRecordPanel
        employment={{ ok: true, data: fullEmployment }}
        skills={[]}
        openEmployment={() => {}}
      />,
    );
    expect(screen.queryByText("Complete Employee Details")).toBeNull();
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    fireEvent.click(screen.getByRole("button", { name: "Copy identifiers" }));

    await waitFor(() =>
      expect(
        getToastsSnapshot().some(
          (toast) => toast.message === "Could not copy — select the number and copy it.",
        ),
      ).toBe(true),
    );
  });
});

describe("ManagerDialog: a refused save stays on the pick stage", () => {
  it("shows the refusal sentence after saving a direct change", async () => {
    const subject = profile();
    const directory: MemberRow[] = [subject as MemberRow, member("u-b", "Bunty R")];
    renderElement(
      <ManagerDialog
        member={subject}
        directory={{ ok: true, data: directory }}
        selfUserId="u-owner"
        close={() => {}}
        setLocked={() => {}}
        retryRoster={() => {}}
      />,
      async () => ({
        kind: "manager",
        state: "error",
        message: "That person already reports to this person.",
      }),
    );
    fireEvent.click(screen.getByRole("radio", { name: /Bunty R/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That person already reports to this person.",
    );
  });
});
