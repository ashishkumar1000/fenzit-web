import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminJobDetailLoader } from "./adminJobDetailLoader";
import { fetchJobDetail } from "./jobDetailApi";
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

// Job detail API and loader contract: the detail may be wrapped or flat, a
// missing id/number is rejected, every malformed nested list degrades safely,
// and the loader maps 404 to not-found while 401 ends the session.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

let role: "owner" | "member" | "staff" = "owner";
let detailStatus = 200;
let detailBody: unknown;

beforeEach(() => {
  role = "owner";
  detailStatus = 200;
  detailBody = {
    id: "j-1",
    jobNumber: "JB-1",
    status: "scheduled",
    priority: "urgent",
    serviceLocation: "12 Nehru Road",
    scheduledStart: "2026-11-12T03:30:00Z",
    scheduledEnd: null,
    completedAt: null,
    description: "AC service",
    notesForTechnician: null,
    decidedAt: null,
    rejectionReason: null,
    createdAt: "2026-11-12T02:00:00Z",
    currentStep: null,
    currentStepIndex: null,
    skill: { id: "s-1", name: "AC" },
    technician: {
      id: "u-1",
      name: "Priya",
      countryCode: "+91",
      phoneNumber: "9876543210",
      skills: ["AC", 7, null],
    },
    customer: { id: "c-1", name: "Sharma", countryCode: "+91", phoneNumber: "9876500000" },
    activityLog: [
      { id: "l-1", eventType: "job_submitted", actorName: null, createdAt: "2026-11-12T02:00:00Z" },
      "bad",
    ],
    attachments: [{ id: "a-1", type: "photo", url: null, createdAt: "2026-11-12T02:00:00Z" }, 3],
    workflowTemplate: {
      steps: [
        {
          key: "arrived",
          label: "Arrived",
          requiresPhoto: true,
          requiresSignature: false,
          setsStatus: "in_progress",
        },
      ],
    },
  };
  installFetchMock();
  setRespond(respondDefault);
  writeSession({ token: "tok-1", name: "Ravi" });
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    const me =
      role === "owner"
        ? { id: "u-own", role: "company_admin", name: "Ravi", platformAdmin: false }
        : role === "member"
          ? { id: "u-emp", role: "employee", name: "Priya", platformAdmin: false }
          : { id: "u-staff", role: null, name: "Ravi", platformAdmin: true };
    return jsonResponse(me);
  }
  if (/\/api\/v1\/jobs\//.test(url)) return jsonResponse(detailBody, detailStatus);
  return jsonResponse({});
}

type LoaderArgs = Parameters<typeof adminJobDetailLoader>[0];

function loaderArgs(jobId?: string): LoaderArgs {
  return {
    request: new Request("https://console.test/admin/company/jobs/j-1"),
    params: jobId === undefined ? {} : { jobId },
  } as unknown as LoaderArgs;
}

async function thrown(run: Promise<unknown>): Promise<unknown> {
  try {
    await run;
  } catch (error) {
    return error;
  }
  return null;
}

describe("fetchJobDetail", () => {
  it("gets the encoded job URL with the bearer token and maps the flat payload", async () => {
    const job = await fetchJobDetail("tok-1", "j/1");
    const sent = sentRequests().at(-1);
    expect(sent?.url).toContain("/api/v1/jobs/j%2F1");
    expect(sent?.headers.get("authorization")).toBe("Bearer tok-1");
    expect(job.id).toBe("j-1");
    expect(job.technician?.skills).toEqual(["AC"]);
    expect(job.activityLog).toHaveLength(1);
    expect(job.attachments).toHaveLength(1);
    expect(job.workflowTemplate?.version).toBe(0);
    expect(job.workflowTemplate?.steps).toHaveLength(1);
  });

  it("unwraps a { job } response", async () => {
    setRespond(() => jsonResponse({ job: detailBody }));
    const job = await fetchJobDetail("tok", "j-1");
    expect(job.jobNumber).toBe("JB-1");
  });

  it("rejects a non-object or missing id/jobNumber payload", async () => {
    for (const bad of [null, { id: "j-1" }, { jobNumber: "JB-1" }, { id: "", jobNumber: "JB-1" }]) {
      setRespond(() => jsonResponse(bad));
      const error = await fetchJobDetail("tok", "j-1").catch((caught: unknown) => caught);
      expect((error as Error).message).toBe("The job detail did not look as expected.");
    }
  });

  it("degrades malformed nested sections to empty/null defaults", async () => {
    setRespond(() =>
      jsonResponse({
        id: "j-1",
        jobNumber: "JB-1",
        skill: { id: "s-1", name: null },
        technician: { id: "", name: "Nameless" },
        customer: { name: null },
        activityLog: {},
        attachments: "none",
        workflowTemplate: [],
        currentStepIndex: "2",
      }),
    );
    const job = await fetchJobDetail("tok", "j-1");
    expect(job.skill).toBeNull();
    expect(job.technician).toBeNull();
    expect(job.customer).toBeNull();
    expect(job.activityLog).toEqual([]);
    expect(job.attachments).toEqual([]);
    expect(job.workflowTemplate).toBeNull();
    expect(job.currentStepIndex).toBeNull();
    expect(job.priority).toBeNull();
    expect(job.status).toBe("");
  });
});

describe("adminJobDetailLoader", () => {
  it("returns the job and owner role on a found job", async () => {
    detailBody = { ...(detailBody as Record<string, unknown>), currentStepIndex: 1 };
    const data = await adminJobDetailLoader(loaderArgs("j-1"));
    expect(data.state).toBe("ok");
    if (data.state === "ok") {
      expect(data.role).toBe("owner");
      expect(data.job.currentStepIndex).toBe(1);
    }
  });

  it("returns not-found with the reader's role when the jobId param is missing or empty", async () => {
    expect(await adminJobDetailLoader(loaderArgs())).toEqual({
      state: "failed",
      role: "owner",
      reason: "not-found",
    });
    expect(await adminJobDetailLoader(loaderArgs(""))).toEqual({
      state: "failed",
      role: "owner",
      reason: "not-found",
    });
    expect(sentRequests().some((r) => r.url.includes("/jobs/"))).toBe(false);
  });

  it("maps a 404 to not-found and a 500 to error, keeping the role", async () => {
    role = "member";
    detailStatus = 404;
    expect(await adminJobDetailLoader(loaderArgs("j-1"))).toEqual({
      state: "failed",
      role: "member",
      reason: "not-found",
    });
    detailStatus = 500;
    expect(await adminJobDetailLoader(loaderArgs("j-1"))).toEqual({
      state: "failed",
      role: "member",
      reason: "error",
    });
  });

  it("clears the session and redirects on 401", async () => {
    setRespond((url) => (url.endsWith("/users/me") ? jsonResponse({}, 401) : respondDefault(url)));
    const error = await thrown(adminJobDetailLoader(loaderArgs("j-1")));
    expect(error).toBeInstanceOf(Response);
    expect((error as Response).headers.get("Location")).toBe("/login");
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("refuses a staff account back to /admin", async () => {
    role = "staff";
    const error = await thrown(adminJobDetailLoader(loaderArgs("j-1")));
    expect((error as Response).headers.get("Location")).toBe(
      "/admin?denied=%2Fadmin%2Fcompany%2Fjobs%2Fj-1",
    );
  });

  it("rethrows an aborted request", async () => {
    const controller = new AbortController();
    controller.abort();
    const error = await thrown(
      adminJobDetailLoader({
        request: new Request("https://console.test/admin/company/jobs/j-1", {
          signal: controller.signal,
        }),
        params: { jobId: "j-1" },
      } as unknown as LoaderArgs),
    );
    expect(error).not.toBeInstanceOf(Response);
    expect(error).not.toBeNull();
  });
});
