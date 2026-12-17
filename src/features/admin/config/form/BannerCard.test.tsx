import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { AppRoadblockConfig } from "../configApi";
import { draftFromConfig, type ConfigDraft, type FieldKey } from "../configRules";
import { BannerCard } from "./BannerCard";

afterEach(cleanup);

const config: AppRoadblockConfig = {
  android: { minVersion: "1.4.2", message: "Update", storeUrl: "https://play.google.com/x" },
  ios: { minVersion: "1.0.0", message: "Update", storeUrl: "https://apps.apple.com/x" },
  support: { email: "help@fenzit.com", phone: "+919279230451" },
  app: { maintenanceBanner: " Scheduled maintenance tonight ", apiTimeoutMs: 30000 },
  lastChange: { android: null, ios: null, app: null, support: null },
};

function fieldsFor(
  overrides: Partial<ConfigDraft> = {},
  errors: Partial<Record<FieldKey, string>> = {},
) {
  const onChange = mock(() => {});
  const values = { ...draftFromConfig(config), ...overrides };
  const fields = {
    values,
    errorFor: (key: FieldKey) => errors[key],
    onChange,
  };
  return { fields, onChange };
}

describe("BannerCard", () => {
  it("shows the banner editor, live count, timeout hint and trimmed phone preview", () => {
    const { fields } = fieldsFor();

    render(<BannerCard fields={fields} lastChange={null} />);

    expect(screen.getByRole("region", { name: "In-app banner and network" })).toBeInTheDocument();
    expect(screen.getByText("Scheduled maintenance tonight")).toBeInTheDocument();
    expect(screen.getByText("Shown in the app · 31 / 200")).toBeInTheDocument();
    expect(screen.getByLabelText("Banner text")).toHaveValue(" Scheduled maintenance tonight ");
    expect(screen.getByLabelText("Server wait time (seconds)")).toHaveValue("30");
    expect(
      screen.getByText('From 5 to 120. After this, the app shows a "try again" message.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Preview of the app with the banner")).toBeInTheDocument();
    expect(screen.getByText("Live preview")).toBeInTheDocument();
    expect(screen.getByText("Not changed from this console yet")).toBeInTheDocument();
  });

  it("treats a whitespace-only banner as hidden in both the counter and the preview", () => {
    const { fields } = fieldsFor({ "app.maintenanceBanner": "   " });

    render(<BannerCard fields={fields} lastChange={null} />);

    expect(screen.getByText("Hidden in the app · 3 / 200")).toBeInTheDocument();
    expect(screen.getByText("No banner")).toBeInTheDocument();
  });

  it("shows the over-limit count and both field errors", () => {
    const { fields } = fieldsFor(
      { "app.maintenanceBanner": "a".repeat(201) },
      {
        "app.maintenanceBanner": "Keep the banner to 200 characters or fewer.",
        "app.apiTimeoutMs": "Enter whole seconds from 5 to 120.",
      },
    );

    render(<BannerCard fields={fields} lastChange={null} />);

    expect(screen.getByText("Shown in the app · 201 / 200")).toBeInTheDocument();
    expect(screen.getByText("Keep the banner to 200 characters or fewer.")).toBeInTheDocument();
    expect(screen.getByText("Enter whole seconds from 5 to 120.")).toBeInTheDocument();
    expect(screen.getByLabelText("Banner text")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Server wait time (seconds)")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("forwards banner edits and strips everything except digits from the timeout", () => {
    const { fields, onChange } = fieldsFor();

    render(<BannerCard fields={fields} lastChange={null} />);
    fireEvent.change(screen.getByLabelText("Banner text"), {
      target: { value: "New notice" },
    });
    expect(onChange).toHaveBeenLastCalledWith("app.maintenanceBanner", "New notice");

    fireEvent.change(screen.getByLabelText("Server wait time (seconds)"), {
      target: { value: "3a0-5" },
    });
    expect(onChange).toHaveBeenLastCalledWith("app.apiTimeoutMs", "305");

    fireEvent.change(screen.getByLabelText("Server wait time (seconds)"), {
      target: { value: "abc" },
    });
    expect(onChange).toHaveBeenLastCalledWith("app.apiTimeoutMs", "");
  });
});
