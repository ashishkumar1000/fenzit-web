import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { clearIdempotencyKey, meCreateJobAction, meCreateJobLoader } from "./meCreateJobLoaders";
import { clearSession, SESSION_KEY, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The New job action's validation and wire contract: local checks answer
// before any POST, an employee always assigns themself, the idempotency key
// rides the request and clears on success, and a 401 redirects to login.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let role: "owner" | "member" | "staff" = "member";
let meId = "u-emp";

beforeEach(() => {
  role = "member";
  meId = "u-emp";
  installFetchMock();
  setRespond(respondDefault);
  writeSession({ token: "tok-1", name: "Priya" });
  clearIdempotencyKey();
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    if (role === "staff") {
      return jsonResponse({
        id: "u-staff",
        role: null,
        name: "Ravi Staff",
        platformAdmin: true,
      });
    }
    return jsonResponse(
      role === "owner"
        ? { id: "u-owner", role: "company_admin", name: "Ravi", platformAdmin: false }
        : {
            id: meId,
            role: "employee",
            name: "Priya",
            platformAdmin: false,
            canCreateJobs: true,
          },
    );
  }
  if (url.endsWith("/api/v1/jobs") && url.includes("/api/v1/jobs")) {
    return jsonResponse({ id: "j-9", jobNumber: "JOB-9", status: "pending_approval" }, 201);
  }
  return jsonResponse({});
}

type ActionArgs = Parameters<typeof meCreateJobAction>[0];
type LoaderArgs = Parameters<typeof meCreateJobLoader>[0];

function post(fields: Record<string, string>): ActionArgs {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return {
    request: new Request("https://console.test/admin/me/new-job", {
      method: "POST",
      body: form,
    }),
    params: {},
  } as unknown as ActionArgs;
}

const validMember = {
  scheduledStart: "2026-11-12T03:30:00Z",
  skillId: "s-1",
  serviceLocation: "12 Nehru Road",
  description: "AC service",
  customerId: "c-1",
};

describe("meCreateJobLoader: session loss", () => {
  it("clears the session and redirects on 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    const error = await meCreateJobLoader({
      request: new Request("https://console.test/admin/me/new-job"),
      params: {},
    } as unknown as LoaderArgs).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("refuses a staff account on both the loader and the action with the refused address", async () => {
    role = "staff";
    const loaderError = await meCreateJobLoader({
      request: new Request("https://console.test/admin/me/new-job"),
      params: {},
    } as unknown as LoaderArgs).catch((caught: unknown) => caught);
    expect(loaderError).toBeInstanceOf(Response);
    expect((loaderError as Response).headers.get("Location")).toBe(
      "/admin?denied=%2Fadmin%2Fme%2Fnew-job",
    );
    const actionError = await meCreateJobAction(post(validMember)).catch(
      (caught: unknown) => caught,
    );
    expect(actionError).toBeInstanceOf(Response);
    expect((actionError as Response).headers.get("Location")).toBe(
      "/admin?denied=%2Fadmin%2Fme%2Fnew-job",
    );
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });
});

describe("meCreateJobAction: local validation sends nothing", () => {
  it.each([
    [
      "a missing start",
      { ...validMember, scheduledStart: "" },
      "That could not be sent. Fill the form and try again.",
    ],
    [
      "an invalid start",
      { ...validMember, scheduledStart: "nope" },
      "Start time is not valid. Please check it and try again.",
    ],
    ["a missing description", { ...validMember, description: "" }, "Describe the work first."],
    [
      "an invalid end",
      { ...validMember, scheduledEnd: "nope" },
      "End time is not valid. Please check it and try again.",
    ],
    [
      "an end before the start",
      { ...validMember, scheduledEnd: "2026-11-12T03:00:00Z" },
      "End time must be later than start time.",
    ],
    [
      "a new customer without a phone",
      { ...validMember, customerKind: "new", newCustomerName: "Asha", newCustomerPhone: "12" },
      "A new customer needs a name and a 6–15 digit phone number.",
    ],
    ["a missing existing customer", { ...validMember, customerId: "" }, "Pick a customer first."],
    ["a missing skill", { ...validMember, skillId: "" }, "Pick a skill first."],
    ["a missing location", { ...validMember, serviceLocation: "" }, "Say where the work happens."],
  ])("refuses %s without a POST", async (_label, fields, message) => {
    const result = await meCreateJobAction(post(fields));
    expect(result).toEqual({ state: "error", message });
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });

  it("refuses an owner with no technician without a POST", async () => {
    role = "owner";
    const result = await meCreateJobAction(post(validMember));
    expect(result).toEqual({ state: "error", message: "Pick who the job is for." });
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });

  it("refuses a member whose own id is empty without a POST", async () => {
    meId = "";
    const result = await meCreateJobAction(post(validMember));
    expect(result).toEqual({
      state: "error",
      message: "That could not be sent. Fill the form and try again.",
    });
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });
});

describe("meCreateJobAction: the create wire contract", () => {
  it("assigns the member to themself, includes end/priority/notes/new customer and clears the key", async () => {
    window.sessionStorage.setItem("fenzit.newjob.idempotencyKey", "key-123");
    const result = await meCreateJobAction(
      post({
        ...validMember,
        customerKind: "new",
        newCustomerName: "Asha",
        newCustomerPhone: "98765 43210",
        newCustomerAddress: "MG Road",
        newCustomerCity: "Pune",
        scheduledEnd: "2026-11-12T05:30:00Z",
        priority: "urgent",
        notesForTechnician: "Call first",
      }),
    );
    expect(result).toEqual({
      state: "done",
      job: { id: "j-9", jobNumber: "JOB-9", status: "pending_approval" },
      pendingApproval: true,
    });
    const sent = sentRequests().find((r) => r.method === "POST");
    expect(sent?.url).toContain("/api/v1/jobs");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok-1");
    expect(sent?.headers.get("x-idempotency-key")).toBe("key-123");
    expect(sent?.body).toEqual({
      technicianId: "u-emp",
      skillId: "s-1",
      serviceLocation: "12 Nehru Road",
      scheduledStart: "2026-11-12T03:30:00.000Z",
      scheduledEnd: "2026-11-12T05:30:00.000Z",
      description: "AC service",
      priority: "urgent",
      notesForTechnician: "Call first",
      newCustomer: {
        name: "Asha",
        countryCode: "+91",
        phoneNumber: "9876543210",
        address: "MG Road",
        city: "Pune",
      },
    });
    expect(window.sessionStorage.getItem("fenzit.newjob.idempotencyKey")).toBeNull();
  });

  it("uses the form's idempotency key over the stored one and reports an assigned job", async () => {
    window.sessionStorage.setItem("fenzit.newjob.idempotencyKey", "stored-key");
    setRespond((url) => {
      if (url.endsWith("/api/v1/jobs")) {
        return jsonResponse({ id: "j-10", jobNumber: "JOB-10", status: "scheduled" }, 201);
      }
      return respondDefault(url);
    });
    const result = await meCreateJobAction(post({ ...validMember, idempotencyKey: "form-key" }));
    expect(result).toMatchObject({ state: "done", pendingApproval: false });
    expect(
      sentRequests()
        .find((r) => r.method === "POST")
        ?.headers.get("x-idempotency-key"),
    ).toBe("form-key");
  });

  it("mints a fresh key per attempt when the form carries none", async () => {
    await meCreateJobAction(post(validMember));
    const first = sentRequests()
      .filter((r) => r.method === "POST")[0]
      ?.headers.get("x-idempotency-key");
    expect(first).toBeTruthy();
    expect(window.sessionStorage.getItem("fenzit.newjob.idempotencyKey")).toBeNull();
  });

  it("maps a create validation refusal to a plain-English error row", async () => {
    setRespond((url) =>
      url.endsWith("/api/v1/jobs")
        ? jsonResponse({ error_code: "VALIDATION_ERROR", message: "bad" }, 422)
        : respondDefault(url),
    );
    const result = await meCreateJobAction(post(validMember));
    expect(result).toEqual({
      state: "error",
      message: "Please correct the highlighted details and try again.",
    });
  });

  it("clears the session and redirects on 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    const error = await meCreateJobAction(post(validMember)).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });
});
