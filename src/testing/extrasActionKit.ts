import { afterAll, afterEach, beforeAll, beforeEach } from "bun:test";
import type { ActionFunctionArgs } from "react-router";
import { adminExtrasAction, type ExtrasIntent } from "../features/admin/extrasAction";
import { writeSession } from "../services/session";
import type { OffCycleLineView } from "../features/admin/extrasApi";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
  type SentRequest,
} from "./fetchMock";

// Shared by the extras action tests: an owner session, a fake BE for the
// four extra-payment routes plus the two over-salary reads, and form helpers.

export const MEMBERSHIP = "11111111-1111-4111-8111-111111111111";
export const OTHER_MEMBERSHIP = "22222222-2222-4222-8222-222222222222";
export const USER = "33333333-3333-4333-8333-333333333333";
export const LINE = "44444444-4444-4444-8444-444444444444";
export const GROUP = "55555555-5555-4555-8555-555555555555";
export const KEY = "66666666-6666-4666-8666-666666666666";
export const KEY_2 = "77777777-7777-4777-8777-777777777777";

export const OWNER = {
  id: "u-owner",
  role: "company_admin",
  name: "Ravi Kumar",
  platformAdmin: false,
  email: null,
  countryCode: "+91",
  phoneNumber: "9900000001",
  employeeCode: null,
  status: "active",
  isOwner: true,
};

export const err = (status: number, code: string, message?: string): Response =>
  jsonResponse({ error_code: code, ...(message === undefined ? {} : { message }) }, status);

/** What the fake BE answers; tests tweak the fields, not the routing. */
export const be = {
  me: OWNER as unknown,
  post: (): Response => jsonResponse({ id: LINE }, 201),
  patch: (): Response => jsonResponse({ id: LINE }),
  del: (): Response => new Response(null, { status: 204 }),
  structures: (): Response =>
    jsonResponse([
      {
        effectiveFrom: "2026-01-01",
        lines: [{ componentId: "c1", componentName: "Basic", amount: "30000.00" }],
      },
    ]),
  lines: (): Response => jsonResponse([]),
};

export function resetBe(): void {
  be.me = OWNER;
  be.post = () => jsonResponse({ id: LINE }, 201);
  be.patch = () => jsonResponse({ id: LINE });
  be.del = () => new Response(null, { status: 204 });
  be.structures = () =>
    jsonResponse([
      {
        effectiveFrom: "2026-01-01",
        lines: [{ componentId: "c1", componentName: "Basic", amount: "30000.00" }],
      },
    ]);
  be.lines = () => jsonResponse([]);
}

export function respond(url: string): Response | Promise<Response> {
  const method = sentRequests().at(-1)?.method ?? "GET";
  const { pathname } = new URL(url);
  if (pathname.endsWith("/users/me")) return jsonResponse(be.me);
  if (pathname.endsWith("/salary-structures")) return be.structures();
  if (pathname.includes("/off-cycle-lines")) {
    if (method === "POST") return be.post();
    if (method === "PATCH") return be.patch();
    if (method === "DELETE") return be.del();
    return be.lines();
  }
  return jsonResponse({});
}

export function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

/** A valid Add: ₹5,000 bonus for the salary month. */
export const ADD = {
  membershipId: MEMBERSHIP,
  employeeUserId: USER,
  employeeName: "Asha",
  month: "2026-11",
  label: "Diwali bonus",
  amount: "5000",
  idempotencyKey: KEY,
};

/** A valid Edit of an existing line. */
export const EDIT = {
  membershipId: MEMBERSHIP,
  originalMembershipId: MEMBERSHIP,
  employeeUserId: USER,
  employeeName: "Asha",
  month: "2026-11",
  label: "Diwali bonus",
  amount: "5000",
  lineId: LINE,
};

export function run(intent: ExtrasIntent, fields: Record<string, string>) {
  const request = new Request("https://api.test.example/admin/company/payroll", {
    method: "POST",
  });
  const args = {
    request,
    params: {},
    context: {},
  } as unknown as ActionFunctionArgs;
  return adminExtrasAction(args, form(fields), intent);
}

export const writes = (): SentRequest[] =>
  sentRequests().filter((r) => r.method !== "GET" && !r.url.endsWith("/users/me"));

export const reads = (suffix: string): SentRequest[] =>
  sentRequests().filter((r) => r.method === "GET" && new URL(r.url).pathname.endsWith(suffix));

/** An existing line for the same employee (defaults: Rs 20,000, staged). */
export const other = (over: Partial<OffCycleLineView>): OffCycleLineView =>
  ({
    id: "99999999-9999-4999-8999-999999999999",
    membershipId: MEMBERSHIP,
    label: "Other",
    amount: 20000,
    status: "staged",
    ...over,
  }) as OffCycleLineView;

/** The per-test setup every extras action file shares: API base, owner session, fake BE. */
export function setupExtrasHarness(): void {
  beforeAll(() => useApiBase());
  afterAll(() => clearApiBase());
  beforeEach(() => {
    installFetchMock();
    writeSession({ token: "tok-1", name: "Ravi" });
    resetBe();
    setRespond(respond);
  });
  afterEach(() => {
    restoreFetchMock();
    window.localStorage.clear();
  });
}
