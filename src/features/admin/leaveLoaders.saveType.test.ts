import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { ActionFunctionArgs } from "react-router";
import { adminLeaveAction } from "./leaveLoaders";
import { writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The Leave action's type-save validation: accrual shape, non-monthly rules,
// changed-fields-only PATCH and the refusal copy when the type cannot change.

const OWNER = {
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

const SAVE_ERROR = "That save could not be sent. Try again.";

function args(fields: Record<string, string>): ActionFunctionArgs {
  return {
    request: new Request("https://api.test.example/admin/company/leave", {
      method: "POST",
      body: new URLSearchParams(fields),
    }),
    params: {},
    context: {},
  } as unknown as ActionFunctionArgs;
}

const run = (fields: Record<string, string>) => adminLeaveAction(args(fields));

function okResponder(me: () => Response = () => jsonResponse(OWNER)) {
  return (url: string): Response => {
    if (new URL(url).pathname.endsWith("/users/me")) return me();
    return jsonResponse({});
  };
}

function writes(): ReturnType<typeof sentRequests> {
  return sentRequests().filter((r) => !r.url.endsWith("/users/me"));
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  writeSession({ token: "tok-1", name: "Ravi" });
  setRespond(okResponder());
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
});

describe("adminLeaveAction: save-type validation", () => {
  it.each(["abc", "367", "1.234", "-1", ""])(
    "refuses an invalid accrualDays value (%s) before any request",
    async (accrualDays) => {
      const result = await run({
        intent: "save-type",
        typeId: "t-earned",
        mode: "monthly",
        accrualDays,
      });

      expect(result).toEqual({
        kind: "save-type",
        state: "error",
        message: "Enter days as a number up to 366, with at most 2 decimals.",
      });
      expect(writes()).toHaveLength(0);
    },
  );

  it("refuses a positive accrual on a type whose mode has no accrual", async () => {
    const result = await run({
      intent: "save-type",
      typeId: "t-comp",
      mode: "none",
      accrualDays: "1",
    });

    expect(result).toEqual({
      kind: "save-type",
      state: "error",
      message: "This leave type has no accrual to configure.",
    });
    expect(writes()).toHaveLength(0);
  });

  it("refuses carry-forward or over-balance flags on a non-monthly type", async () => {
    const carry = await run({
      intent: "save-type",
      typeId: "t-bereave",
      mode: "annual",
      carryForward: "true",
    });
    const over = await run({
      intent: "save-type",
      typeId: "t-bereave",
      mode: "none",
      allowOverBalance: "true",
    });

    for (const result of [carry, over]) {
      expect(result).toEqual({
        kind: "save-type",
        state: "error",
        message: "Only monthly-accruing leave can carry forward or go over balance.",
      });
    }
    expect(writes()).toHaveLength(0);
  });

  it("refuses a save with no changed field at all", async () => {
    expect(await run({ intent: "save-type", typeId: "t-earned", mode: "monthly" })).toEqual({
      kind: "save-type",
      state: "error",
      message: "Nothing changed to save.",
    });
    expect(writes()).toHaveLength(0);
  });

  it("patches only the changed fields and reports done", async () => {
    const result = await run({
      intent: "save-type",
      typeId: "t-earned",
      mode: "monthly",
      accrualDays: "1.50",
      paid: "false",
      enabled: "true",
      carryForward: "true",
    });

    expect(result).toEqual({ kind: "save-type", state: "done" });
    const patch = writes()[0];
    expect(patch?.method).toBe("PATCH");
    expect(patch?.url?.endsWith("/api/v1/attendance/leave/types/t-earned")).toBe(true);
    expect(patch?.headers.get("Authorization")).toBe("Bearer tok-1");
    expect(patch?.body).toEqual({
      accrualDays: 1.5,
      carryForward: true,
      paid: false,
      enabled: true,
    });
  });

  it("refuses a save with no type id and an unknown intent", async () => {
    expect(await run({ intent: "save-type", mode: "monthly" })).toEqual({
      kind: "save-type",
      state: "error",
      message: SAVE_ERROR,
    });
    expect(await run({ intent: "mystery", id: "r-1" })).toEqual({
      kind: "save-type",
      state: "error",
      message: SAVE_ERROR,
    });
    expect(writes()).toHaveLength(0);
  });
});
