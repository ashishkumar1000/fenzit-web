import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { deleteAccountAction } from "../features/account-deletion/deletionAction";
import { PHONE_HINT } from "../features/account-deletion/deletionInput";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";
import { DeleteAccountPage } from "./DeleteAccountPage";

/**
 * The public /delete-account page: step one asks for the mobile number, step
 * two verifies a code and records the irreversible-data warning, and a
 * received request shows the fixed confirmation copy. Errors stay on the step
 * that failed and the wire body comes from the real action.
 */

function renderPage() {
  const router = createMemoryRouter(
    [
      {
        path: "/delete-account",
        element: <DeleteAccountPage />,
        action: deleteAccountAction,
      },
    ],
    { initialEntries: ["/delete-account"] },
  );
  render(<RouterProvider router={router} />);
  return { router };
}

function codeSent(): Response {
  return jsonResponse({ otp_session_id: "sess-del-1", expires_at: "2026-12-17T10:05:00Z" });
}

function phoneInput(): HTMLInputElement {
  return screen.getByLabelText("Mobile number (+91)") as HTMLInputElement;
}

function confirmBox(): HTMLElement {
  return screen.getByRole("checkbox", {
    name: "I understand that approved deletion cannot be undone.",
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  setRespond((url) => {
    if (url.endsWith("/auth/otp/send")) return codeSent();
    if (url.endsWith("/account-deletion/requests")) return new Response(null, { status: 204 });
    return jsonResponse({});
  });
});
afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
});

describe("DeleteAccountPage: the explanation and phone step", () => {
  it("explains what happens, keeps the public page copy, and starts on the phone form", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "Delete your Fenzit account" })).toBeInTheDocument();
    for (const heading of [
      "What happens next",
      "If you are an employee",
      "If you own a company",
      "What we keep",
      "Send your request",
    ]) {
      expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
    }
    expect(screen.getByText(/Our team reviews every request by hand/)).toBeInTheDocument();
    expect(screen.getByText(/If you send a second request while one is open/)).toBeInTheDocument();
    expect(phoneInput().required).toBe(true);
    expect(phoneInput()).toHaveAttribute("placeholder", "98765 43210");
    expect(phoneInput()).toHaveAttribute("aria-describedby", "phone-hint");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the phone hint as an alert linked to the field on a malformed number", async () => {
    renderPage();
    fireEvent.change(phoneInput(), { target: { value: "12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(PHONE_HINT);
    expect(phoneInput()).toHaveAttribute("aria-invalid", "true");
    expect(phoneInput()).toHaveAttribute("aria-describedby", "phone-error");
    expect(sentRequests()).toHaveLength(0);
  });

  it("shows Sending code… and disables the button while the code request runs", async () => {
    const gate = deferred<Response>();
    setRespond((url) => (url.endsWith("/auth/otp/send") ? gate.promise : jsonResponse({})));
    renderPage();
    fireEvent.change(phoneInput(), { target: { value: "98765 43210" } });
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));

    const busy = await screen.findByRole("button", { name: "Sending code…" });
    expect(busy).toBeDisabled();
    gate.resolve(codeSent());

    expect(
      await screen.findByText(/We sent a 4-digit code to \+91 98765 43210\./),
    ).toBeInTheDocument();
    expect(sentRequests()[0]?.body).toEqual({
      countryCode: "+91",
      phoneNumber: "9876543210",
    });
  });
});

describe("DeleteAccountPage: the code step", () => {
  async function reachCodeStep(): Promise<void> {
    renderPage();
    fireEvent.change(phoneInput(), { target: { value: "98765 43210" } });
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByLabelText("Code");
  }

  it("echoes the number, carries the session and shows the irreversible warning", async () => {
    await reachCodeStep();

    expect(screen.queryByLabelText("Mobile number (+91)")).toBeNull();
    expect(screen.getByText(/We sent a 4-digit code to \+91 98765 43210\./)).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Before you send this");
    expect(screen.getByRole("note")).toHaveTextContent(
      "Once deletion is done, it cannot be undone.",
    );
    expect(confirmBox()).toBeInTheDocument();
    const code = screen.getByLabelText("Code") as HTMLInputElement;
    expect(code.maxLength).toBe(4);
    expect(code).toHaveAttribute("autocomplete", "one-time-code");
    expect(screen.getByRole("link", { name: "Use a different number" })).toHaveAttribute(
      "href",
      "/delete-account",
    );
  });

  it("keeps the session and links the error to the code field after a bad code", async () => {
    setRespond((url) => {
      if (url.endsWith("/auth/otp/send")) return codeSent();
      if (url.endsWith("/account-deletion/requests")) {
        return jsonResponse({ error_code: "INVALID_OTP", message: "x" }, 401);
      }
      return jsonResponse({});
    });
    await reachCodeStep();
    fireEvent.click(confirmBox());
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "9999" } });
    fireEvent.click(screen.getByRole("button", { name: "Send deletion request" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("That code is not right. Check it and try again.");
    expect(screen.getByLabelText("Code")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Code")).toHaveAttribute("aria-describedby", "code-error");
    expect(screen.getByText(/We sent a 4-digit code to \+91 98765 43210\./)).toBeInTheDocument();
    // The retry still carries the same session, not an empty or new one.
    expect(document.querySelector('input[name="otpSessionId"]')).toHaveValue("sess-del-1");
    expect(sentRequests().filter((req) => req.url.endsWith("/requests"))).toHaveLength(1);
  });

  it("shows Sending request… while the final submit runs, then the received state", async () => {
    const gate = deferred<Response>();
    setRespond((url) => {
      if (url.endsWith("/auth/otp/send")) return codeSent();
      if (url.endsWith("/account-deletion/requests")) return gate.promise;
      return jsonResponse({});
    });
    await reachCodeStep();
    fireEvent.click(confirmBox());
    fireEvent.change(screen.getByLabelText("Code"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "Send deletion request" }));

    const busy = await screen.findByRole("button", { name: "Sending request…" });
    expect(busy).toBeDisabled();
    gate.resolve(new Response(null, { status: 204 }));

    await waitFor(() => expect(screen.queryByLabelText("Code")).toBeNull());
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(
      "Thanks. We have received your request to delete your Fenzit account.",
    );
    expect(status).toHaveTextContent("Our team will review it and follow the rules for your role");
    expect(status).toHaveTextContent("Records we must keep for audit stay, with names removed.");
    expect(status).toHaveTextContent("If you did not send this request");
    expect(screen.queryByRole("button", { name: "Send deletion request" })).toBeNull();
    expect(screen.queryByLabelText("Mobile number (+91)")).toBeNull();
    expect(sentRequests().filter((req) => req.url.endsWith("/requests"))[0]?.body).toEqual({
      otpSessionId: "sess-del-1",
      otpCode: "1234",
    });
  });
});
