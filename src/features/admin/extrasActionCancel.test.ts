import { describe, expect, it } from "bun:test";
import { NETWORK_SAVE_MESSAGE } from "./extrasErrors";
import { setRespond } from "../../testing/fetchMock";
import {
  ADD,
  be,
  EDIT,
  err,
  GROUP,
  LINE,
  respond,
  run,
  setupExtrasHarness,
  writes,
} from "../../testing/extrasActionKit";
import type { ExtrasIntent } from "./extrasAction";

// Cancel (single and repeat group) and the refusal/failure paths of the
// extra-payment action.

setupExtrasHarness();

describe("cancel", () => {
  it("cancels one line and says so", async () => {
    const result = await run("extra-cancel", {
      lineId: LINE,
      label: "Bonus",
      employeeName: "Asha",
    });
    expect(result).toEqual({
      kind: "extra-cancel",
      state: "done",
      message: "Cancelled Bonus for Asha.",
    });
    expect(writes()[0].method).toBe("DELETE");
    expect(writes()[0].url).toContain(`/off-cycle-lines/${LINE}`);
  });

  it("cancels the remaining months of a repeat group", async () => {
    const result = await run("extra-cancel-group", {
      groupId: GROUP,
      label: "Bonus",
    });
    expect(result.state).toBe("done");
    expect(result.message).toBe("Cancelled the remaining months of Bonus for This employee.");
    expect(writes()[0].url).toContain(`/off-cycle-lines/repeat-groups/${GROUP}`);
  });

  it.each<[ExtrasIntent, Record<string, string>]>([
    ["extra-cancel", { lineId: LINE, label: "Bonus" }],
    ["extra-cancel-group", { groupId: GROUP, label: "Bonus" }],
  ])("%s: a 404 (already gone, a retried cancel) is done, not an error", async (intent, fields) => {
    be.del = () => err(404, "RESOURCE_NOT_FOUND", "This extra payment no longer exists");
    const result = await run(intent, fields);
    expect(result.state).toBe("done");
  });

  it.each<[ExtrasIntent, Record<string, string>]>([
    ["extra-cancel", { lineId: LINE, label: "Bonus" }],
    ["extra-cancel-group", { groupId: GROUP, label: "Bonus" }],
  ])("%s: a locked month is an error with its code", async (intent, fields) => {
    be.del = () => err(409, "PAYROLL_MONTH_LOCKED");
    expect(await run(intent, fields)).toMatchObject({
      state: "error",
      code: "PAYROLL_MONTH_LOCKED",
      message: "This month is locked. Extra payments cannot change.",
    });
  });

  it("a 500 or an unreachable network is an error, not done", async () => {
    be.del = () => err(500, "INTERNAL_ERROR");
    expect((await run("extra-cancel", { lineId: LINE, label: "B" })).state).toBe("error");
    setRespond((url) =>
      url.endsWith("/users/me") ? respond(url) : Promise.reject(new TypeError("offline")),
    );
    expect(await run("extra-cancel", { lineId: LINE, label: "B" })).toMatchObject({
      state: "error",
      message: NETWORK_SAVE_MESSAGE,
    });
  });
});

describe("refusals and failures", () => {
  it("edit of a line that no longer exists (404) is an error, never done", async () => {
    be.patch = () => err(404, "RESOURCE_NOT_FOUND");
    const result = await run("extra-edit", EDIT);
    expect(result.state).toBe("error");
    expect(result.code).toBe("RESOURCE_NOT_FOUND");
    expect(result.message).toContain("no longer exists");
  });

  it("a 4xx body's own sentence is shown verbatim", async () => {
    be.post = () => err(400, "VALIDATION_ERROR", "Reason is too long.");
    expect((await run("extra-add", ADD)).message).toBe("Reason is too long.");
  });

  it("no response (ApiError status 0) reads as a connection problem on add and edit", async () => {
    setRespond((url) =>
      url.endsWith("/users/me") ? respond(url) : Promise.reject(new TypeError("offline")),
    );
    for (const [intent, fields] of [
      ["extra-add", ADD],
      ["extra-edit", EDIT],
    ] as const) {
      expect(await run(intent, fields)).toMatchObject({
        state: "error",
        message: NETWORK_SAVE_MESSAGE,
      });
    }
  });

  it("a dead session on save redirects to login instead of returning a result", async () => {
    be.post = () => err(401, "UNAUTHORIZED", "expired");
    await expect(run("extra-add", ADD)).rejects.toBeInstanceOf(Response);
  });

  it("a signed-in non-owner is redirected and nothing is written", async () => {
    be.me = { ...(be.me as object), role: "employee", isOwner: false };
    await expect(run("extra-add", ADD)).rejects.toBeInstanceOf(Response);
    expect(writes()).toHaveLength(0);
  });
});
