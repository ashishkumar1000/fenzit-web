import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { AppRoadblockConfig } from "../configApi";
import { draftFromConfig, type ConfigDraft, type FieldKey } from "../configRules";
import { LifecycleCard } from "./LifecycleCard";

afterEach(cleanup);

const config: AppRoadblockConfig = {
  android: {
    minVersion: "1.4.2",
    message: "Please update the Fenzit app.",
    storeUrl: "https://play.google.com/store/apps/details?id=com.fenzit",
  },
  ios: {
    minVersion: "1.0.0",
    message: "Please update the Fenzit app.",
    storeUrl: "https://apps.apple.com/app/id0000000000",
  },
  support: { email: "help@fenzit.com", phone: "+919279230451" },
  app: { maintenanceBanner: "", apiTimeoutMs: 30000 },
  lastChange: { android: null, ios: null, app: null, support: null },
};

function fieldsFor(
  overrides: Partial<ConfigDraft> = {},
  errors: Partial<Record<FieldKey, string>> = {},
) {
  const onChange = mock(() => {});
  const values = { ...draftFromConfig(config), ...overrides };
  return {
    fields: { values, errorFor: (key: FieldKey) => errors[key], onChange },
    onChange,
  };
}

function hiddenFields(container: HTMLElement): Array<{ name: string | null; value: string }> {
  return Array.from(container.querySelectorAll('input[type="hidden"]'))
    .filter((input): input is HTMLInputElement => input instanceof HTMLInputElement)
    .map((input) => ({ name: input.getAttribute("name"), value: input.value }));
}

describe("LifecycleCard — Android view", () => {
  it("shows the policy, live Android version, audit line and hidden iOS fields", () => {
    const { fields } = fieldsFor();
    const { container } = render(
      <LifecycleCard
        fields={fields}
        platform="android"
        onPlatform={mock(() => {})}
        live="1.4.3"
        lastChange={null}
      />,
    );

    expect(screen.getByRole("region", { name: "Mobile app lifecycle" })).toBeInTheDocument();
    expect(screen.getByText("Hard block.")).toBeInTheDocument();
    expect(screen.getByText("Hard block.").closest("p")).toHaveTextContent(
      "Hard block. An installed app older than the minimum version stops at a full-screen update screen with a link to the store.",
    );
    expect(screen.getByLabelText("Minimum version")).toHaveValue("1.4.2");
    expect(screen.getByLabelText("Store link")).toHaveValue(
      "https://play.google.com/store/apps/details?id=com.fenzit",
    );
    expect(screen.getByLabelText("Update message")).toHaveValue("Please update the Fenzit app.");
    expect(screen.getByText("Three numbers with dots, like 1.4.0.")).toBeInTheDocument();
    expect(screen.getByText("Must be a secure link on play.google.com.")).toBeInTheDocument();
    expect(screen.getByText("Live 1.4.3")).toBeInTheDocument();
    expect(screen.getByText("Not changed from this console yet")).toBeInTheDocument();
    expect(hiddenFields(container)).toEqual([
      { name: "ios.minVersion", value: "1.0.0" },
      { name: "ios.storeUrl", value: "https://apps.apple.com/app/id0000000000" },
      { name: "ios.message", value: "Please update the Fenzit app." },
    ]);
  });

  it("switches to iOS when the platform control is used", () => {
    const onPlatform = mock(() => {});
    const { fields } = fieldsFor();

    render(
      <LifecycleCard
        fields={fields}
        platform="android"
        onPlatform={onPlatform}
        live="1.4.3"
        lastChange={null}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "iOS" }));

    expect(onPlatform).toHaveBeenCalledWith("ios");
  });

  it.each([
    ["a live version", "1.4.3", "Live 1.4.3"],
    ["an empty live version", "", "Live: —"],
    ["an older server with no field", undefined, "Live: —"],
    ["a failed live check", null, "Live: can't check"],
  ])("labels the Android live pill for %s", (_label, live, expected) => {
    const { fields } = fieldsFor();

    render(
      <LifecycleCard
        fields={fields}
        platform="android"
        onPlatform={mock(() => {})}
        live={live}
        lastChange={null}
      />,
    );

    expect(screen.getByText(expected)).toBeInTheDocument();
  });

  it("adds a safe test link only for a trimmed https store link", () => {
    const url = "https://play.google.com/store/apps/details?id=com.fenzit";
    const first = fieldsFor({ "android.storeUrl": ` ${url} ` });
    const { rerender } = render(
      <LifecycleCard
        fields={first.fields}
        platform="android"
        onPlatform={mock(() => {})}
        live="1.4.3"
        lastChange={null}
      />,
    );

    const link = screen.getByRole("link", { name: "Test link" });
    expect(link).toHaveAttribute("href", url);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");

    const insecure = fieldsFor({ "android.storeUrl": "http://play.google.com/x" });
    rerender(
      <LifecycleCard
        fields={insecure.fields}
        platform="android"
        onPlatform={mock(() => {})}
        live="1.4.3"
        lastChange={null}
      />,
    );
    expect(screen.queryByRole("link", { name: "Test link" })).toBeNull();
  });

  it("shows field errors, marks the affected platform, and forwards edits", () => {
    const { fields, onChange } = fieldsFor(
      {},
      {
        "android.minVersion": "Use three numbers with dots, like 1.4.0.",
        "ios.message": "Enter the message users see.",
      },
    );

    render(
      <LifecycleCard
        fields={fields}
        platform="android"
        onPlatform={mock(() => {})}
        live="1.4.3"
        lastChange={null}
      />,
    );

    expect(screen.getByText("Use three numbers with dots, like 1.4.0.")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: "has a problem to fix" })).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Minimum version"), { target: { value: "1.5.0" } });
    expect(onChange).toHaveBeenLastCalledWith("android.minVersion", "1.5.0");
    fireEvent.change(screen.getByLabelText("Store link"), {
      target: { value: "https://play.google.com/other" },
    });
    expect(onChange).toHaveBeenLastCalledWith("android.storeUrl", "https://play.google.com/other");
    fireEvent.change(screen.getByLabelText("Update message"), {
      target: { value: "New message" },
    });
    expect(onChange).toHaveBeenLastCalledWith("android.message", "New message");
  });
});

describe("LifecycleCard — iOS view", () => {
  it("posts Android values as hidden fields, shows iOS copy, and hides the Android live pill", () => {
    const { fields } = fieldsFor();
    const onPlatform = mock(() => {});
    const { container } = render(
      <LifecycleCard
        fields={fields}
        platform="ios"
        onPlatform={onPlatform}
        live="1.4.3"
        lastChange={null}
      />,
    );

    expect(screen.getByLabelText("Minimum version")).toHaveValue("1.0.0");
    expect(screen.getByLabelText("Store link")).toHaveValue(
      "https://apps.apple.com/app/id0000000000",
    );
    expect(screen.getByText("Must be a secure link on apps.apple.com.")).toBeInTheDocument();
    expect(screen.queryByText("Live 1.4.3")).toBeNull();
    expect(screen.queryByTitle("The version users can install from Google Play now")).toBeNull();
    expect(hiddenFields(container)).toEqual([
      { name: "android.minVersion", value: "1.4.2" },
      {
        name: "android.storeUrl",
        value: "https://play.google.com/store/apps/details?id=com.fenzit",
      },
      { name: "android.message", value: "Please update the Fenzit app." },
    ]);
    fireEvent.click(screen.getByRole("radio", { name: "Android" }));
    expect(onPlatform).toHaveBeenCalledWith("android");
  });
});
