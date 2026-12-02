import { ApiError, FILE_TIMEOUT_MS, apiFetch } from "../../../services/api";

/**
 * The Profile tab's calls. Every profile read rides `GET /users/me` (already
 * fetched by the console shell), so there is no read function here — only the
 * two saves and the two presigned upload flows the mobile app already uses.
 */

export interface BusinessTypeOption {
  code: string;
  label: string;
}

/** The personal employment fields the person may change on their own row. */
export interface MyWorkPatch {
  dateOfBirth?: string | null;
  fatherName?: string | null;
  motherName?: string | null;
  spouseName?: string | null;
  designation?: string | null;
  department?: string | null;
}

export interface MyProfilePatch extends MyWorkPatch {
  name?: string;
  email?: string | null;
}

export interface CompanyDetailsPatch {
  companyName?: string;
  address?: string | null;
  upiVpa?: string | null;
  gstin?: string | null;
  businessTypeCodes?: string[];
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** `PATCH /users/me` — identity and personal work details in one save. */
export function saveMyProfile(
  token: string,
  patch: MyProfilePatch,
  signal?: AbortSignal,
): Promise<unknown> {
  return apiFetch("/api/v1/users/me", {
    method: "PATCH",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify(patch),
    signal,
  });
}

/** `PATCH /company` — the owner's company details and business types. */
export function updateCompanyDetails(
  token: string,
  patch: CompanyDetailsPatch,
  signal?: AbortSignal,
): Promise<unknown> {
  return apiFetch("/api/v1/company", {
    method: "PATCH",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify(patch),
    signal,
  });
}

/** The pickable business types (the catalog, not just this company's). */
export function fetchBusinessTypes(
  token: string,
  signal?: AbortSignal,
): Promise<BusinessTypeOption[]> {
  return apiFetch<{ businessTypes: BusinessTypeOption[] }>("/api/v1/business-types", {
    headers: auth(token),
    signal,
  }).then((body) =>
    // A renamed or missing field degrades to "no options" rather than crashing
    // the card; the selected types are shown from the profile regardless.
    Array.isArray(body?.businessTypes) ? body.businessTypes : [],
  );
}

interface UploadTicket {
  uploadUrl: string;
  key: string;
  expiresAt: string;
  maxBytes: number;
}

/**
 * Puts the file straight into R2 with the presigned link. No auth header: the
 * signature in the URL is the credential. The Content-Type must match the one
 * the backend signed, or R2 refuses the request.
 */
export async function uploadToPresignedUrl(
  uploadUrl: string,
  file: File,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
    // Navigating away cancels the upload too, not only the timeout.
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(FILE_TIMEOUT_MS)])
      : AbortSignal.timeout(FILE_TIMEOUT_MS),
  });
  if (!response.ok) {
    // R2's own errors are XML and not for people. Status 0 is the "no usable
    // response" case, whose message is shown as written.
    throw new ApiError(0, "The upload did not finish. Please try again.");
  }
}

/** Photo: request a link, upload, confirm — the same three steps the app uses. */
export async function uploadMyAvatar(
  token: string,
  file: File,
  signal?: AbortSignal,
): Promise<void> {
  const ticket = await apiFetch<UploadTicket>("/api/v1/users/me/avatar/upload-url", {
    method: "POST",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify({ mimeType: file.type, sizeBytes: file.size }),
    signal,
  });
  await uploadToPresignedUrl(ticket.uploadUrl, file, signal);
  await apiFetch("/api/v1/users/me/avatar", {
    method: "PUT",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify({ key: ticket.key }),
    signal,
  });
}

/** Logo: the same flow, under the company's own key space. */
export async function uploadCompanyLogo(
  token: string,
  file: File,
  signal?: AbortSignal,
): Promise<void> {
  const ticket = await apiFetch<UploadTicket>("/api/v1/company/logo/upload-url", {
    method: "POST",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify({ mimeType: file.type, sizeBytes: file.size }),
    signal,
  });
  await uploadToPresignedUrl(ticket.uploadUrl, file, signal);
  await apiFetch("/api/v1/company/logo", {
    method: "PUT",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify({ key: ticket.key }),
    signal,
  });
}

export function removeCompanyLogo(token: string, signal?: AbortSignal): Promise<unknown> {
  return apiFetch("/api/v1/company/logo", {
    method: "DELETE",
    headers: auth(token),
    signal,
  });
}
