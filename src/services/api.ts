// Direct CORS calls to fenzit-be. The browser calls the API origin from
// VITE_API_BASE_URL; fenzit-be allows this web origin through its
// CORS_ALLOWED_ORIGINS setting.

import { getApiBaseUrl } from "../config/env";

/**
 * Longest wait for a response, including reading the body. Raised from 15 s to
 * 30 s on the owner's request (2026-11-30): a cold fenzit-be or a heavy console
 * read was turning into a timeout error.
 */
export const API_TIMEOUT_MS = 30_000;

/**
 * Longest wait when the response is a file, not JSON. A PDF or a spreadsheet is
 * read as one body, so it gets its own, longer budget: a slow multi-megabyte
 * download must not abort at the JSON timeout.
 */
export const FILE_TIMEOUT_MS = 120_000;

const NETWORK_MESSAGE =
  "Could not connect to the server. Please check your internet connection and try again.";
const TIMEOUT_MESSAGE = "The server is taking too long to respond. Please try again.";
const UNREADABLE_MESSAGE = "The server sent a response the app could not read.";

/**
 * A failed API call. `status` is the HTTP status, or 0 when no response came
 * back (network failure or timeout). `errorCode` is the BE's `error_code`, when
 * the error body has one. Branch on `errorCode`, never on `message`.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly errorCode?: string,
    /** The parsed error body, when there was one. Narrow it before use: a 422 carries field errors here. */
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const CORRELATION_HEADER = "X-Correlation-Id";
export const SESSION_HEADER = "X-Session-Id";
/** Staff only: names the company a company-scoped call acts on. The BE ignores it for anyone else. */
export const COMPANY_HEADER = "X-Company-Id";
/**
 * Marks a development client (spec-dev-client-sms-skip). The Vite dev server
 * sends `dev`; fenzit-be then skips the SMS provider for this request while its
 * pre-release flag is on, so local testing never spends SMS credit. A built
 * bundle sends no header, and absent means production.
 */
export const CLIENT_CHANNEL_HEADER = "X-Client-Channel";
export const DEV_CLIENT_CHANNEL = "dev";

/**
 * A staff company-scoped call was made with no company picked. Thrown before
 * any request is sent, so no call goes out without the header. Branch on the
 * class, never on `message`.
 */
export class NoCompanySelectedError extends Error {
  constructor() {
    super("No company selected");
    this.name = "NoCompanySelectedError";
  }
}

export interface ApiFetchOptions {
  /** Where the base URL comes from. Defaults to the build's VITE_API_BASE_URL. */
  resolveBaseUrl?: () => string;
  /** Overrides API_TIMEOUT_MS. Tests use a short value. */
  timeoutMs?: number;
  /** Overrides the global fetch. Tests use a stub. */
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
  /** Overrides the ID generator. Tests use a fixed value. */
  newId?: () => string;
  /**
   * Whether this is a dev-server build. Defaults to `import.meta.env.DEV`, which
   * Vite replaces at build time. Tests inject it: `import.meta.env` is not a
   * shared mutable object on every Bun version, so mutating it is not portable.
   */
  isDev?: () => boolean;
}

/**
 * Builds an apiFetch with the given options. The app uses the default `apiFetch`.
 *
 * Each call sends a new `X-Correlation-Id`. Every call from this page load
 * shares one `X-Session-Id`. The BE logs both, so a bug report can be traced.
 */
export function createApiFetch(options: ApiFetchOptions = {}) {
  const resolveBaseUrl = options.resolveBaseUrl ?? getApiBaseUrl;
  const timeoutMs = options.timeoutMs ?? API_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? ((url, init) => fetch(url, init));
  const newId = options.newId ?? (() => crypto.randomUUID());
  const isDev = options.isDev ?? (() => import.meta.env.DEV);
  const sessionId = newId();

  /**
   * Returns `T` from the JSON body. For an endpoint that answers `204 No Content`,
   * call `apiFetch<void>(...)`. An empty `200` breaks the JSON contract and throws.
   */
  return async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
    // Resolved before the try block, so a config error is not mistaken for a network error.
    const url = `${resolveBaseUrl()}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    // Normalise headers first: a Headers instance or a tuple array would spread to nothing.
    const headers = new Headers(init.headers);
    if (!headers.has("Accept")) {
      headers.set("Accept", "application/json");
    }
    if (!headers.has(CORRELATION_HEADER)) {
      headers.set(CORRELATION_HEADER, newId());
    }
    if (!headers.has(SESSION_HEADER)) {
      headers.set(SESSION_HEADER, sessionId);
    }
    // Dev server only: a built bundle has `import.meta.env.DEV === false`.
    // Set inside createApiFetch so every client built from it (including the
    // import screen's slowFetch) carries it; fetchXlsx is a plain fetch and
    // deliberately sends nothing (it has no SMS path).
    if (isDev()) {
      headers.set(CLIENT_CHANNEL_HEADER, DEV_CLIENT_CHANNEL);
    }
    // Honour the caller's own cancel signal as well as the timeout.
    const signal = init.signal
      ? AbortSignal.any([init.signal, controller.signal])
      : controller.signal;

    try {
      const response = await fetchImpl(url, { ...init, headers, signal });
      return await parseResponse<T>(response);
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      // The caller cancelled: pass the abort through so it is not shown as a network error.
      if (init.signal?.aborted) {
        throw error;
      }
      throw new ApiError(0, controller.signal.aborted ? TIMEOUT_MESSAGE : NETWORK_MESSAGE);
    } finally {
      clearTimeout(timer);
    }
  };
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const { errorCode, body } = await readErrorBody(response);
    throw new ApiError(
      response.status,
      `Request failed with status ${response.status}`,
      errorCode,
      body,
    );
  }

  // 204 is a deliberate "no content" answer, so the caller asked for `void`.
  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (text === "") {
    throw new ApiError(response.status, UNREADABLE_MESSAGE);
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(response.status, UNREADABLE_MESSAGE);
  }
}

async function readErrorBody(response: Response): Promise<{ errorCode?: string; body?: unknown }> {
  try {
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null) {
      return {};
    }
    const errorCode =
      "error_code" in body && typeof body.error_code === "string" ? body.error_code : undefined;
    return { errorCode, body };
  } catch {
    return {};
  }
}

export const apiFetch = createApiFetch();
