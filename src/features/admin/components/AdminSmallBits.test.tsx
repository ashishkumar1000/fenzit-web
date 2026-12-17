import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { Users } from "lucide-react";
import type { EmployeesFilters } from "../adminBrowseLoaders";
import type { MembersSort } from "../companyApi";
import { member } from "../../../testing/extrasKit";
import { getToastsSnapshot, resetToastsForTests } from "../../../components/ui/toastStore";
import { MembersTable } from "./MembersTable";
import { JobSettingsCell } from "./JobSettingsDialog";
import { PendingJobEditForm } from "./PendingJobEditForm";
import { StatTiles } from "./StatTiles";
import { Avatar } from "./Avatar";
import { RolePill } from "./RolePill";
import { GlyphKey } from "./glyphs";
import type { EditBundle } from "../approvalLoaders";
import type { EmployeeProfile } from "../employeeProfileApi";
import type { MemberRow } from "../companyApi";
import { ReportingBlock } from "./employee/ReportingBlock";

const FILTERS: EmployeesFilters = {
  q: "",
  status: "all",
  role: "all",
  jobSetting: "all",
  sort: "joined_new",
  page: 1,
  pageSize: 10,
};

describe("MembersTable: a refused invitation resend", () => {
  it("shows the refusal on the row and announces it in a toast", async () => {
    resetToastsForTests();
    const invited: MemberRow = { ...member("u-m", "Meera Joshi", "m-u-m"), status: "invited" };
    const router = createMemoryRouter(
      [
        {
          path: "*",
          element: (
            <MembersTable
              rows={[invited]}
              sort={"joined_new" as MembersSort}
              filters={FILTERS}
              selfUserId="u-owner"
              directory={[invited]}
            />
          ),
          action: async () => ({
            kind: "resend",
            state: "error",
            userId: "u-m",
            message: "SMS could not be sent.",
          }),
        },
      ],
      { initialEntries: ["/admin/company/employees"] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole("button", { name: "Send Invitation Again" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("SMS could not be sent.");
    await waitFor(() =>
      expect(getToastsSnapshot().some((toast) => toast.message === "SMS could not be sent.")).toBe(
        true,
      ),
    );
    resetToastsForTests();
  });
});

describe("JobSettingsCell: busy dialog lock", () => {
  it("prevents a native cancel while the settings save posts", async () => {
    let release!: (value: unknown) => void;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const router = createMemoryRouter(
      [
        {
          path: "*",
          element: (
            <JobSettingsCell
              row={{ userId: "u-a", canCreateJobs: true, jobApprovalRequired: false }}
            />
          ),
          action: () => gate,
        },
      ],
      { initialEntries: ["/admin/company/employees"] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole("button", { name: /Can Create Jobs/ }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await within(dialog).findByRole("button", { name: "Saving…" });

    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);

    release({ kind: "job-settings", state: "done", userId: "u-a" });
    await waitFor(() => expect(within(dialog).getByText(/saved successfully/)).toBeTruthy());
  });
});

describe("PendingJobEditForm: current values stay selectable", () => {
  it("keeps an unknown priority and a missing current picker value", () => {
    const bundle: EditBundle = {
      job: {
        id: "j-1",
        jobNumber: "JOB-1",
        customerId: "c-missing",
        technicianId: null,
        serviceLocation: "MG Road",
        scheduledStart: "2026-11-20T10:00:00Z",
        scheduledEnd: null,
        status: "pending_approval",
        priority: "low",
        description: "Leaking tap",
        notesForTechnician: null,
        skill: null,
        customerName: null,
        technicianName: null,
      },
      skills: [],
      skillsFailed: false,
      customers: [],
      customersFailed: false,
      technicians: [],
    };
    const router = createMemoryRouter(
      [
        {
          path: "*",
          element: <PendingJobEditForm bundle={bundle} busy={false} saved={false} error={null} />,
        },
      ],
      { initialEntries: ["/admin/company/jobs"] },
    );
    render(<RouterProvider router={router} />);

    const priority = screen.getByLabelText("Priority") as HTMLSelectElement;
    expect(within(priority).getByRole("option", { name: "low" })).toBeTruthy();
    const customer = screen.getByLabelText("Customer") as HTMLSelectElement;
    expect(within(customer).getByRole("option", { name: "Current Selection" })).toBeTruthy();
  });
});

describe("Small console presentational pieces", () => {
  it("renders a StatTiles icon hidden from assistive tech", () => {
    const { container } = render(
      <StatTiles tiles={[{ label: "Active", value: 3, icon: Users, tone: "done" }]} />,
    );
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Active")).toBeTruthy();
  });

  it("renders an avatar photo instead of initials when an image is set", () => {
    const { container } = render(<Avatar name="Asha Varma" imageUrl="https://img.example/a.png" />);
    const image = container.querySelector("img");
    expect(image).toHaveAttribute("src", "https://img.example/a.png");
    expect(image).toHaveAttribute("alt", "");
    expect(container.textContent).toBe("");
  });

  it("humanises an unknown role into the admin pill", () => {
    render(<RolePill role="custom_role" />);
    const pill = screen.getByText("Custom role");
    expect(pill).toHaveAttribute("data-tone", "admin");
  });

  it("keeps the key glyph decorative at its requested size", () => {
    const { container } = render(<GlyphKey size={20} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("width", "20");
  });
});

describe("ReportingBlock: the dialog lock holds cancel while saving", () => {
  it("prevents a native cancel on the reporting dialog during a save", async () => {
    let release!: (value: unknown) => void;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const subject = {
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
    } satisfies EmployeeProfile;
    const directory = [member("u-b", "Bunty R")] as MemberRow[];
    const router = createMemoryRouter(
      [
        {
          path: "*",
          element: (
            <ReportingBlock
              member={subject}
              directory={{ ok: true, data: [subject as unknown as MemberRow, ...directory] }}
              selfUserId="u-owner"
              retryRoster={() => {}}
            />
          ),
          action: () => gate,
        },
      ],
      { initialEntries: ["/admin/company/employees/u-a"] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.click(screen.getByRole("radio", { name: /Bunty R/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const dialog = screen.getByRole("dialog");
    await within(dialog).findByRole("button", { name: "Saving…" });

    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);

    release({ kind: "manager", state: "done" });
    await waitFor(() => expect(within(dialog).getByText(/updated/)).toBeTruthy());
  });
});
