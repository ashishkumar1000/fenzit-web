import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { cleanup, configure, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { RouteError } from "./RouteError";

configure({ asyncUtilTimeout: 3000 });

function setClipboard(value: unknown): void {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}

function renderFailure(thrown: unknown): void {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        loader: () => {
          throw thrown;
        },
        element: <p>Loaded</p>,
        errorElement: <RouteError />,
        HydrateFallback: () => <p>Loading</p>,
      },
    ],
    { initialEntries: ["/admin/company/payroll"] },
  );
  render(<RouterProvider router={router} />);
}

let quiet: ReturnType<typeof spyOn>;
const originalSessionDescriptor = Object.getOwnPropertyDescriptor(window, "sessionStorage");

beforeEach(() => {
  quiet = spyOn(console, "error").mockImplementation(() => undefined);
  sessionStorage.clear();
});

afterEach(() => {
  quiet.mockRestore();
  cleanup();
  sessionStorage.clear();
  setClipboard(undefined);
  if (originalSessionDescriptor !== undefined) {
    Object.defineProperty(window, "sessionStorage", originalSessionDescriptor);
  }
});

describe("RouteError: copy and thrown-value fallbacks", () => {
  it("shows the failed copy state when the clipboard write rejects", async () => {
    setClipboard({ writeText: () => Promise.reject(new Error("refused")) });
    renderFailure(new Response(null, { status: 500 }));

    fireEvent.click(await screen.findByRole("button", { name: "Copy details" }));
    expect(await screen.findByRole("button", { name: "Copy failed" })).toBeTruthy();
    expect(screen.getByText(/We could not copy the details/)).toBeTruthy();
  });

  it("copies a thrown string as the message", async () => {
    let copied = "";
    setClipboard({
      writeText: (text: string) => {
        copied = text;
        return Promise.resolve();
      },
    });
    renderFailure("plain string failure");

    fireEvent.click(await screen.findByRole("button", { name: "Copy details" }));
    await screen.findByRole("button", { name: "Copied" });
    expect(copied).toContain("Message: plain string failure");
  });

  it("copies a thrown plain object as JSON", async () => {
    let copied = "";
    setClipboard({
      writeText: (text: string) => {
        copied = text;
        return Promise.resolve();
      },
    });
    renderFailure({ detail: "object failure" });

    fireEvent.click(await screen.findByRole("button", { name: "Copy details" }));
    await screen.findByRole("button", { name: "Copied" });
    expect(copied).toContain('Message: {"detail":"object failure"}');
  });

  it("falls back to String when a thrown object cannot be serialised", async () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    let copied = "";
    setClipboard({
      writeText: (text: string) => {
        copied = text;
        return Promise.resolve();
      },
    });
    renderFailure(circular);

    fireEvent.click(await screen.findByRole("button", { name: "Copy details" }));
    await screen.findByRole("button", { name: "Copied" });
    expect(copied).toContain("Message: [object Object]");
  });

  it("renders safely when the stored attempt record is corrupt", async () => {
    sessionStorage.setItem("fenzit:recovery-attempts:/admin/company/payroll", "{not json");
    renderFailure(new Response(null, { status: 500 }));

    expect(
      await screen.findByRole("heading", { name: "This page did not finish loading." }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("keeps the retry working when session storage refuses writes", async () => {
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      value: {
        length: 0,
        clear: () => {},
        getItem: () => null,
        key: () => null,
        removeItem: () => {},
        setItem: () => {
          throw new DOMException("refused", "SecurityError");
        },
      },
    });
    renderFailure(new Response(null, { status: 500 }));

    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { name: "This page did not finish loading." }),
    ).toBeTruthy();
  });
});
