import { afterEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { AppRoadblockConfig } from "./configApi";
import { ConfigForm } from "./ConfigForm";

afterEach(cleanup);

type Submission = { method: string; url: string; form: Record<string, string> };

function baseConfig(updates: Partial<AppRoadblockConfig> = {}): AppRoadblockConfig {
  return {
    android: {
      minVersion: "1.4.2",
      message: "Please update the Fenzit app to continue.",
      storeUrl: "https://play.google.com/store/apps/details?id=com.fenzit",
    },
    ios: {
      minVersion: "1.0.0",
      message: "Please update the Fenzit app to continue.",
      storeUrl: "https://apps.apple.com/app/id0000000000",
    },
    support: { email: "help@fenzit.com", phone: "+91 92792 30451" },
    app: { maintenanceBanner: "", apiTimeoutMs: 30000 },
    lastChange: { android: null, ios: null, app: null, support: null },
    liveAndroidVersion: "1.4.3",
    ...updates,
  };
}

function renderForm(options: { tab?: "mobile" | "support"; config?: AppRoadblockConfig } = {}) {
  const tab = options.tab ?? "mobile";
  const submissions: Submission[] = [];
  const router = createMemoryRouter(
    [
      {
        path: "/admin/config",
        element: (
          <ConfigForm
            tab={tab}
            config={options.config ?? baseConfig()}
            countries={[]}
            serverErrors={{}}
            saving={false}
          />
        ),
        action: async ({ request }) => {
          const form = await request.formData();
          submissions.push({
            method: request.method,
            url: request.url,
            form: Object.fromEntries(
              [...form.entries()].map(([key, value]) => [key, String(value)]),
            ),
          });
          return null;
        },
      },
      { path: "/other", element: <p>Other page</p> },
    ],
    {
      initialEntries: [tab === "support" ? "/admin/config?tab=support" : "/admin/config"],
    },
  );
  render(<RouterProvider router={router} />);
  return { router, submissions };
}

describe("ConfigForm — unsaved navigation blocker", () => {
  it("asks before leaving a dirty form, comes back on stay, and leaves on request", async () => {
    const { router } = renderForm();
    fireEvent.change(screen.getByLabelText("Banner text"), { target: { value: "Draft" } });
    await act(async () => {});

    act(() => {
      void router.navigate("/other");
    });
    const dialog = await screen.findByRole("dialog", { name: "Leave without saving?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay and keep editing" }));

    expect(screen.queryByRole("dialog", { name: "Leave without saving?" })).toBeNull();
    expect(router.state.location.pathname).toBe("/admin/config");
    expect(screen.getByLabelText("Banner text")).toHaveValue("Draft");

    await act(async () => {});
    act(() => {
      void router.navigate("/other");
    });
    const again = await screen.findByRole("dialog", { name: "Leave without saving?" });
    fireEvent.click(within(again).getByRole("button", { name: "Leave and lose changes" }));

    expect(await screen.findByText("Other page")).toBeTruthy();
  });

  it("leaves without asking when the form is still clean", async () => {
    const { router } = renderForm();

    act(() => {
      void router.navigate("/other");
    });

    expect(await screen.findByText("Other page")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("warns the browser before closing the tab only while the form is dirty", () => {
    renderForm();

    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    fireEvent.change(screen.getByLabelText("Banner text"), { target: { value: "Draft" } });
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    const cleanAgain = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanAgain);
    expect(cleanAgain.defaultPrevented).toBe(false);
  });
});

describe("ConfigForm — a validation error on the other tab moves the admin there", () => {
  it("navigates from mobile to support directly, with no leave dialog and no request", async () => {
    const { router, submissions } = renderForm({
      config: baseConfig({
        support: { email: "not-an-email", phone: "+91 92792 30451" },
      }),
    });
    fireEvent.change(screen.getByLabelText("Banner text"), { target: { value: "Notice" } });
    await act(async () => {});

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(router.state.location.search).toBe("?tab=support"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(submissions).toHaveLength(0);
  });

  it("navigates from support to mobile directly, with no leave dialog and no request", async () => {
    const base = baseConfig();
    const { router, submissions } = renderForm({
      tab: "support",
      config: baseConfig({ android: { ...base.android, minVersion: "1.4" } }),
    });
    fireEvent.change(screen.getByLabelText("Support email"), {
      target: { value: "new@fenzit.com" },
    });
    await act(async () => {});

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(submissions).toHaveLength(0);
  });
});

describe("ConfigForm — minimum version refusal dialog", () => {
  it("shows above-live and invalid refusals and applies the live version on request", async () => {
    const { submissions } = renderForm();
    const min = screen.getByLabelText("Minimum version");

    fireEvent.change(min, { target: { value: " 1.4.4 " } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    let dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/You entered 1\.4\.4/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep my entry" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(min).toHaveValue(" 1.4.4 ");
    expect(submissions).toHaveLength(0);

    fireEvent.change(min, { target: { value: "1.4" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Enter a version like 1.4.0")).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: /^Use / })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Keep my entry" }));

    fireEvent.change(min, { target: { value: "1.4.4" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Use 1.4.3" }));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(min).toHaveValue("1.4.3");
    expect(submissions).toHaveLength(0);
  });
});
