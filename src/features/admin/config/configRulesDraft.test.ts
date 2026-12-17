import { describe, expect, it } from "bun:test";
import type { CountryCode } from "../../../services/countryCodes";
import type { AppRoadblockConfig } from "./configApi";
import {
  draftFromConfig,
  draftFromForm,
  fieldErrorsFrom,
  isDirty,
  secondsText,
  splitPhone,
  toConfigBody,
  type ConfigDraft,
  type FieldKey,
} from "./configRules";

const baseConfig: AppRoadblockConfig = {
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
  support: { email: "help@fenzit.com", phone: "+919279230451" },
  app: { maintenanceBanner: "", apiTimeoutMs: 30000 },
  lastChange: { android: null, ios: null, app: null, support: null },
  liveAndroidVersion: "1.4.3",
};

function draftWith(key: FieldKey, value: string): ConfigDraft {
  const draft = draftFromConfig(baseConfig);
  draft[key] = value;
  return draft;
}

describe("secondsText and toConfigBody — the saved shape", () => {
  it("formats stored milliseconds as whole seconds and blanks a never-set timeout", () => {
    expect(secondsText(30000)).toBe("30");
    expect(secondsText(30500)).toBe("31");
    expect(secondsText(null)).toBe("");
  });

  it("trims text, drops phone spacing, and converts seconds to milliseconds", () => {
    const draft = draftFromConfig(baseConfig);
    draft["android.minVersion"] = " 1.4.3 ";
    draft["android.storeUrl"] = " https://play.google.com/x ";
    draft["android.message"] = " Update ";
    draft["ios.minVersion"] = " 1.0.0 ";
    draft["ios.storeUrl"] = " https://apps.apple.com/x ";
    draft["ios.message"] = " Update ";
    draft["support.email"] = " help@fenzit.com ";
    draft["support.phone"] = " +91 92792 30451 ";
    draft["app.maintenanceBanner"] = " Notice ";
    draft["app.apiTimeoutMs"] = "45";

    expect(toConfigBody(draft)).toEqual({
      app: { maintenanceBanner: "Notice", apiTimeoutMs: 45000 },
      android: {
        minVersion: "1.4.3",
        storeUrl: "https://play.google.com/x",
        message: "Update",
      },
      ios: { minVersion: "1.0.0", storeUrl: "https://apps.apple.com/x", message: "Update" },
      support: { email: "help@fenzit.com", phone: "+919279230451" },
    });
  });

  it("keeps the exact stored timeout while the field still shows its rounded seconds", () => {
    const config = { ...baseConfig, app: { maintenanceBanner: "", apiTimeoutMs: 30500 } };
    const draft = draftFromConfig(config);
    draft["app.apiTimeoutMs"] = "31";

    expect(toConfigBody(draft, 30500).app).toEqual({
      maintenanceBanner: "",
      apiTimeoutMs: 30500,
    });
  });

  it("converts a changed timeout from typed seconds rather than the stored value", () => {
    expect(toConfigBody(draftWith("app.apiTimeoutMs", "60"), 30500).app?.apiTimeoutMs).toBe(60000);
  });

  it("omits app when the timeout is empty or an old page has no app fields", () => {
    const neverSet = draftFromConfig({
      ...baseConfig,
      app: { maintenanceBanner: "Notice", apiTimeoutMs: null },
    });
    expect(toConfigBody(neverSet)).not.toHaveProperty("app");
    expect(toConfigBody(draftFromConfig(baseConfig), 30000, false)).not.toHaveProperty("app");
  });
});

describe("isDirty", () => {
  it("ignores surrounding spaces on an otherwise unchanged form", () => {
    const draft = draftFromConfig(baseConfig);
    expect(isDirty(draft, baseConfig)).toBe(false);
    draft["support.phone"] = ` ${draft["support.phone"]} `;
    expect(isDirty(draft, baseConfig)).toBe(false);
  });

  it("is true when any field changes", () => {
    expect(isDirty(draftWith("app.maintenanceBanner", "Down for maintenance"), baseConfig)).toBe(
      true,
    );
  });
});

describe("fieldErrorsFrom and draftFromForm", () => {
  it("keeps only known fields with string messages from the 422 body", () => {
    expect(
      fieldErrorsFrom({
        errors: {
          "android.minVersion": "Bad version",
          "support.email": "Bad email",
          extra: "ignored",
          "ios.message": 5,
        },
      }),
    ).toEqual({ "android.minVersion": "Bad version", "support.email": "Bad email" });
  });

  it.each([
    ["null", null],
    ["text", "text"],
    ["number", 42],
    ["array", []],
    ["empty object", {}],
    ["null errors", { errors: null }],
    ["text errors", { errors: "no" }],
  ])("returns no errors for malformed body %s", (_label, body) => {
    expect(fieldErrorsFrom(body)).toEqual({});
  });

  it("reads posted fields and fills missing or non-text fields with empty strings", () => {
    const form = new FormData();
    form.set("android.minVersion", " 1.4.0 ");
    form.set("ios.message", new File(["x"], "message.txt", { type: "text/plain" }));

    const draft = draftFromForm(form);

    expect(draft["android.minVersion"]).toBe(" 1.4.0 ");
    expect(draft["ios.message"]).toBe("");
    expect(draft["support.phone"]).toBe("");
  });
});

describe("splitPhone", () => {
  const countries: CountryCode[] = [
    { dialCode: "+1", countryName: "United States", iso2: "US" },
    { dialCode: "+91", countryName: "India", iso2: "IN" },
    { dialCode: "+1242", countryName: "Bahamas", iso2: "BS" },
  ];

  it("uses the longest matching dial code and removes spaces", () => {
    expect(splitPhone("+1 242 555 0100", countries)).toEqual({
      dial: "+1242",
      number: "5550100",
    });
    expect(splitPhone("+91 92792 30451", countries)).toEqual({
      dial: "+91",
      number: "9279230451",
    });
  });

  it("falls back to +91 when no country matches or the phone is empty", () => {
    expect(splitPhone("+44 20 7946 0958", countries)).toEqual({
      dial: "+91",
      number: "442079460958",
    });
    expect(splitPhone("919279230451", countries)).toEqual({
      dial: "+91",
      number: "919279230451",
    });
    expect(splitPhone("", countries)).toEqual({ dial: "+91", number: "" });
  });
});
