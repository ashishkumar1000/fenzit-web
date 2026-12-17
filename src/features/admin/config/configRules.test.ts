import { describe, expect, it } from "bun:test";
import { parseAppRoadblockConfig, type AppRoadblockConfig } from "./configApi";
import {
  androidMinVersionRefusal,
  compareVersionNames,
  draftFromConfig,
  toConfigBody,
  validateDraft,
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

function draftWithAndroidMin(minVersion: string) {
  const draft = draftFromConfig(baseConfig);
  draft["android.minVersion"] = minVersion;
  return draft;
}

describe("compareVersionNames", () => {
  it("compares numerically, so 1.10.0 is newer than 1.9.0", () => {
    expect(compareVersionNames("1.10.0", "1.9.0")).toBeGreaterThan(0);
  });

  it("orders a patch bump in both directions", () => {
    expect(compareVersionNames("1.4.4", "1.4.3")).toBeGreaterThan(0);
    expect(compareVersionNames("1.4.2", "1.4.3")).toBeLessThan(0);
  });

  it("treats the exact same version as equal", () => {
    expect(compareVersionNames("1.4.3", "1.4.3")).toBe(0);
  });
});

describe("validateDraft — Android minimum against the live Play version", () => {
  it("refuses a minimum newer than the live version, with the live version in the sentence", () => {
    const errors = validateDraft(draftWithAndroidMin("1.4.4"), "1.4.3");

    expect(errors["android.minVersion"]).toBe(
      "Version 1.4.4 isn't live on Google Play yet. The latest live Android version is 1.4.3.",
    );
  });

  it("accepts the exact live version", () => {
    expect(validateDraft(draftWithAndroidMin("1.4.3"), "1.4.3")).toEqual({});
  });

  it("accepts a minimum older than the live version", () => {
    expect(validateDraft(draftWithAndroidMin("1.4.2"), "1.4.3")).toEqual({});
  });

  it("compares numerically: 1.10.0 is refused against a live 1.4.3", () => {
    expect(
      validateDraft(draftWithAndroidMin("1.10.0"), "1.4.3")["android.minVersion"],
    ).toBeDefined();
  });

  it("skips the live check when the server could not report a live version", () => {
    expect(validateDraft(draftWithAndroidMin("9.9.9"), null)).toEqual({});
  });

  it("keeps the format error when the value is not three numbers, and does not add a live error", () => {
    const errors = validateDraft(draftWithAndroidMin("1.4"), "1.4.3");

    expect(errors["android.minVersion"]).toBe("Use three numbers with dots, like 1.4.0.");
  });

  it("does not run the live check on the iOS minimum", () => {
    const draft = draftFromConfig(baseConfig);
    draft["ios.minVersion"] = "9.9.9";

    expect(validateDraft(draft, "1.4.3")).toEqual({});
  });
});

describe("the live version is read-only", () => {
  it("is not sent back on save", () => {
    const body = toConfigBody(draftFromConfig(baseConfig)) as unknown as Record<string, unknown>;

    expect(body).not.toHaveProperty("liveAndroidVersion");
  });
});

describe("parseAppRoadblockConfig", () => {
  const wire = {
    android: baseConfig.android,
    ios: baseConfig.ios,
    support: baseConfig.support,
  };

  it("reads the live Android version the server sends", () => {
    expect(
      parseAppRoadblockConfig({ ...wire, liveAndroidVersion: "1.4.3" }).liveAndroidVersion,
    ).toBe("1.4.3");
  });

  it("reads a null live version as null (the server could not check)", () => {
    expect(
      parseAppRoadblockConfig({ ...wire, liveAndroidVersion: null }).liveAndroidVersion,
    ).toBeNull();
  });

  it("treats an older server with no field as undefined (not shown yet), not an error", () => {
    expect(parseAppRoadblockConfig(wire).liveAndroidVersion).toBeUndefined();
  });

  it("treats a non-string live version as undefined rather than trusting it", () => {
    expect(
      parseAppRoadblockConfig({ ...wire, liveAndroidVersion: 143 }).liveAndroidVersion,
    ).toBeUndefined();
  });
});

describe("androidMinVersionRefusal — the popup's reason", () => {
  it("reports above-live with the live version", () => {
    expect(androidMinVersionRefusal(draftWithAndroidMin("1.4.4"), "1.4.3")).toEqual({
      kind: "above-live",
      live: "1.4.3",
    });
  });

  it("reports invalid for a version that is not three numbers", () => {
    expect(androidMinVersionRefusal(draftWithAndroidMin("1.4"), "1.4.3")).toEqual({
      kind: "invalid",
    });
    expect(androidMinVersionRefusal(draftWithAndroidMin("abc"), null)).toEqual({ kind: "invalid" });
  });

  it("reports nothing for the live version, an older one, or an empty field", () => {
    expect(androidMinVersionRefusal(draftWithAndroidMin("1.4.3"), "1.4.3")).toBeNull();
    expect(androidMinVersionRefusal(draftWithAndroidMin("1.4.2"), "1.4.3")).toBeNull();
    expect(androidMinVersionRefusal(draftWithAndroidMin(""), "1.4.3")).toBeNull();
  });

  it("does not report above-live when the live version is unknown", () => {
    expect(androidMinVersionRefusal(draftWithAndroidMin("9.9.9"), null)).toBeNull();
  });
});

describe("an unchanged Android minimum is never refused on save", () => {
  it("does not refuse a stored minimum that is above the live version", () => {
    // Halted release: the stored minimum is above live. Saving the support phone must still work.
    expect(androidMinVersionRefusal(draftWithAndroidMin("1.4.4"), "1.4.3", "1.4.4")).toBeNull();
    expect(validateDraft(draftWithAndroidMin("1.4.4"), "1.4.3", "1.4.4")).toEqual({});
  });

  it("still refuses a change to a version above live", () => {
    expect(androidMinVersionRefusal(draftWithAndroidMin("1.4.5"), "1.4.3", "1.4.4")).toEqual({
      kind: "above-live",
      live: "1.4.3",
    });
  });
});

function draftWith(key: FieldKey, value: string): ConfigDraft {
  const draft = draftFromConfig(baseConfig);
  draft[key] = value;
  return draft;
}

describe("validateDraft — field boundaries", () => {
  it("requires a three-part version on both platforms", () => {
    expect(validateDraft(draftWith("android.minVersion", ""))["android.minVersion"]).toBe(
      "Enter the minimum version, like 1.4.0.",
    );
    expect(validateDraft(draftWith("ios.minVersion", "1.4"))["ios.minVersion"]).toBe(
      "Use three numbers with dots, like 1.4.0.",
    );
  });

  it.each([
    ["not a URL", "not a url"],
    ["insecure http", "http://play.google.com/x"],
    ["wrong host", "https://apps.apple.com/x"],
    ["username in URL", "https://user@play.google.com/x"],
    ["password in URL", "https://user:pass@play.google.com/x"],
  ])("refuses an Android store link with %s", (_label, value) => {
    expect(validateDraft(draftWith("android.storeUrl", value))["android.storeUrl"]).toBe(
      "Use a secure link on play.google.com.",
    );
  });

  it("requires a store link and accepts a secure link on the platform host", () => {
    expect(validateDraft(draftWith("android.storeUrl", ""))["android.storeUrl"]).toBe(
      "Enter the store link.",
    );
    expect(
      validateDraft(draftWith("android.storeUrl", "https://play.google.com/store/apps/details")),
    ).toEqual({});
    expect(validateDraft(draftWith("ios.storeUrl", "https://apps.apple.com/app/id1"))).toEqual({});
  });

  it("bounds the update message between required and 500 characters", () => {
    expect(validateDraft(draftWith("android.message", ""))["android.message"]).toBe(
      "Enter the message users see.",
    );
    expect(validateDraft(draftWith("android.message", "a".repeat(500)))).toEqual({});
    expect(validateDraft(draftWith("android.message", "a".repeat(501)))["android.message"]).toBe(
      "Keep the message to 500 characters or fewer.",
    );
  });

  it("bounds the banner and refuses angle brackets or control characters", () => {
    expect(validateDraft(draftWith("app.maintenanceBanner", "a".repeat(200)))).toEqual({});
    expect(
      validateDraft(draftWith("app.maintenanceBanner", "a".repeat(201)))["app.maintenanceBanner"],
    ).toBe("Keep the banner to 200 characters or fewer.");
    for (const bad of ["<b>", "a > b", "line\nbreak", "tab\there"]) {
      expect(validateDraft(draftWith("app.maintenanceBanner", bad))["app.maintenanceBanner"]).toBe(
        "Use plain text only: no < or > and no line breaks.",
      );
    }
  });

  it.each([
    ["empty", "", "Enter how many seconds the app waits, like 30."],
    ["below 5", "4", "Enter whole seconds from 5 to 120."],
    ["above 120", "121", "Enter whole seconds from 5 to 120."],
    ["fraction", "30.5", "Enter whole seconds from 5 to 120."],
    ["signed", "+30", "Enter whole seconds from 5 to 120."],
    ["text", "thirty", "Enter whole seconds from 5 to 120."],
  ])("refuses a timeout that is %s", (_label, value, message) => {
    expect(validateDraft(draftWith("app.apiTimeoutMs", value))["app.apiTimeoutMs"]).toBe(message);
  });

  it("accepts the timeout bounds and trims surrounding spaces", () => {
    expect(validateDraft(draftWith("app.apiTimeoutMs", "5"))).toEqual({});
    expect(validateDraft(draftWith("app.apiTimeoutMs", "120"))).toEqual({});
    expect(validateDraft(draftWith("app.apiTimeoutMs", " 30 "))).toEqual({});
  });

  const badEmail = "Enter a valid email address, like name@fenzit.com.";
  it("validates the support email and its 254 character limit", () => {
    expect(validateDraft(draftWith("support.email", ""))["support.email"]).toBe(
      "Enter the support email address.",
    );
    expect(validateDraft(draftWith("support.email", "not-an-email"))["support.email"]).toBe(
      badEmail,
    );
    const atLimit = `${"a".repeat(243)}@fenzit.com`;
    expect(atLimit.length).toBe(254);
    expect(validateDraft(draftWith("support.email", atLimit))).toEqual({});
    expect(validateDraft(draftWith("support.email", `a${atLimit}`))["support.email"]).toBe(
      badEmail,
    );
  });

  const badPhone =
    "Enter the phone number with the country code, like +91 92792 30451. Use digits and spaces only.";
  it.each([
    ["empty", "", "Enter the support phone number."],
    ["too short", "1234567", badPhone],
    ["hyphenated", "98765-43210", badPhone],
  ])("refuses a support phone that is %s", (_label, value, message) => {
    expect(validateDraft(draftWith("support.phone", value))["support.phone"]).toBe(message);
  });

  it("accepts 8 to 15 digits with an optional plus and spaces", () => {
    for (const phone of ["12345678", "+123456789012345", "+91 92792 30451"]) {
      expect(validateDraft(draftWith("support.phone", phone))).toEqual({});
    }
    for (const phone of ["1234567890123456", "1234567a"]) {
      expect(validateDraft(draftWith("support.phone", phone))["support.phone"]).toBe(badPhone);
    }
  });

  it("returns every invalid field together, not just the first", () => {
    const draft = draftFromConfig(baseConfig);
    draft["android.minVersion"] = "1.4";
    draft["android.storeUrl"] = "http://play.google.com/x";
    draft["android.message"] = "";
    draft["support.email"] = "bad";
    draft["app.apiTimeoutMs"] = "999";

    expect(validateDraft(draft)).toEqual({
      "android.minVersion": "Use three numbers with dots, like 1.4.0.",
      "android.storeUrl": "Use a secure link on play.google.com.",
      "android.message": "Enter the message users see.",
      "support.email": "Enter a valid email address, like name@fenzit.com.",
      "app.apiTimeoutMs": "Enter whole seconds from 5 to 120.",
    });
  });
});
