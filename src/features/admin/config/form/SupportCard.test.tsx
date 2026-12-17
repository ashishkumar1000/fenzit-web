import { afterEach, describe, expect, it, mock } from "bun:test";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { CountryCode } from "../../../../services/countryCodes";
import type { AppRoadblockConfig } from "../configApi";
import { draftFromConfig, type ConfigDraft, type FieldKey } from "../configRules";
import { SupportCard } from "./SupportCard";

afterEach(cleanup);

const countries: CountryCode[] = [
  { dialCode: "+1", countryName: "United States", iso2: "US" },
  { dialCode: "+91", countryName: "India", iso2: "IN" },
  { dialCode: "+1242", countryName: "Bahamas", iso2: "BS" },
];

const config: AppRoadblockConfig = {
  android: { minVersion: "1.4.2", message: "Update", storeUrl: "https://play.google.com/x" },
  ios: { minVersion: "1.0.0", message: "Update", storeUrl: "https://apps.apple.com/x" },
  support: { email: "help@fenzit.com", phone: "+91 92792 30451" },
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

async function renderSupport(fields: ReturnType<typeof fieldsFor>["fields"]) {
  const result = render(<SupportCard fields={fields} countries={countries} lastChange={null} />);
  // Let the decorative flag mount after its first effect; its markup is not asserted here.
  await act(async () => {});
  return result;
}

describe("SupportCard", () => {
  it("shows the support email, split phone number and hidden full phone value", async () => {
    const { fields } = fieldsFor();
    const { container } = await renderSupport(fields);

    expect(screen.getByRole("region", { name: "Support contacts" })).toBeInTheDocument();
    const email = screen.getByLabelText("Support email");
    expect(email).toHaveValue("help@fenzit.com");
    expect(email).toHaveAttribute("type", "email");
    expect(email).toHaveAttribute("autocomplete", "email");
    expect(screen.getByText("Where users write when they are stuck.")).toBeInTheDocument();
    const phone = screen.getByLabelText("Support phone");
    expect(phone).toHaveValue("9279230451");
    expect(phone).toHaveAttribute("type", "tel");
    expect(screen.getByText("A line someone answers during working hours.")).toBeInTheDocument();
    expect(screen.getByLabelText("Country Code")).toHaveValue("+91");
    expect(screen.getByRole("option", { name: "IN +91" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "US +1" })).toBeInTheDocument();
    expect(screen.getByText("Not changed from this console yet")).toBeInTheDocument();
    const hidden = container.querySelector('input[name="support.phone"]');
    expect(hidden?.getAttribute("type")).toBe("hidden");
    expect(hidden?.getAttribute("value")).toBe("+91 92792 30451");
  });

  it("forwards email edits and rebuilds the phone with only digits and spaces", async () => {
    const { fields, onChange } = fieldsFor();

    await renderSupport(fields);
    fireEvent.change(screen.getByLabelText("Support email"), {
      target: { value: "new@fenzit.com" },
    });
    expect(onChange).toHaveBeenLastCalledWith("support.email", "new@fenzit.com");

    fireEvent.change(screen.getByLabelText("Support phone"), {
      target: { value: "98765-43210x" },
    });
    expect(onChange).toHaveBeenLastCalledWith("support.phone", "+919876543210");
  });

  it("keeps the number when the country dial code changes", async () => {
    const { fields, onChange } = fieldsFor();

    await renderSupport(fields);
    fireEvent.change(screen.getByLabelText("Country Code"), { target: { value: "+1" } });

    expect(onChange).toHaveBeenLastCalledWith("support.phone", "+19279230451");
  });

  it("uses the longest matching dial code and shows only the local number", async () => {
    const { fields } = fieldsFor({ "support.phone": "+1 242 555 0100" });

    await renderSupport(fields);

    expect(screen.getByLabelText("Country Code")).toHaveValue("+1242");
    expect(screen.getByLabelText("Support phone")).toHaveValue("5550100");
  });

  it("defaults an empty phone to +91 and shows both field errors", async () => {
    const { fields } = fieldsFor(
      { "support.phone": "" },
      {
        "support.email": "Enter a valid email address, like name@fenzit.com.",
        "support.phone": "Enter the support phone number.",
      },
    );

    await renderSupport(fields);

    expect(screen.getByLabelText("Country Code")).toHaveValue("+91");
    expect(screen.getByLabelText("Support phone")).toHaveValue("");
    expect(
      screen.getByText("Enter a valid email address, like name@fenzit.com."),
    ).toBeInTheDocument();
    expect(screen.getByText("Enter the support phone number.")).toBeInTheDocument();
    expect(screen.getByLabelText("Support email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Support phone")).toHaveAttribute("aria-invalid", "true");
  });
});
