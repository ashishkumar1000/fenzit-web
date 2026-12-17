import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, type ActionFunctionArgs } from "react-router";
import type { EmploymentView } from "../payrollViews";
import type { ProfileActionResult } from "./profileAction";
import { ProfileDetailsCard } from "./ProfileDetailsCard";
import type { ProfileView } from "./settingsLoaders";

/**
 * The person's own details card: identity and the personal employment fields
 * post as one profile-details form, dirty detection ignores whitespace and
 * email case the way the action normalises them, a person with no employment
 * row posts identity only, and the card focuses its own error.
 */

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

const profile: ProfileView = {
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
  company: null,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function renderDetails(
  view: ProfileView,
  action: (args: ActionFunctionArgs) => Promise<ProfileActionResult>,
) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/settings",
        element: <ProfileDetailsCard profile={view} />,
        action,
      },
    ],
    { initialEntries: ["/admin/settings"] },
  );
  render(<RouterProvider router={router} />);
}

function saveButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement;
}

afterEach(cleanup);

describe("ProfileDetailsCard: dirty detection and fields", () => {
  it("ignores name whitespace and email case when deciding whether Save is enabled", () => {
    renderDetails(profile, async () => ({ kind: "profile", state: "done", section: "details" }));

    expect(saveButton()).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "  Meera Rao  " },
    });
    expect(saveButton()).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "MEERA@EXAMPLE.COM" },
    });
    expect(saveButton()).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Lead" } });
    expect(saveButton()).toBeEnabled();

    fireEvent.change(screen.getByLabelText("Designation"), {
      target: { value: "Field Supervisor" },
    });
    expect(saveButton()).toBeDisabled();
  });

  it("shows Not added for empty payroll facts", () => {
    renderDetails(profile, async () => ({ kind: "profile", state: "done", section: "details" }));

    for (const label of ["PF Account Number", "UAN Number"]) {
      const fact = screen.getByText(label).closest("div") as HTMLElement;
      expect(within(fact).getByText("Not added")).toBeInTheDocument();
    }
    expect(screen.getByText("PAN Number").closest("div")).toHaveTextContent("ABCDE1234F");
  });

  it("shows only identity fields for a person with no employment record", async () => {
    const form = deferred<FormData>();
    renderDetails(
      { ...profile, employment: null, role: "platform_admin", roleLabel: "Fenzit staff" },
      async ({ request }) => {
        form.resolve(await request.formData());
        return { kind: "profile", state: "done", section: "details" };
      },
    );

    expect(screen.getByLabelText("Full name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.queryByLabelText("Date of birth")).toBeNull();
    expect(screen.queryByLabelText("Designation")).toBeNull();
    expect(screen.queryByLabelText("Department")).toBeNull();
    expect(screen.queryByText("Payroll details")).toBeNull();

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Asha Menon" } });
    fireEvent.click(saveButton());
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    const received = await form.promise;
    expect(received.get("intent")).toBe("profile-details");
    expect(received.get("name")).toBe("Asha Menon");
    expect(received.has("dateOfBirth")).toBe(false);
    expect(received.has("designation")).toBe(false);
    expect(received.has("department")).toBe(false);
  });

  it("points an owner at the employee record and an employee at the admin", () => {
    renderDetails({ ...profile, role: "company_admin", roleLabel: "Company owner" }, async () => ({
      kind: "profile",
      state: "done",
      section: "details",
    }));
    expect(screen.getByRole("link", { name: "your employee record" })).toHaveAttribute(
      "href",
      "/admin/company/employees/u-me?tab=master",
    );
    cleanup();

    renderDetails(profile, async () => ({ kind: "profile", state: "done", section: "details" }));
    expect(screen.getByText("Ask your admin to change these.")).toBeInTheDocument();
  });
});

describe("ProfileDetailsCard: saving and errors", () => {
  it("posts the whole card with Saving… then Saved.", async () => {
    const gate = deferred<ProfileActionResult>();
    const form = deferred<FormData>();
    renderDetails(profile, async ({ request }) => {
      form.resolve(await request.formData());
      return gate.promise;
    });

    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Meera R Rao" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "MEERA.R@example.com" } });
    fireEvent.change(screen.getByLabelText("Department"), { target: { value: "Field Ops" } });
    fireEvent.click(saveButton());

    expect(await screen.findByRole("button", { name: "Saving…" })).toBeDisabled();
    const received = await form.promise;
    expect(received.get("intent")).toBe("profile-details");
    expect(received.get("name")).toBe("Meera R Rao");
    expect(received.get("email")).toBe("MEERA.R@example.com");
    expect(received.get("dateOfBirth")).toBe("1990-04-18");
    expect(received.get("designation")).toBe("Field Supervisor");
    expect(received.get("fatherName")).toBe("Ramesh Rao");
    expect(received.get("motherName")).toBe("Sunita Rao");
    expect(received.get("spouseName")).toBe("Meera Rao");
    expect(received.get("department")).toBe("Field Ops");

    gate.resolve({ kind: "profile", state: "done", section: "details" });
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
  });

  it("shows and focuses the action's error, ignoring results for other sections", async () => {
    renderDetails(profile, async () => ({
      kind: "profile",
      state: "error",
      section: "details",
      message: "Enter a valid email address.",
    }));

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "bad@bad" } });
    fireEvent.click(saveButton());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Enter a valid email address.");
    expect(document.activeElement).toBe(alert);
    cleanup();

    renderDetails(profile, async () => ({
      kind: "profile",
      state: "error",
      section: "company",
      message: "Company only",
    }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Changed" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
