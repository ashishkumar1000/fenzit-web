import { describe, expect, it } from "bun:test";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { readSession } from "../services/session";
import { jsonResponse, setRespond } from "../testing/fetchMock";
import {
  READY_PARSE,
  apiError,
  commitAttempts,
  commitKeys,
  confirmDialog,
  confirmImport,
  countsOf,
  importApi,
  openImportPage,
  renderImportPage,
  rowResult,
  setUpImportPageTests,
  settle,
  uploadSheet,
} from "../testing/employeeImportPageKit";

// The Import page's own states beyond the happy path: a loader that fails or
// finds a dead token, the two commit refusals the owner can meet (a lapsed
// plan, another batch still running), the idempotency key's two edges and both
// unsaved-work dialogs. The review table itself is covered beside its
// components; these tests drive the real route.

setUpImportPageTests();

describe("AdminEmployeeImportPage: loading and leaving", () => {
  it("a loader failure keeps the page's frame and says so", async () => {
    importApi.offices = () => apiError(500, "INTERNAL_ERROR");
    renderImportPage();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We could not load the import page");
    expect(screen.getByRole("navigation", { name: "Page location" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled();
    expect(screen.queryByRole("heading", { name: "Step 1 · Download the Excel file" })).toBeNull();
  });

  it("a dead token on this page's own loader sends the user to sign in and clears the session", async () => {
    importApi.offices = () => apiError(401, "UNAUTHORIZED");
    const router = renderImportPage();
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(readSession()).toBeNull();
  });

  it("an in-app navigation away is blocked while rows are unsaved", async () => {
    const router = await openImportPage();
    await uploadSheet(READY_PARSE);

    act(() => {
      void router.navigate("/admin/help");
    });
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Leave this page?")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Go back and continue editing" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(router.state.location.pathname).toBe("/admin/company/employees/import");

    act(() => {
      void router.navigate("/admin/help");
    });
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Leave page" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/help"));
  });
});

describe("AdminEmployeeImportPage: template download failures", () => {
  it("keeps the upload step usable and shows the mapped error when the template cannot be downloaded", async () => {
    await openImportPage();
    let release: (response: Response) => void = () => undefined;
    setRespond(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Download Excel file" }));
    expect(screen.getByRole("button", { name: "Downloading…" })).toBeDisabled();
    release(apiError(404, "RESOURCE_NOT_FOUND"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not find this information. It may have been removed.",
    );
    expect(screen.getByRole("button", { name: "Download Excel file" })).toBeEnabled();
    expect(
      screen.getByRole("heading", { name: "Step 1 · Download the Excel file" }),
    ).toBeInTheDocument();
  });
});

describe("AdminEmployeeImportPage: the unsaved review", () => {
  it("warns the browser before a tab close, but only while rows are unsaved", async () => {
    await openImportPage();

    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    await uploadSheet(READY_PARSE);
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it("Upload another file asks first, and Stay keeps the reviewed rows", async () => {
    await openImportPage();
    await uploadSheet(READY_PARSE);

    fireEvent.click(screen.getByRole("button", { name: "Upload another file" }));
    const dialog = confirmDialog();
    expect(within(dialog).getByText("Upload another file?")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Go back and continue editing" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { name: "Review employee details" })).toBeInTheDocument();
  });

  it("discarding goes back to the upload step and shows the history again", async () => {
    await openImportPage();
    await uploadSheet(READY_PARSE);

    fireEvent.click(screen.getByRole("button", { name: "Upload another file" }));
    fireEvent.click(
      within(confirmDialog()).getByRole("button", {
        name: "Discard changes and upload another file",
      }),
    );

    expect(
      await screen.findByRole("heading", { name: "Step 1 · Download the Excel file" }),
    ).toBeVisible();
    expect(screen.getByRole("heading", { name: "Previous imports" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Review employee details" })).toBeNull();
  });
});

describe("AdminEmployeeImportPage: a refused commit", () => {
  it("a lapsed plan's refusal is visible after the dialog closes, and nothing is imported", async () => {
    const router = await openImportPage();
    await uploadSheet(READY_PARSE);
    importApi.commit = () => apiError(402, "SUBSCRIPTION_EXPIRED");

    confirmImport();

    const notice = await screen.findByText(/Your company's plan has ended/);
    expect(notice).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(router.state.location.pathname).toBe("/admin/company/employees/import");
    expect(commitKeys()).toHaveLength(1);
  });

  it("another running import closes the dialog and asks the owner to wait", async () => {
    const router = await openImportPage();
    await uploadSheet(READY_PARSE);
    importApi.commit = () => apiError(409, "IMPORT_ALREADY_RUNNING");

    confirmImport();

    const notice = await screen.findByText(/Another employee import is already running/);
    expect(notice).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(router.state.location.pathname).toBe("/admin/company/employees/import");
    expect(commitKeys()).toHaveLength(1);
  });

  it("a dead session at commit sends the owner to sign in", async () => {
    const router = await openImportPage();
    await uploadSheet(READY_PARSE);
    importApi.commit = () => apiError(401, "UNAUTHORIZED");

    confirmImport();

    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(readSession()).toBeNull();
  });

  it("a successful commit goes to the batch page without the leave warning", async () => {
    const router = await openImportPage();
    await uploadSheet(READY_PARSE);
    const batchId = "11111111-1111-4111-8111-111111111111";
    importApi.commit = () => jsonResponse({ batchId, total: 1, pending: 1, skipped: 0 });

    confirmImport();

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/admin/company/employees/import/${batchId}`),
    );
    expect(
      await screen.findByRole("heading", { name: "Employees added successfully" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("retrying the same confirm attempt keeps the invite mode and reuses its key", async () => {
    await openImportPage();
    await uploadSheet(READY_PARSE);
    importApi.commit = () => apiError(500, "INTERNAL_ERROR");

    fireEvent.click(screen.getByRole("button", { name: /^Add 1 employee/ }));
    const dialog = confirmDialog();
    fireEvent.click(within(dialog).getByRole("radio", { name: /Send later/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: /^Add 1 employee/ }));
    await screen.findByText(/Please try again in a few moments/);

    // The refusal closed the dialog; reopening must not quietly flip the mode
    // back to Send now, because that would change the fingerprint and key.
    fireEvent.click(screen.getByRole("button", { name: /^Add 1 employee/ }));
    expect(within(confirmDialog()).getByRole("radio", { name: /Send later/ })).toBeChecked();
    fireEvent.click(within(confirmDialog()).getByRole("button", { name: /^Add 1 employee/ }));
    await waitFor(() => expect(commitKeys()).toHaveLength(2));

    const [first, second] = commitAttempts();
    expect(first.key).not.toBeNull();
    expect(second.key).toBe(first.key);
    expect(first.inviteMode).toBe("later");
    expect(second.inviteMode).toBe("later");
  });

  it("a fixed row is a new attempt, so the key changes", async () => {
    await openImportPage();
    await uploadSheet(READY_PARSE);
    importApi.commit = () => apiError(500, "INTERNAL_ERROR");
    confirmImport();
    await screen.findByText(/Please try again in a few moments/);

    // Fix the mobile number: this re-checks the rows and changes the fingerprint.
    fireEvent.click(screen.getByRole("button", { name: "Mobile number, row 2" }));
    const input = screen.getByRole("textbox", { name: "Mobile number, row 2" });
    fireEvent.change(input, { target: { value: "9000000099" } });
    fireEvent.keyDown(input, { key: "Enter" });
    const results = [rowResult(2, "ready")];
    importApi.validate = () => jsonResponse({ results, counts: countsOf(results) });
    await settle();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Add 1 employee/ })).toBeEnabled(),
    );
    confirmImport();
    await waitFor(() => expect(commitKeys()).toHaveLength(2));
    expect(commitKeys()[1]).not.toBe(commitKeys()[0]);
  });

  // Defensive rather than reachable: the page sends one key only while the
  // fingerprint is unchanged, so this guards the server's contract, not a flow.
  it("a reused-key refusal drops the key, so the next confirm starts a fresh attempt", async () => {
    await openImportPage();
    await uploadSheet(READY_PARSE);
    importApi.commit = () => apiError(409, "IDEMPOTENCY_KEY_REUSED");

    confirmImport();
    await screen.findByText(/Some employee details have changed/);

    importApi.commit = () => apiError(500, "INTERNAL_ERROR");
    confirmImport();
    await waitFor(() => expect(commitKeys()).toHaveLength(2));
    expect(commitKeys()[1]).not.toBe(commitKeys()[0]);
  });
});
