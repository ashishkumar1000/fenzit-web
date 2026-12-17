import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { AppRoadblockConfig } from "./configApi";
import type { FieldErrors } from "./configRules";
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

const COUNTRIES = [
  { dialCode: "+91", countryName: "India", iso2: "IN" },
  { dialCode: "+1", countryName: "United States", iso2: "US" },
];

function renderForm(
  options: {
    tab?: "mobile" | "support";
    config?: AppRoadblockConfig;
    countries?: typeof COUNTRIES;
    serverErrors?: FieldErrors;
    saving?: boolean;
    initialEntry?: string;
  } = {},
) {
  const submissions: Submission[] = [];
  const tab = options.tab ?? "mobile";
  const router = createMemoryRouter(
    [
      {
        path: "/admin/config",
        element: (
          <ConfigForm
            tab={tab}
            config={options.config ?? baseConfig()}
            countries={options.countries ?? []}
            serverErrors={options.serverErrors ?? {}}
            saving={options.saving ?? false}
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
    ],
    {
      initialEntries: [
        options.initialEntry ?? (tab === "support" ? "/admin/config?tab=support" : "/admin/config"),
      ],
    },
  );
  render(<RouterProvider router={router} />);
  return { router, submissions };
}

describe("ConfigForm — initial values and dirty state", () => {
  it("fills the mobile tab from the server config and shows the newest platform change", () => {
    renderForm({
      config: baseConfig({
        lastChange: {
          android: { at: new Date(Date.now() - 3_600_000).toISOString(), byName: "Old editor" },
          ios: { at: new Date().toISOString(), byName: "New editor" },
          app: null,
          support: null,
        },
      }),
    });

    expect(screen.getByLabelText("Minimum version")).toHaveValue("1.4.2");
    expect(screen.getByLabelText("Store link")).toHaveValue(
      "https://play.google.com/store/apps/details?id=com.fenzit",
    );
    expect(screen.getByLabelText("Update message")).toHaveValue(
      "Please update the Fenzit app to continue.",
    );
    expect(screen.getByLabelText("Banner text")).toHaveValue("");
    expect(screen.getByLabelText("Server wait time (seconds)")).toHaveValue("30");
    expect(screen.getByText("Live 1.4.3")).toBeTruthy();
    expect(screen.getByText(/Last changed by New editor/)).toBeTruthy();
    expect(screen.queryByLabelText("Support email")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("All changes saved");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
  });

  it("renders support contacts with countries and validates the email before saving", () => {
    const { submissions } = renderForm({
      tab: "support",
      countries: COUNTRIES,
      config: baseConfig({
        lastChange: {
          android: null,
          ios: null,
          app: null,
          support: { at: new Date().toISOString(), byName: "Support editor" },
        },
      }),
    });

    expect(screen.getByRole("heading", { name: "Support contacts" })).toBeTruthy();
    expect(screen.getByLabelText("Support email")).toHaveValue("help@fenzit.com");
    expect(screen.getByLabelText("Support phone")).toHaveValue("9279230451");
    expect(screen.getByLabelText("Country Code")).toHaveValue("+91");
    expect(screen.getByText(/Last changed by Support editor/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Mobile app lifecycle" })).toBeNull();

    fireEvent.change(screen.getByLabelText("Support email"), {
      target: { value: "not-an-email" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.getByText("Enter a valid email address, like name@fenzit.com.")).toBeTruthy();
    expect(screen.getByRole("status")).toHaveTextContent("1 field needs a fix before saving");
    expect(submissions).toHaveLength(0);
  });

  it("treats whitespace-only differences as clean and discards edits", () => {
    const { submissions } = renderForm({
      config: baseConfig({
        lastChange: {
          android: { at: new Date().toISOString(), byName: "Android editor" },
          ios: null,
          app: null,
          support: null,
        },
      }),
    });
    expect(screen.getByText(/Last changed by Android editor/)).toBeTruthy();
    const min = screen.getByLabelText("Minimum version");

    fireEvent.change(min, { target: { value: "1.4.2 " } });
    expect(screen.getByRole("status")).toHaveTextContent("All changes saved");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();

    fireEvent.change(min, { target: { value: "1.4.1" } });
    expect(screen.getByRole("status")).toHaveTextContent("You have unsaved changes");
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));

    expect(min).toHaveValue("1.4.2");
    expect(screen.getByRole("status")).toHaveTextContent("All changes saved");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(submissions).toHaveLength(0);
  });

  it("sends one PUT carrying both tabs' fields and the stored timeout", async () => {
    const { submissions } = renderForm();
    fireEvent.change(screen.getByLabelText("Banner text"), {
      target: { value: "Maintenance tonight" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(submissions).toHaveLength(1));
    const sent = submissions[0];
    expect(sent.method).toBe("PUT");
    expect(new URL(sent.url).pathname).toBe("/admin/config");
    expect(sent.form).toMatchObject({
      intent: "save-config",
      storedTimeoutMs: "30000",
      "android.minVersion": "1.4.2",
      "android.storeUrl": "https://play.google.com/store/apps/details?id=com.fenzit",
      "android.message": "Please update the Fenzit app to continue.",
      "ios.minVersion": "1.0.0",
      "ios.storeUrl": "https://apps.apple.com/app/id0000000000",
      "ios.message": "Please update the Fenzit app to continue.",
      "support.email": "help@fenzit.com",
      "support.phone": "+91 92792 30451",
      "app.maintenanceBanner": "Maintenance tonight",
      "app.apiTimeoutMs": "30",
    });
  });

  it("shows the saving state and disables both save controls while the PUT is in flight", () => {
    renderForm({ saving: true });

    expect(screen.getByRole("status")).toHaveTextContent("Saving your changes…");
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Discard" })).toBeDisabled();
  });
});

describe("ConfigForm — server errors and client validation", () => {
  it("opens on iOS for an iOS server error and clears it on edit", () => {
    renderForm({ serverErrors: { "ios.storeUrl": "Use a secure link on apps.apple.com." } });
    const ios = screen.getByRole("radio", { name: /^iOS/ });

    expect(ios).toBeChecked();
    expect(screen.getByRole("alert").textContent).toBe("Use a secure link on apps.apple.com.");
    const store = screen.getByLabelText("Store link");
    expect(store).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(store, { target: { value: "https://apps.apple.com/app/id2" } });
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByRole("alert").textContent).toBe("Use a secure link on apps.apple.com.");
  });

  it("stays on Android when the only server error belongs to the support tab", () => {
    renderForm({ serverErrors: { "support.email": "Bad support email" } });

    expect(screen.getByRole("radio", { name: /^Android/ })).toBeChecked();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("requires the server wait time when an older config has it unset", () => {
    const { submissions } = renderForm({
      config: baseConfig({ app: { maintenanceBanner: "", apiTimeoutMs: null } }),
    });
    expect(screen.getByLabelText("Server wait time (seconds)")).toHaveValue("");

    fireEvent.change(screen.getByLabelText("Banner text"), { target: { value: "Notice" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.getByText("Enter how many seconds the app waits, like 30.")).toBeTruthy();
    expect(submissions).toHaveLength(0);
  });

  it("counts visible errors for the save bar and clears each as it becomes valid", () => {
    const { submissions } = renderForm();
    const min = screen.getByLabelText("Minimum version");
    const message = screen.getByLabelText("Update message");

    fireEvent.change(min, { target: { value: "" } });
    fireEvent.change(message, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.getByText("Enter the minimum version, like 1.4.0.")).toBeTruthy();
    expect(screen.getByText("Enter the message users see.")).toBeTruthy();
    expect(screen.getByRole("status")).toHaveTextContent("2 fields need a fix before saving");
    expect(submissions).toHaveLength(0);

    fireEvent.change(min, { target: { value: "1.4.2" } });
    expect(screen.queryByText("Enter the minimum version, like 1.4.0.")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("1 field needs a fix before saving");
  });

  it("switches back to the platform that owns a client error after submit", () => {
    const { submissions } = renderForm();

    fireEvent.click(screen.getByRole("radio", { name: /^iOS/ }));
    fireEvent.change(screen.getByLabelText("Minimum version"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("radio", { name: /^Android/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.getByRole("radio", { name: /^iOS/ })).toBeChecked();
    expect(screen.getByText("Enter the minimum version, like 1.4.0.")).toBeTruthy();
    expect(submissions).toHaveLength(0);
  });
});
