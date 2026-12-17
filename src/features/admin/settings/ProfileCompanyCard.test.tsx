import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, type ActionFunctionArgs } from "react-router";
import type { Slice } from "../slice";
import type { ProfileActionResult } from "./profileAction";
import { ProfileCompanyCard } from "./ProfileCompanyCard";
import type { BusinessTypeOption } from "./profileApi";

/**
 * The owner's company details form: inputs start from the saved company, Save
 * stays disabled until something actually changes (order-independent chips),
 * the business-type cap blocks an eleventh chip, the locked state code is
 * never an input, and catalog-failure saves still carry the marker contract.
 */

const CATALOG: BusinessTypeOption[] = [
  { code: "electrical", label: "Electrical" },
  { code: "hvac", label: "HVAC" },
  { code: "plumbing", label: "Plumbing" },
];

const COMPANY = {
  name: "Rao Sharma Electricals",
  gstin: "29ABCDE1234F1Z5",
  address: "12 MG Road",
  stateCode: "KA",
  upiVpa: "acme@upi",
  selectedTypes: [{ code: "electrical", label: "Electrical" }],
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function renderCard({
  company = COMPANY,
  businessTypes = { ok: true, data: CATALOG } as Slice<BusinessTypeOption[]>,
  action = async (): Promise<ProfileActionResult> => ({
    kind: "profile",
    state: "done",
    section: "company",
  }),
}: {
  company?: typeof COMPANY;
  businessTypes?: Slice<BusinessTypeOption[]>;
  action?: (args: ActionFunctionArgs) => Promise<ProfileActionResult>;
} = {}) {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/settings",
        element: <ProfileCompanyCard company={company} businessTypes={businessTypes} />,
        action,
      },
    ],
    { initialEntries: ["/admin/settings"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

function saveButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement;
}

afterEach(() => {
  window.localStorage.clear();
  cleanup();
});

describe("ProfileCompanyCard: fields and dirty state", () => {
  it("loads the saved company, shows the locked state and disables Save until dirty", () => {
    renderCard();

    expect(screen.getByLabelText("Company name")).toHaveValue("Rao Sharma Electricals");
    expect(screen.getByLabelText("UPI ID")).toHaveValue("acme@upi");
    expect(screen.getByLabelText("GSTIN")).toHaveValue("29ABCDE1234F1Z5");
    expect(screen.getByLabelText("Address")).toHaveValue("12 MG Road");
    expect(screen.getByText("KA")).toBeInTheDocument();
    expect(screen.getByText("Set when your company was created.")).toBeInTheDocument();
    expect(document.querySelector('input[name="stateCode"]')).toBeNull();
    expect(screen.getByText("1 of 10")).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Company name"), {
      target: { value: "Rao Sharma Electricals Pvt Ltd" },
    });
    expect(saveButton()).toBeEnabled();

    fireEvent.change(screen.getByLabelText("Company name"), {
      target: { value: "Rao Sharma Electricals" },
    });
    expect(saveButton()).toBeDisabled();
  });

  it("shows Not set when the company has no state code", () => {
    renderCard({ company: { ...COMPANY, stateCode: "" } });
    expect(screen.getByText("Not set")).toBeInTheDocument();
  });

  it("treats chip changes as dirty regardless of selection order and returns when reversed", () => {
    renderCard();
    const electrical = screen.getByLabelText("Electrical") as HTMLInputElement;
    const hvac = screen.getByLabelText("HVAC") as HTMLInputElement;
    expect(electrical.checked).toBe(true);
    expect(hvac.checked).toBe(false);

    fireEvent.click(electrical);
    expect(saveButton()).toBeEnabled();
    fireEvent.click(electrical);
    expect(saveButton()).toBeDisabled();

    fireEvent.click(hvac);
    expect(saveButton()).toBeEnabled();
    expect(screen.getByText("2 of 10")).toBeInTheDocument();
  });

  it("appends a saved type the catalog does not know so it stays visible and checked", () => {
    renderCard({
      company: {
        ...COMPANY,
        selectedTypes: [
          { code: "electrical", label: "Electrical" },
          { code: "legacy", label: "Legacy type" },
        ],
      },
    });
    expect(screen.getByLabelText("Legacy type")).toBeChecked();
  });
});

describe("ProfileCompanyCard: cap and catalog failure", () => {
  it("blocks an eleventh chip and re-enables it after one is unticked", () => {
    const eleven = CATALOG.concat(
      Array.from({ length: 8 }, (_unused, index) => ({
        code: `type_${index}`,
        label: `Type ${index}`,
      })),
    );
    renderCard({
      company: { ...COMPANY, selectedTypes: eleven.slice(0, 10) },
      businessTypes: { ok: true, data: eleven },
    });

    expect(screen.getByText("10 of 10")).toBeInTheDocument();
    const eleventh = screen.getByLabelText("Type 7") as HTMLInputElement;
    expect(eleventh.checked).toBe(false);
    expect(eleventh).toBeDisabled();

    // Even a direct change event cannot push past the cap.
    fireEvent.change(eleventh, { target: { checked: true } });
    expect(screen.getByText("10 of 10")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Electrical"));
    expect(screen.getByText("9 of 10")).toBeInTheDocument();
    expect(screen.getByLabelText("Type 7")).toBeEnabled();
  });

  it("shows the failed-catalog notice and omits the ready marker when no chips exist", async () => {
    const form = deferred<FormData>();
    renderCard({
      company: { ...COMPANY, selectedTypes: [] },
      businessTypes: { ok: false },
      action: async ({ request }) => {
        form.resolve(await request.formData());
        return { kind: "profile", state: "done", section: "company" };
      },
    });

    expect(screen.getByText(/Could not load the full list/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(document.querySelector('input[name="businessTypesReady"]')).toBeNull();

    fireEvent.change(screen.getByLabelText("Address"), { target: { value: "13 MG Road" } });
    fireEvent.click(saveButton());

    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    const received = await form.promise;
    expect(received.get("intent")).toBe("profile-company");
    expect(received.get("businessTypesReady")).toBeNull();
    expect(received.getAll("businessTypeCodes")).toEqual([]);
  });
});

describe("ProfileCompanyCard: submitting and errors", () => {
  it("posts every field and every chosen type, showing Saving… then Saved.", async () => {
    const gate = deferred<ProfileActionResult>();
    const form = deferred<FormData>();
    renderCard({
      action: async ({ request }) => {
        form.resolve(await request.formData());
        return gate.promise;
      },
    });

    fireEvent.change(screen.getByLabelText("Company name"), {
      target: { value: "New Name" },
    });
    fireEvent.change(screen.getByLabelText("Address"), { target: { value: "" } });
    fireEvent.click(screen.getByLabelText("HVAC"));
    fireEvent.click(saveButton());

    expect(await screen.findByRole("button", { name: "Saving…" })).toBeDisabled();
    const received = await form.promise;
    expect(received.get("intent")).toBe("profile-company");
    expect(received.get("companyName")).toBe("New Name");
    expect(received.get("address")).toBe("");
    expect(received.get("businessTypesReady")).toBe("1");
    expect(received.getAll("businessTypeCodes")).toEqual(["electrical", "hvac"]);

    gate.resolve({ kind: "profile", state: "done", section: "company" });
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
  });

  it("shows and focuses the action's error for the company section only", async () => {
    renderCard({
      action: async () => ({
        kind: "profile",
        state: "error",
        section: "company",
        message: "Pick at least one business type.",
      }),
    });

    fireEvent.change(screen.getByLabelText("Address"), { target: { value: "New" } });
    fireEvent.click(saveButton());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Pick at least one business type.");
    expect(document.activeElement).toBe(alert);
  });

  it("ignores a result meant for another card", async () => {
    renderCard({
      action: async () => ({
        kind: "profile",
        state: "error",
        section: "details",
        message: "Wrong card",
      }),
    });

    fireEvent.change(screen.getByLabelText("Address"), { target: { value: "New" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
