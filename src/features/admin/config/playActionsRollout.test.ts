import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { playActions } from "./playActions";

const BASE = "https://api.test.example/api/v1/admin/play";

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const refusal = (status: number, errorCode?: string) =>
  jsonResponse(errorCode === undefined ? {} : { error_code: errorCode }, status);

describe("playActions — rollout", () => {
  it("sends the action, version code and share, and returns the result", async () => {
    const result = { changed: true, status: "inProgress", userFraction: 0.5 };
    setRespond(() => jsonResponse(result));

    const answer = await playActions(
      "t-staff",
      "rollout",
      form({ action: "set_fraction", expectedVersionCode: "150", userFraction: "0.5" }),
    );

    expect(answer).toEqual({ kind: "rollout", state: "done", result });
    const [request] = sentRequests();
    expect(request.url).toBe(`${BASE}/releases/production/rollout`);
    expect(request.method).toBe("POST");
    expect(request.headers.get("Authorization")).toBe("Bearer t-staff");
    expect(request.body).toEqual({
      action: "set_fraction",
      expectedVersionCode: 150,
      userFraction: 0.5,
    });
  });

  it("omits the share for halt, complete and an empty share field", async () => {
    setRespond(() => jsonResponse({ changed: false, status: "halted", userFraction: null }));
    await playActions(
      "t-staff",
      "rollout",
      form({ action: "halt", expectedVersionCode: "1", userFraction: "" }),
    );
    expect(sentRequests()[0].body).toEqual({ action: "halt", expectedVersionCode: 1 });

    setRespond(() => jsonResponse({ changed: true, status: "completed", userFraction: null }));
    await playActions(
      "t-staff",
      "rollout",
      form({ action: "complete", expectedVersionCode: "150" }),
    );
    expect(sentRequests()[1].body).toEqual({ action: "complete", expectedVersionCode: 150 });
  });

  it("accepts the 1% and 99% share boundaries", async () => {
    setRespond(() => jsonResponse({ changed: true, status: "inProgress", userFraction: 0.01 }));
    await playActions(
      "t-staff",
      "rollout",
      form({ action: "resume", expectedVersionCode: "150", userFraction: "0.01" }),
    );
    expect(sentRequests()[0].body).toEqual({
      action: "resume",
      expectedVersionCode: 150,
      userFraction: 0.01,
    });

    setRespond(() => jsonResponse({ changed: true, status: "inProgress", userFraction: 0.99 }));
    await playActions(
      "t-staff",
      "rollout",
      form({ action: "set_fraction", expectedVersionCode: "150", userFraction: "0.99" }),
    );
    expect(sentRequests()[1].body).toEqual({
      action: "set_fraction",
      expectedVersionCode: 150,
      userFraction: 0.99,
    });
  });

  it("refuses an unknown action, invalid build number or out-of-range share", async () => {
    const invalid: Array<Record<string, string>> = [
      { action: "explode", expectedVersionCode: "150" },
      { action: "halt", expectedVersionCode: "0" },
      { action: "halt", expectedVersionCode: "1.5" },
      { action: "halt", expectedVersionCode: "abc" },
      { action: "complete" },
    ];
    for (const fields of invalid) {
      expect(await playActions("t-staff", "rollout", form(fields))).toEqual({
        kind: "rollout",
        state: "error",
        message: "This change is not valid.",
        stale: false,
      });
    }

    for (const share of ["0", "0.009", "1", "abc", "0.5%"]) {
      expect(
        await playActions(
          "t-staff",
          "rollout",
          form({ action: "complete", expectedVersionCode: "150", userFraction: share }),
        ),
      ).toEqual({
        kind: "rollout",
        state: "error",
        message: "Pick a share from 1% to 99%.",
        stale: false,
      });
    }
    expect(sentRequests()).toHaveLength(0);
  });

  it("flags a stale rollout and explains Play upstream failures by status", async () => {
    setRespond(() => refusal(409, "ROLLOUT_STALE"));
    expect(
      await playActions("t-staff", "rollout", form({ action: "halt", expectedVersionCode: "150" })),
    ).toEqual({
      kind: "rollout",
      state: "error",
      stale: true,
      message:
        "The rollout changed since this page loaded. The releases are refreshing — check them and try again.",
    });

    setRespond(() => refusal(422, "PLAY_UPSTREAM_ERROR"));
    expect(
      await playActions("t-staff", "rollout", form({ action: "halt", expectedVersionCode: "150" })),
    ).toEqual({
      kind: "rollout",
      state: "error",
      stale: false,
      message: "Google Play refused this change. Check the release in Play Console.",
    });

    setRespond(() => refusal(422, "VALIDATION_ERROR"));
    expect(
      await playActions("t-staff", "rollout", form({ action: "halt", expectedVersionCode: "150" })),
    ).toEqual({
      kind: "rollout",
      state: "error",
      stale: false,
      message:
        "Play no longer allows this change for the release. Refresh the releases and try again.",
    });

    setRespond(() => {
      throw new TypeError("offline");
    });
    expect(
      await playActions("t-staff", "rollout", form({ action: "halt", expectedVersionCode: "150" })),
    ).toEqual({
      kind: "rollout",
      state: "error",
      stale: false,
      message:
        "Google Play took too long to answer. Refresh the releases and check them before trying again.",
    });
  });

  it("rethrows 401 and 403 on a rollout change", async () => {
    for (const status of [401, 403]) {
      setRespond(() => refusal(status));
      await expect(
        playActions("t-staff", "rollout", form({ action: "halt", expectedVersionCode: "150" })),
      ).rejects.toMatchObject({ status });
    }
  });
});
