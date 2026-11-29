import type { CountryCode } from "../../../services/countryCodes";
import type { AppRoadblockConfig, AppRoadblockSave } from "./configApi";

/**
 * Client-side rules for the Config page. They mirror the backend rules so the
 * user sees a problem before the request is sent. The backend stays the
 * authority: its 422 errors are shown on the same fields.
 */

export const MESSAGE_MAX = 500;
export const BANNER_MAX = 200;
export const TIMEOUT_MIN_SEC = 5;
export const TIMEOUT_MAX_SEC = 120;
const BANNER_PATTERN = /^[^<>\p{Cc}]*$/u;
const EMAIL_MAX = 254;
const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Digits with an optional leading +, 8 to 15 digits in total (E.164 allows up to 15). */
const PHONE_PATTERN = /^\+?\d{8,15}$/;

export const STORE_HOSTS = {
  android: "play.google.com",
  ios: "apps.apple.com",
} as const;

export const FIELD_KEYS = [
  "android.minVersion",
  "android.storeUrl",
  "android.message",
  "ios.minVersion",
  "ios.storeUrl",
  "ios.message",
  "support.email",
  "support.phone",
  "app.maintenanceBanner",
  // Shown in whole seconds; keyed by the BE's 422 name so its errors land here.
  "app.apiTimeoutMs",
] as const;

export type FieldKey = (typeof FIELD_KEYS)[number];
/** Every input's text, keyed by the same dotted name the BE uses in its 422 `errors`. */
export type ConfigDraft = Record<FieldKey, string>;
export type FieldErrors = Partial<Record<FieldKey, string>>;

export function draftFromConfig(config: AppRoadblockConfig): ConfigDraft {
  return {
    "android.minVersion": config.android.minVersion,
    "android.storeUrl": config.android.storeUrl,
    "android.message": config.android.message,
    "ios.minVersion": config.ios.minVersion,
    "ios.storeUrl": config.ios.storeUrl,
    "ios.message": config.ios.message,
    "support.email": config.support.email,
    "support.phone": config.support.phone,
    "app.maintenanceBanner": config.app.maintenanceBanner,
    "app.apiTimeoutMs": secondsText(config.app.apiTimeoutMs),
  };
}

/** Stored ms as the seconds the field shows ("" when never set). */
export function secondsText(ms: number | null): string {
  if (ms === null) return "";
  return String(Math.round(ms / 1000));
}

/** Trimmed values, the form that is sent and compared. */
function trimmed(draft: ConfigDraft): ConfigDraft {
  const result = {} as ConfigDraft;
  for (const key of FIELD_KEYS) {
    result[key] = draft[key].trim();
  }
  return result;
}

/**
 * `storedTimeoutMs` lets an untouched timeout go back exactly as stored (it
 * may not be a whole second). `app` is left out when the form had no app
 * fields (an old page) or the timeout was never set and is still empty.
 */
export function toConfigBody(
  draft: ConfigDraft,
  storedTimeoutMs: number | null = null,
  hasAppFields = true,
): AppRoadblockSave {
  const value = trimmed(draft);
  const seconds = value["app.apiTimeoutMs"];
  const timeoutMs =
    seconds === ""
      ? null
      : seconds === secondsText(storedTimeoutMs)
        ? storedTimeoutMs
        : Number(seconds) * 1000;
  const app =
    hasAppFields && timeoutMs !== null
      ? { maintenanceBanner: value["app.maintenanceBanner"], apiTimeoutMs: timeoutMs }
      : undefined;
  return {
    ...(app ? { app } : {}),
    android: {
      minVersion: value["android.minVersion"],
      storeUrl: value["android.storeUrl"],
      message: value["android.message"],
    },
    ios: {
      minVersion: value["ios.minVersion"],
      storeUrl: value["ios.storeUrl"],
      message: value["ios.message"],
    },
    // The backend takes digits with an optional +, so the spaces the user typed are removed.
    support: { email: value["support.email"], phone: value["support.phone"].replace(/ /g, "") },
  };
}

/** True when any field differs from what the server holds. */
export function isDirty(draft: ConfigDraft, saved: AppRoadblockConfig): boolean {
  const current = trimmed(draft);
  const original = trimmed(draftFromConfig(saved));
  return FIELD_KEYS.some((key) => current[key] !== original[key]);
}

function versionError(value: string): string | null {
  if (value === "") return "Enter the minimum version, like 1.4.0.";
  if (!VERSION_PATTERN.test(value)) return "Use three numbers with dots, like 1.4.0.";
  return null;
}

/** Numeric compare of dotted versions: > 0 if a is newer, < 0 if b is. Same rule as the BE. */
export function compareVersionNames(a: string, b: string): number {
  const parse = (v: string) => v.split(".").map((p) => parseInt(p, 10) || 0);
  const left = parse(a);
  const right = parse(b);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Why the Android minimum cannot be saved, for the popup: not three numbers, or newer than the live version. */
export type MinVersionRefusal = { kind: "invalid" } | { kind: "above-live"; live: string };

/**
 * The popup's reason, or null when the minimum is empty (a field error covers that),
 * unchanged from what is stored (the server only checks a change too), or acceptable.
 */
export function androidMinVersionRefusal(
  draft: ConfigDraft,
  liveAndroidVersion: string | null,
  storedAndroidMinVersion: string | null = null,
): MinVersionRefusal | null {
  const value = draft["android.minVersion"].trim();
  if (value === "" || value === storedAndroidMinVersion) return null;
  if (!VERSION_PATTERN.test(value)) return { kind: "invalid" };
  if (liveAndroidVersion !== null && compareVersionNames(value, liveAndroidVersion) > 0) {
    return { kind: "above-live", live: liveAndroidVersion };
  }
  return null;
}

/** Refuses a minimum newer than the live Google Play version. Skipped when the live version is unknown. */
function aboveLiveError(value: string, live: string | null): string | null {
  if (live === null || !VERSION_PATTERN.test(value)) return null;
  if (compareVersionNames(value, live) <= 0) return null;
  return `Version ${value} isn't live on Google Play yet. The latest live Android version is ${live}.`;
}

function storeUrlError(value: string, platform: keyof typeof STORE_HOSTS): string | null {
  const host = STORE_HOSTS[platform];
  if (value === "") return "Enter the store link.";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return `Use a secure link on ${host}.`;
  }
  const safe =
    url.protocol === "https:" &&
    url.username === "" &&
    url.password === "" &&
    url.hostname === host;
  return safe ? null : `Use a secure link on ${host}.`;
}

function messageError(value: string): string | null {
  if (value === "") return "Enter the message users see.";
  if (value.length > MESSAGE_MAX) return `Keep the message to ${MESSAGE_MAX} characters or fewer.`;
  return null;
}

function bannerError(value: string): string | null {
  if (value.length > BANNER_MAX) return `Keep the banner to ${BANNER_MAX} characters or fewer.`;
  if (!BANNER_PATTERN.test(value)) return "Use plain text only: no < or > and no line breaks.";
  return null;
}

function timeoutError(value: string): string | null {
  // Required: an empty timeout would leave `app` out of the save, so a banner edit would be lost.
  if (value === "") return "Enter how many seconds the app waits, like 30.";
  const n = Number(value);
  if (!/^\d+$/.test(value) || n < TIMEOUT_MIN_SEC || n > TIMEOUT_MAX_SEC) {
    return `Enter whole seconds from ${TIMEOUT_MIN_SEC} to ${TIMEOUT_MAX_SEC}.`;
  }
  return null;
}

function emailError(value: string): string | null {
  if (value === "") return "Enter the support email address.";
  if (value.length > EMAIL_MAX || !EMAIL_PATTERN.test(value)) {
    return "Enter a valid email address, like name@fenzit.com.";
  }
  return null;
}

function phoneError(value: string): string | null {
  if (value === "") return "Enter the support phone number.";
  // Only spaces may separate the digits: the backend refuses hyphens and brackets.
  if (!PHONE_PATTERN.test(value.replace(/ /g, ""))) {
    return "Enter the phone number with the country code, like +91 92792 30451. Use digits and spaces only.";
  }
  return null;
}

const RULES: Record<FieldKey, (value: string) => string | null> = {
  "android.minVersion": versionError,
  "android.storeUrl": (value) => storeUrlError(value, "android"),
  "android.message": messageError,
  "ios.minVersion": versionError,
  "ios.storeUrl": (value) => storeUrlError(value, "ios"),
  "ios.message": messageError,
  "support.email": emailError,
  "support.phone": phoneError,
  "app.maintenanceBanner": bannerError,
  "app.apiTimeoutMs": timeoutError,
};

/**
 * Every field that breaks a rule, with the sentence to show under it. The
 * Android minimum is also checked against the live Google Play version when
 * the server reported one.
 */
export function validateDraft(
  draft: ConfigDraft,
  liveAndroidVersion: string | null = null,
  storedAndroidMinVersion: string | null = null,
): FieldErrors {
  const value = trimmed(draft);
  const errors: FieldErrors = {};
  for (const key of FIELD_KEYS) {
    const message = RULES[key](value[key]);
    if (message !== null) {
      errors[key] = message;
    }
  }
  const unchanged = value["android.minVersion"] === storedAndroidMinVersion;
  if (errors["android.minVersion"] === undefined && !unchanged) {
    const liveError = aboveLiveError(value["android.minVersion"], liveAndroidVersion);
    if (liveError !== null) errors["android.minVersion"] = liveError;
  }
  return errors;
}

/** Reads the BE's 422 `errors` map, keeping only the fields this page shows. */
export function fieldErrorsFrom(body: unknown): FieldErrors {
  if (typeof body !== "object" || body === null || !("errors" in body)) return {};
  const errors = body.errors;
  if (typeof errors !== "object" || errors === null) return {};
  const result: FieldErrors = {};
  for (const key of FIELD_KEYS) {
    const message: unknown = Reflect.get(errors, key);
    if (typeof message === "string") {
      result[key] = message;
    }
  }
  return result;
}

/** Reads the posted form back into a draft. Missing fields become empty text. */
export function draftFromForm(form: FormData): ConfigDraft {
  const result = {} as ConfigDraft;
  for (const key of FIELD_KEYS) {
    const raw = form.get(key);
    result[key] = typeof raw === "string" ? raw : "";
  }
  return result;
}

/** Longest dial code first, so "+1 268" is not read as "+1". */
export function splitPhone(
  phone: string,
  countries: CountryCode[],
): { dial: string; number: string } {
  const compact = phone.replace(/\s/g, "");
  const match = [...countries]
    .sort((a, b) => b.dialCode.length - a.dialCode.length)
    .find((c) => compact.startsWith(c.dialCode));
  if (match === undefined) return { dial: "+91", number: compact.replace(/^\+/, "") };
  return { dial: match.dialCode, number: compact.slice(match.dialCode.length) };
}
