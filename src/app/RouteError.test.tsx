import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { RouteError } from "./RouteError";
import { routes } from "./routes";

/**
 * The recovery surface is the app's last line: it must never show a stack
 * trace, must never offer a button that cannot help, and must always say what
 * happened in plain English. These tests stand in the owner's shoes — signed
 * out, out of access, offline, retrying a failing loader — not in the happy
 * path of a component.
 */

function setOnline(value: boolean): void {
  Object.defineProperty(navigator, "onLine", { value, configurable: true });
}

function setClipboard(value: unknown): void {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}

function CrashOnRender({ message }: { message: string }): null {
  throw new Error(message);
}

function renderAt(
  path: string,
  behaviour: { loader?: () => unknown; crash?: string } = {},
): ReturnType<typeof createMemoryRouter> {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        loader: behaviour.loader,
        element:
          behaviour.crash === undefined ? (
            <p>Loaded</p>
          ) : (
            <CrashOnRender message={behaviour.crash} />
          ),
        errorElement: <RouteError />,
        HydrateFallback: () => <p>Loading</p>,
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

// `router.test.tsx` raised these for the same reason: the 1s default flakes
// once under the full parallel suite, and a red recovery test must mean a real
// regression, not a slow machine.
configure({ asyncUtilTimeout: 3000 });

function renderEmbeddedAt(path: string): void {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: <CrashOnRender message="boom" />,
        errorElement: <RouteError embedded />,
        HydrateFallback: () => <p>Loading</p>,
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
}

const thrown =
  (status: number, statusText = "") =>
  () => {
    throw new Response(null, { status, statusText });
  };

let quiet: ReturnType<typeof spyOn>;

beforeEach(() => {
  // A render crash is expected in most tests; React's report is noise here.
  quiet = spyOn(console, "error").mockImplementation(() => undefined);
  sessionStorage.clear();
  setOnline(true);
});

afterEach(() => {
  quiet.mockRestore();
  cleanup();
  sessionStorage.clear();
  setOnline(true);
  setClipboard(undefined);
});

describe("RouteError — what the owner reads", () => {
  it("explains a render crash without showing the error text", async () => {
    const raw = "Cannot read properties of undefined (reading 'ok')";
    renderAt("/pricing", { crash: raw });

    expect(
      await screen.findByRole("heading", { name: "This page did not finish loading." }),
    ).toBeTruthy();
    expect(screen.getByText("That is on us, not on you. Try again in a moment.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to home" }).getAttribute("href")).toBe("/");
    // The message is developer material: it may live in the dev details, never
    // in the prose a user reads.
    for (const node of document.querySelectorAll("h1, h2, p")) {
      expect(node.textContent ?? "").not.toContain(raw);
      expect(node.textContent ?? "").not.toContain("TypeError");
    }
  });

  it("changes the reassurance and the exit inside the console", async () => {
    renderEmbeddedAt("/admin/company/payroll");

    expect(
      await screen.findByText("Nothing you already saved is affected. Try again in a moment."),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Console" }).getAttribute("href")).toBe(
      "/admin",
    );
  });

  it("does not send a failed console boot back into the route that failed", async () => {
    renderAt("/admin", { loader: thrown(500) });

    expect(
      await screen.findByRole("heading", { name: "This page did not finish loading." }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to home" }).getAttribute("href")).toBe("/");
    expect(screen.queryByRole("link", { name: "Back to Console" })).toBeNull();
  });

  it("still names a human when access is refused", async () => {
    renderAt("/admin/reports", { loader: thrown(403, "Forbidden") });

    const support = await screen.findByText(/If you think this is wrong/);
    expect(support.textContent).toContain("hello@fenzit.com");
    expect(support.textContent).toMatch(/ERR-[0-9A-F]{6}/);
  });

  it("names the address, not a retry, for a 404", async () => {
    renderAt("/admin/company/payroll", { loader: thrown(404, "Not Found") });

    expect(await screen.findByRole("heading", { name: "This page is not here." })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("sends an ended session to sign in, not to a retry loop", async () => {
    renderAt("/admin", { loader: thrown(401, "Unauthorized") });

    expect(await screen.findByRole("heading", { name: "Your session has ended." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in again" }).getAttribute("href")).toBe("/login");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("refuses a retry the user cannot make true", async () => {
    renderAt("/admin/reports", { loader: thrown(403, "Forbidden") });

    expect(
      await screen.findByRole("heading", { name: "You do not have access to this page." }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("says the user is offline when that is the real cause", async () => {
    setOnline(false);
    renderAt("/", { crash: "boom" });

    expect(await screen.findByRole("heading", { name: "You are offline." })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});

describe("RouteError — recovery behaviour", () => {
  it("re-runs a loader that failed and shows the page when it works", async () => {
    let calls = 0;
    const loader = () => {
      calls += 1;
      if (calls === 1) throw new Response(null, { status: 500 });
      return null;
    };
    renderAt("/admin/company/payroll", { loader });

    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Loaded")).toBeTruthy();
    expect(calls).toBe(2);
  });

  it("counts retries pressed in the UI and then offers a human", async () => {
    renderAt("/admin/company/payroll", { loader: thrown(500) });

    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    // The button is disabled while the revalidation runs, so a second tap can
    // only count as a new attempt once the first one has settled.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Try again" }).hasAttribute("disabled")).toBe(
        false,
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    const support = await screen.findByText(/Still not loading\?/);
    expect(support.textContent).toContain("hello@fenzit.com");
    expect(support.textContent).toMatch(/ERR-[0-9A-F]{6}/);

    const stored = sessionStorage.getItem("fenzit:recovery-attempts:/admin/company/payroll");
    expect(JSON.parse(stored ?? "{}").count).toBe(2);
  });

  it("forgets the attempts after the retry window, so a later failure is fresh", async () => {
    sessionStorage.setItem(
      "fenzit:recovery-attempts:/admin/company/payroll",
      JSON.stringify({ count: 2, at: Date.now() - 61_000 }),
    );
    renderAt("/admin/company/payroll", { loader: thrown(500) });

    await screen.findByRole("heading", { name: "This page did not finish loading." });
    expect(screen.queryByText(/Still not loading\?/)).toBeNull();
  });

  it("copies a report with the code, the page and the time", async () => {
    const writeText = (text: string) => {
      copied = text;
      return Promise.resolve();
    };
    let copied = "";
    setClipboard({ writeText });
    renderAt("/admin/company/payroll", { loader: thrown(500) });

    fireEvent.click(await screen.findByRole("button", { name: "Copy details" }));

    expect(copied).toContain("Problem code: ERR-");
    expect(copied).toContain("Page: /admin/company/payroll");
    expect(copied).toContain("Time: ");
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
  });

  it("keeps the copy button usable when the browser has no clipboard", async () => {
    setClipboard(undefined);
    renderAt("/", { loader: thrown(500) });

    const button = await screen.findByRole("button", { name: "Copy details" });
    expect(() => fireEvent.click(button)).not.toThrow();
    // Failing silently is not allowed: say so and name the human path.
    expect(await screen.findByRole("button", { name: "Copy failed" })).toBeTruthy();
    expect(screen.getByText(/We could not copy the details/)).toBeTruthy();
  });

  it("reloads the document when the render itself failed", async () => {
    const reload = spyOn(window.location, "reload").mockImplementation(() => undefined);
    renderAt("/pricing", { crash: "boom" });

    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(reload).toHaveBeenCalledTimes(1);
    reload.mockRestore();
  });

  it("keeps one code for the same failure and a different one elsewhere", async () => {
    renderAt("/pricing", { crash: "boom" });
    await screen.findByRole("heading", { name: "This page did not finish loading." });
    const code = document.body.textContent?.match(/ERR-[0-9A-F]{6}/)?.[0];
    expect(code).toBeTruthy();
    cleanup();

    renderAt("/pricing", { crash: "boom" });
    await screen.findByRole("heading", { name: "This page did not finish loading." });
    expect(document.body.textContent).toContain(code ?? "missing");

    cleanup();
    renderAt("/pricing", { crash: "a different failure" });
    await screen.findByRole("heading", { name: "This page did not finish loading." });
    expect(document.body.textContent).not.toContain(code ?? "missing");
  });

  it("renders without the wordmark bar when embedded in a console section", async () => {
    renderEmbeddedAt("/admin/company/payroll");

    await screen.findByRole("heading", { name: "This page did not finish loading." });
    expect(document.querySelector("header")).toBeNull();
    // The console shell already owns the page landmark and the h1.
    expect(document.querySelector("main")).toBeNull();
    expect(screen.getByRole("heading", { level: 2 })).toBeTruthy();
  });

  it("does not send a failed sign-in back into the sign-in page", async () => {
    renderAt("/login", { loader: thrown(401, "Unauthorized") });

    expect(await screen.findByRole("heading", { name: "Your session has ended." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to home" }).getAttribute("href")).toBe("/");
    expect(screen.queryByRole("link", { name: "Sign in again" })).toBeNull();
  });

  it("moves focus to the explanation, not the top of the document", async () => {
    renderAt("/admin", { crash: "boom" });

    const heading = await screen.findByRole("heading", {
      name: "This page did not finish loading.",
    });
    expect(document.activeElement).toBe(heading);
  });
});

describe("route wiring", () => {
  it("gives every console section its own boundary, so the shell survives", () => {
    const root = routes[0];
    expect(root.errorElement).toBeTruthy();
    const admin = (root.children ?? []).find((child) => child.path === "/admin");
    expect(admin?.errorElement).toBeTruthy();
    const children = admin?.children ?? [];
    expect(children.length).toBeGreaterThan(5);
    for (const child of children) {
      expect(child.errorElement, `section ${child.path ?? "(index)"} has no boundary`).toBeTruthy();
      // The embedded flag is what keeps the shell: a full-page boundary inside
      // the console would double the chrome and claim the whole viewport.
      expect(
        embeddedFlag(child.errorElement),
        `section ${child.path ?? "(index)"} is not the embedded boundary`,
      ).toBe(true);
    }
    expect(embeddedFlag(root.errorElement)).toBeUndefined();
    expect(embeddedFlag(admin?.errorElement)).toBeUndefined();
  });
});

/** Reads the `embedded` prop off a route's error element without an `any`. */
function embeddedFlag(node: unknown): boolean | undefined {
  if (typeof node !== "object" || node === null || !("props" in node)) return undefined;
  return (node as { props?: { embedded?: boolean } }).props?.embedded;
}
