import { redirect } from "react-router";
import { ApiError } from "../../../services/api";
import { clearSession } from "../../../services/session";
import { messageForError } from "../../../utils/errorMessages";
import { invalidateIdentityCache } from "../identityCache";
import { loadMe, requireConsoleRole } from "../adminLoader";
import {
  removeCompanyLogo,
  saveMyProfile,
  updateCompanyDetails,
  uploadCompanyLogo,
  uploadMyAvatar,
  type CompanyDetailsPatch,
  type MyProfilePatch,
} from "./profileApi";

/** Which card owns the outcome — each card reads only its own result. */
export type ProfileSection = "details" | "company" | "avatar" | "logo";

export type ProfileActionResult =
  | { kind: "profile"; state: "done"; section: ProfileSection }
  | { kind: "profile"; state: "error"; section: ProfileSection; message: string };

const IMAGE_TYPES = new Set(["image/png", "image/jpeg"]);
const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
const IMAGE_COPY = "Choose a PNG or JPG image up to 2 MB.";

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Absent stays absent; a blank field clears the value (the API's null). */
function clearable(value: string): string | null {
  return value === "" ? null : value;
}

/** The personal fields that live on the membership row, not the user row. */
const EMPLOYMENT_FIELDS = [
  "dateOfBirth",
  "fatherName",
  "motherName",
  "spouseName",
  "designation",
  "department",
] as const satisfies ReadonlyArray<keyof MyProfilePatch>;

function bad(section: ProfileSection, message: string): ProfileActionResult {
  return { kind: "profile", state: "error", section, message };
}

/**
 * The Profile tab's writes. `GET /users/me` is the read; these extend the
 * existing `PATCH /users/me`, `PATCH /company` and the two presigned upload
 * flows. Every success invalidates the shell's identity cache, so the sidebar
 * name and the company logo row refresh in the same revalidation.
 */
export async function profileSettingsAction(
  request: Request,
  form: FormData,
): Promise<ProfileActionResult> {
  const intent = String(form.get("intent") ?? "");
  const section: ProfileSection =
    intent === "profile-company"
      ? "company"
      : intent === "profile-avatar"
        ? "avatar"
        : intent === "profile-logo" || intent === "profile-logo-remove"
          ? "logo"
          : "details";

  try {
    if (intent === "profile-company") {
      return await saveCompany(request, form, section);
    }
    if (intent === "profile-logo" || intent === "profile-logo-remove") {
      return await saveLogo(request, form, intent);
    }

    // Identity, work and the person's own photo need no company role: the
    // token is the scope, exactly as the app's own profile save works.
    if (intent === "profile-avatar") {
      const file = form.get("photo");
      const refusal = fileRefusal(file);
      if (refusal !== null) return bad(section, refusal);
      const { token } = await loadMe(request);
      await uploadMyAvatar(token, file as File, request.signal);
      invalidateIdentityCache();
      return { kind: "profile", state: "done", section };
    }

    if (intent !== "profile-details") {
      return bad("details", "We could not understand this request. Please try again.");
    }
    const name = text(form, "name");
    const email = text(form, "email");
    if (name === "") return bad("details", "Enter your name.");
    if (email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return bad("details", "Enter a valid email address.");
    }
    // One save for both rows: identity and the personal employment fields go
    // in the same PATCH, so the backend's transaction commits them together.
    // A person with no company (Fenzit staff) never gets the employment form,
    // so those keys stay absent — a blank one would read as an employment
    // write and the backend refuses that without a company.
    const patch: MyProfilePatch = {
      name,
      email: clearable(email.toLowerCase()),
    };
    for (const field of EMPLOYMENT_FIELDS) {
      if (form.has(field)) patch[field] = clearable(text(form, field));
    }
    const { token } = await loadMe(request);
    await saveMyProfile(token, patch, request.signal);
    invalidateIdentityCache();
    return { kind: "profile", state: "done", section };
  } catch (error) {
    return actionError(error, request, section);
  }
}

async function saveCompany(
  request: Request,
  form: FormData,
  section: ProfileSection,
): Promise<ProfileActionResult> {
  // The role check throws the console's own "not for you" redirect, which is
  // navigation — it never logs the person out the way a raw 403 would.
  const { token } = await requireConsoleRole(request, ["owner"]);
  const companyName = text(form, "companyName");
  if (companyName === "") return bad(section, "Enter your company name.");
  const codes = form.getAll("businessTypeCodes").map(String);
  // Only when the chips were on screen: a failed catalog read with nothing
  // saved must not stop the owner saving the rest of the card.
  if (codes.length === 0 && form.get("businessTypesReady") !== null) {
    return bad(section, "Pick at least one business type.");
  }

  const patch: CompanyDetailsPatch = {
    companyName,
    address: clearable(text(form, "address")),
    upiVpa: clearable(text(form, "upiVpa")),
    gstin: clearable(text(form, "gstin").toUpperCase()),
    businessTypeCodes: codes,
  };
  await updateCompanyDetails(token, patch, request.signal);
  invalidateIdentityCache();
  return { kind: "profile", state: "done", section };
}

async function saveLogo(
  request: Request,
  form: FormData,
  intent: string,
): Promise<ProfileActionResult> {
  const { token } = await requireConsoleRole(request, ["owner"]);
  if (intent === "profile-logo-remove") {
    await removeCompanyLogo(token, request.signal);
    invalidateIdentityCache();
    return { kind: "profile", state: "done", section: "logo" };
  }
  const file = form.get("logo");
  const refusal = fileRefusal(file);
  if (refusal !== null) return bad("logo", refusal);
  await uploadCompanyLogo(token, file as File, request.signal);
  invalidateIdentityCache();
  return { kind: "profile", state: "done", section: "logo" };
}

/** The same rule the backend enforces, checked before a wasted upload. */
function fileRefusal(value: FormDataEntryValue | null): string | null {
  if (!(value instanceof File) || value.size === 0) return IMAGE_COPY;
  if (!IMAGE_TYPES.has(value.type)) return IMAGE_COPY;
  if (value.size > IMAGE_MAX_BYTES) return IMAGE_COPY;
  return null;
}

function actionError(
  error: unknown,
  request: Request,
  section: ProfileSection,
): ProfileActionResult {
  if (error instanceof Response) throw error;
  if (request.signal.aborted) throw error;
  if (error instanceof ApiError && error.status === 401) {
    clearSession();
    throw redirect("/login");
  }
  // A 403 is a permission answer here, not a dead session: the role gate
  // already ran, so this is the server disagreeing — show it and stay.
  return bad(section, messageForError(error));
}
