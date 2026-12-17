import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AddCustomerControl } from "./AddCustomerDialog";
import { adminCustomersAction } from "../adminBrowseLoaders";
import { writeSession } from "../../../services/session";
import type { CountryCode } from "../../../services/countryCodes";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";

// The Add Customer dialog: the button opens a fresh form each time, the phone
// field keeps only digits and the Save button explains why it is off, the
// save posts through the page's action (one POST /customers) with the trimmed
// fields, success shows only the minted code, a duplicate shows the specific
// copy, and the dialog locks its Esc/backdrop dismissals while posting.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

const COUNTRIES: CountryCode[] = [
  { dialCode: "+91", countryName: "India", iso2: "IN" },
  { dialCode: "+1", countryName: "United States", iso2: "US" },
];

let createRespond: () => Response | Promise<Response>;

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Beta" });
  createRespond = () => jsonResponse({ id: "c-1", name: "Asha", customerCode: "CST-009" }, 201);
  setRespond((url) => {
    if (url.endsWith("/users/me")) {
      return jsonResponse({
        id: "u-owner",
        role: "company_admin",
        name: "Beta Yela",
        platformAdmin: false,
        email: "beta@example.com",
        countryCode: "+91",
        phoneNumber: "9900000001",
        employeeCode: null,
        status: "active",
        tenant: { id: "t-1" },
      });
    }
    if (url.endsWith("/api/v1/customers")) return createRespond();
    throw new TypeError(`offline in tests: ${url}`);
  });
});

afterEach(() => {
  cleanup();
  restoreFetchMock();
  window.localStorage.clear();
});

function renderDialog(countries: CountryCode[] | undefined): void {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <AddCustomerControl countries={countries} />,
        action: adminCustomersAction,
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
}

function openDialog(): HTMLDialogElement {
  fireEvent.click(screen.getByRole("button", { name: "Add Customer" }));
  const dialog = screen.getByRole("dialog", { name: "Add Customer" }) as HTMLDialogElement;
  expect(dialog.open).toBe(true);
  return dialog;
}

function fillRequired(name = "Asha", phone = "9876543210"): void {
  fireEvent.change(screen.getByLabelText("Customer Name"), { target: { value: name } });
  fireEvent.change(screen.getByLabelText("Phone Number"), { target: { value: phone } });
}

describe("AddCustomerDialog: opening and validation", () => {
  it("opens an empty labelled form with the dial-code list and the copy promise", () => {
    renderDialog(COUNTRIES);
    const button = screen.getByRole("button", { name: "Add Customer" });
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.queryByRole("heading", { name: "Add Customer" })).toBeNull();

    openDialog();
    expect(screen.getByRole("heading", { level: 3, name: "Add Customer" })).toBeInTheDocument();
    expect(screen.getByText(/Each customer must have a unique phone number/)).toBeInTheDocument();
    expect(screen.getByLabelText("Customer Name")).toHaveValue("");
    expect(screen.getByLabelText("Phone Number")).toHaveValue("");
    expect(screen.getByLabelText("Address (Optional)")).toHaveValue("");
    expect(screen.getByLabelText("City (Optional)")).toHaveValue("");
    expect(screen.getByLabelText("Country Code")).toHaveValue("+91");
    expect(
      within(screen.getByLabelText("Country Code")).getByRole("option", {
        name: "United States (+1)",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Customer" })).toBeDisabled();
  });

  it("says why Save is off, strips non-digits from phone, and enables at six digits", () => {
    renderDialog(COUNTRIES);
    openDialog();
    expect(screen.getByText("Please enter the customer's name.")).toBeInTheDocument();
    const save = screen.getByRole("button", { name: "Save Customer" });

    fireEvent.change(screen.getByLabelText("Customer Name"), { target: { value: "   " } });
    expect(save).toBeDisabled();
    expect(screen.getByText("Please enter the customer's name.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Customer Name"), { target: { value: "Asha" } });
    expect(save).toBeDisabled();
    expect(
      screen.getByText("Please enter a valid phone number with 6 to 15 digits."),
    ).toBeInTheDocument();

    const phone = screen.getByLabelText("Phone Number") as HTMLInputElement;
    fireEvent.change(phone, { target: { value: "12ab34-56" } });
    expect(phone.value).toBe("123456");
    expect(save).toBeEnabled();
    expect(screen.queryByText("Please enter a valid phone number with 6 to 15 digits.")).toBeNull();
  });

  it("renders no form when the country list never arrived", () => {
    renderDialog(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Add Customer" }));
    expect(screen.queryByRole("heading", { name: "Add Customer" })).toBeNull();
    expect(screen.queryByLabelText("Customer Name")).toBeNull();
  });
});

describe("AddCustomerDialog: saving and errors", () => {
  it("posts the trimmed required fields once, shows only the code, and remounts clean", async () => {
    renderDialog(COUNTRIES);
    openDialog();
    fillRequired("  Asha  ", "9876543210");
    fireEvent.change(screen.getByLabelText("Country Code"), { target: { value: "+1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Customer" }));

    expect(
      await screen.findByRole("heading", { name: "Customer Added Successfully" }),
    ).toBeInTheDocument();
    const saved = screen.getByRole("status");
    expect(saved).toHaveTextContent("Customer details saved successfully.");
    expect(saved).toHaveTextContent("Customer Code: CST-009");
    expect(screen.queryByRole("heading", { name: "Add Customer" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save Customer" })).toBeNull();

    const posts = sentRequests().filter((r) => r.url.endsWith("/api/v1/customers"));
    expect(posts).toHaveLength(1);
    expect(posts[0]?.method).toBe("POST");
    expect(posts[0]?.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(posts[0]?.body).toEqual({
      name: "Asha",
      countryCode: "+1",
      phoneNumber: "9876543210",
    });

    const dialog = screen.getByRole("dialog", { name: "Add Customer" }) as HTMLDialogElement;
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(dialog.open).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Add Customer" }));
    expect(screen.getByRole("heading", { name: "Add Customer" })).toBeInTheDocument();
    expect(screen.queryByText("Customer Code: CST-009")).toBeNull();
    expect(screen.getByLabelText("Customer Name")).toHaveValue("");
    expect(screen.getByLabelText("Phone Number")).toHaveValue("");
  });

  it("keeps the form and names a duplicate phone as the company's existing customer", async () => {
    createRespond = () =>
      jsonResponse({ error_code: "DUPLICATE_RESOURCE", message: "duplicate" }, 409);
    renderDialog(COUNTRIES);
    openDialog();
    fillRequired();
    fireEvent.change(screen.getByLabelText("Address (Optional)"), {
      target: { value: "12 Park Street" },
    });
    fireEvent.change(screen.getByLabelText("City (Optional)"), { target: { value: "Pune" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Customer" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "This phone number is already added as a customer in your company.",
    );
    expect(screen.getByRole("heading", { name: "Add Customer" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Customer" })).toBeEnabled();
    expect(screen.getByLabelText("Customer Name")).toHaveValue("Asha");
    const posts = sentRequests().filter((r) => r.url.endsWith("/api/v1/customers"));
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toEqual({
      name: "Asha",
      countryCode: "+91",
      phoneNumber: "9876543210",
      address: "12 Park Street",
      city: "Pune",
    });
  });
});

describe("AddCustomerDialog: dismissal and posting lock", () => {
  it("allows an idle Esc cancel and backdrop click, and Cancel closes", () => {
    renderDialog(COUNTRIES);
    const dialog = openDialog();
    expect(dialog.dispatchEvent(new Event("cancel", { cancelable: true }))).toBe(true);
    fireEvent.click(dialog);
    expect(dialog.open).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Add Customer" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(dialog.open).toBe(false);
  });

  it("locks Esc and backdrop while saving and says Saving… with the busy flag", async () => {
    let release: (value: Response) => void = () => {};
    createRespond = () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      });
    renderDialog(COUNTRIES);
    const dialog = openDialog();
    fillRequired();
    fireEvent.click(screen.getByRole("button", { name: "Save Customer" }));

    const saving = await screen.findByRole("button", { name: "Saving…" });
    expect(saving).toBeDisabled();
    expect(saving).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(dialog.dispatchEvent(new Event("cancel", { cancelable: true }))).toBe(false);
    fireEvent.click(dialog);
    expect(dialog.open).toBe(true);
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(1);

    await act(async () => {
      release(jsonResponse({ id: "c-1", name: "Asha", customerCode: "CST-010" }, 201));
    });
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Customer Added Successfully" }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Customer Code: CST-010");
  });
});
