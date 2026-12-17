import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { approvalQueueAction } from "./approvalLoaders";
import {
  fetchCustomerOptions,
  fetchJobForEdit,
  fetchSkillOptions,
  updatePendingJob,
} from "./approvalApi";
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

// The approval queue's edit/detail client guards and action validation: the
// detail unwraps {job}, rejects missing ids, the pickers filter malformed
// rows and refuse non-arrays, and invalid decisions/edits never reach the wire.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-owner", name: "Ravi" });
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function jobDetail(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "j-1",
    jobNumber: "JB-1",
    customerId: "c-1",
    technicianId: "u-1",
    serviceLocation: "12 Nehru Road",
    scheduledStart: "2026-11-12T03:30:00Z",
    scheduledEnd: null,
    status: "pending_approval",
    priority: "urgent",
    description: "AC service",
    notesForTechnician: "Bring ladder",
    skill: { id: "s-1", name: "AC" },
    customer: { name: "Sharma Traders" },
    technician: { name: "Priya Nair" },
    ...overrides,
  };
}

describe("fetchJobForEdit", () => {
  it("unwraps a {job} response and maps every field", async () => {
    setRespond(() => jsonResponse({ job: jobDetail() }));
    const job = await fetchJobForEdit("tok", "j/1");
    expect(job).toMatchObject({
      id: "j-1",
      jobNumber: "JB-1",
      customerId: "c-1",
      technicianId: "u-1",
      priority: "urgent",
      description: "AC service",
      notesForTechnician: "Bring ladder",
      skill: { id: "s-1", name: "AC" },
      customerName: "Sharma Traders",
      technicianName: "Priya Nair",
    });
    const sent = sentRequests().at(-1);
    expect(sent?.url).toContain("/api/v1/jobs/j%2F1");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok");
  });

  it("maps null skill/customer/technician and missing optional text to safe defaults", async () => {
    setRespond(() =>
      jsonResponse({
        id: "j-2",
        skill: null,
        customer: null,
        technician: null,
      }),
    );
    const job = await fetchJobForEdit("tok", "j-2");
    expect(job.skill).toBeNull();
    expect(job.customerName).toBeNull();
    expect(job.technicianName).toBeNull();
    expect(job.jobNumber).toBe("");
    expect(job.description).toBe("");
  });

  it.each([[null], ["nope"], [{}]])("refuses a missing id payload: %p", async (body) => {
    setRespond(() => jsonResponse(body));
    const error = await fetchJobForEdit("tok", "j-1").catch((caught: unknown) => caught);
    expect((error as Error).message).toBe("The job detail did not look as expected.");
  });
});

describe("picker option clients", () => {
  it("accepts the wrapped skills list and an unwrapped array, filtering empty rows", async () => {
    setRespond(() =>
      jsonResponse({
        skills: [
          { id: "s-1", name: "AC" },
          { id: "", name: "Bad" },
        ],
      }),
    );
    expect(await fetchSkillOptions("tok")).toEqual([{ id: "s-1", name: "AC" }]);

    setRespond(() => jsonResponse([{ id: "s-2", name: "Plumbing" }, { id: "s-3" }]));
    expect(await fetchSkillOptions("tok")).toEqual([{ id: "s-2", name: "Plumbing" }]);
  });

  it("refuses a non-array skill list or malformed customer page", async () => {
    setRespond(() => jsonResponse({ skills: "nope" }));
    let error = await fetchSkillOptions("tok").catch((caught: unknown) => caught);
    expect((error as Error).message).toBe("The skill list did not look as expected.");

    setRespond(() => jsonResponse({ data: "nope" }));
    error = await fetchCustomerOptions("tok").catch((caught: unknown) => caught);
    expect((error as Error).message).toBe("The customer list did not look as expected.");
  });

  it("maps customer options and drops blank names/ids", async () => {
    setRespond(() =>
      jsonResponse({
        data: [
          { id: "c-1", name: "Asha" },
          { id: "c-2", name: "" },
          { id: "", name: "X" },
        ],
      }),
    );
    expect(await fetchCustomerOptions("tok")).toEqual([{ id: "c-1", name: "Asha" }]);
    expect(sentRequests().at(-1)?.url).toContain("/api/v1/customers?limit=50");
  });
});

describe("updatePendingJob", () => {
  it("patches the job with the edit object and bearer token", async () => {
    setRespond(() => new Response(null, { status: 204 }));
    await updatePendingJob("tok", "j/1", { description: "New" });
    const sent = sentRequests().at(-1);
    expect(sent?.method).toBe("PATCH");
    expect(sent?.url).toContain("/api/v1/jobs/j%2F1");
    expect(sent?.body).toEqual({ description: "New" });
  });
});

describe("approvalQueueAction", () => {
  type ActionArgs = Parameters<typeof approvalQueueAction>[0];

  function post(fields: Record<string, string>): ActionArgs {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.set(key, value);
    return {
      request: new Request("https://console.test/admin/company/jobs", {
        method: "POST",
        body: form,
      }),
      params: {},
    } as unknown as ActionArgs;
  }

  function respondOwner(url: string): Response {
    if (url.endsWith("/users/me")) {
      return jsonResponse({
        id: "u-owner",
        role: "company_admin",
        name: "Ravi",
        platformAdmin: false,
      });
    }
    if (url.includes("/approval")) return jsonResponse({}, 200);
    if (/\/api\/v1\/jobs\/j-1$/.test(url)) return jsonResponse({}, 200);
    return jsonResponse({});
  }

  beforeEach(() => setRespond(respondOwner));

  it.each([
    ["a missing jobId", { intent: "decide", jobId: "", decision: "approve" }],
    ["an unknown decision", { intent: "decide", jobId: "j-1", decision: "maybe" }],
    ["a missing decision", { intent: "decide", jobId: "j-1" }],
  ])("refuses %s without posting", async (_label, fields) => {
    const result = await approvalQueueAction(post(fields));
    expect(result).toEqual({
      state: "error",
      jobId: fields.jobId ?? "",
      message: "We could not complete this action. Please try again.",
    });
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });

  it("approves with no reason and rejects with the trimmed reason", async () => {
    expect(
      await approvalQueueAction(post({ intent: "decide", jobId: "j-1", decision: "approve" })),
    ).toEqual({ state: "done", jobId: "j-1" });
    expect(sentRequests().at(-1)?.body).toEqual({ decision: "approve" });

    await approvalQueueAction(
      post({ intent: "decide", jobId: "j-1", decision: "reject", reason: "  Bad work  " }),
    );
    expect(sentRequests().at(-1)?.body).toEqual({ decision: "reject", reason: "Bad work" });
  });

  it("refuses an edit-save with no jobId or a missing/unknown intent", async () => {
    expect(await approvalQueueAction(post({ intent: "edit-save", jobId: "" }))).toEqual({
      state: "error",
      jobId: "",
      message: "We could not save your changes. Please try again.",
    });
    expect(await approvalQueueAction(post({ jobId: "j-1" }))).toEqual({
      state: "error",
      jobId: "j-1",
      message: "We could not complete this action. Please try again.",
    });
    expect(sentRequests().some((r) => r.method === "PATCH")).toBe(false);
  });

  it.each([
    [
      "an invalid start",
      { intent: "edit-save", jobId: "j-1", scheduledStart: "not-a-date" },
      "Start time is not valid. Please check it and try again.",
    ],
    [
      "an invalid end",
      {
        intent: "edit-save",
        jobId: "j-1",
        scheduledStart: "2026-11-12T03:30:00Z",
        scheduledEnd: "nope",
      },
      "End time is not valid. Please check it and try again.",
    ],
    [
      "an end before the start",
      {
        intent: "edit-save",
        jobId: "j-1",
        scheduledStart: "2026-11-12T04:00:00Z",
        scheduledEnd: "2026-11-12T03:30:00Z",
      },
      "End time must be later than start time.",
    ],
    [
      "an end equal to the start",
      {
        intent: "edit-save",
        jobId: "j-1",
        scheduledStart: "2026-11-12T03:30:00Z",
        scheduledEnd: "2026-11-12T03:30:00Z",
      },
      "End time must be later than start time.",
    ],
  ])("refuses %s without patching", async (_label, fields, message) => {
    expect(await approvalQueueAction(post(fields))).toEqual({
      state: "error",
      jobId: "j-1",
      message,
    });
    expect(sentRequests().some((r) => r.method === "PATCH")).toBe(false);
  });

  it("maps the full edit form to only the carried fields and ISO instants", async () => {
    const result = await approvalQueueAction(
      post({
        intent: "edit-save",
        jobId: "j-1",
        description: "New description",
        scheduledStart: "2026-11-12T09:00:00+05:30",
        scheduledEnd: "2026-11-12T11:30:00+05:30",
        notesForTechnician: "Bring ladder",
        technicianId: "u-2",
        priority: "urgent",
        serviceLocation: "MG Road",
        skillId: "s-2",
        customerId: "c-9",
      }),
    );
    expect(result).toEqual({ state: "done", jobId: "j-1" });
    const patch = sentRequests().find((r) => r.method === "PATCH");
    expect(patch?.body).toEqual({
      description: "New description",
      scheduledStart: "2026-11-12T03:30:00.000Z",
      scheduledEnd: "2026-11-12T06:00:00.000Z",
      notesForTechnician: "Bring ladder",
      technicianId: "u-2",
      priority: "urgent",
      serviceLocation: "MG Road",
      skillId: "s-2",
      customerId: "c-9",
    });
  });

  it("clears the session and redirects on 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondOwner(url)));
    const error = await approvalQueueAction(
      post({ intent: "decide", jobId: "j-1", decision: "approve" }),
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("refuses a non-owner decision with the refused address and no write", async () => {
    setRespond((url) =>
      url.endsWith("/users/me")
        ? jsonResponse({
            id: "u-emp",
            role: "employee",
            name: "Priya",
            platformAdmin: false,
          })
        : respondOwner(url),
    );
    const error = await approvalQueueAction(
      post({ intent: "decide", jobId: "j-1", decision: "approve" }),
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe(
      "/admin?denied=%2Fadmin%2Fcompany%2Fjobs",
    );
    expect(sentRequests().filter((r) => r.method === "POST")).toHaveLength(0);
  });
});
