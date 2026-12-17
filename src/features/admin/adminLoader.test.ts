import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { adminLoader, legacyExpired, toConsoleSubscription } from "./adminLoader";
import type { CurrentUser } from "./adminApi";
import { resetLeaveSummaryCacheForTests } from "./leaveSummaryCache";
import { clearSession, writeSession } from "../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  setRespond,
  useApiBase,
} from "../../testing/fetchMock";

// The trial's server contract, as the console reads it. `/users/me` may omit
// the newer fields during a rollout, so the loader normalises them once here:
// an older backend degrades to "active, no trial" (never an expired state with
// no date), the server's `access` outranks any date comparison, and only an
// owner of an expired company is blocked.

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());

beforeEach(() => {
  installFetchMock();
  resetLeaveSummaryCacheForTests();
  writeSession({ token: "t-trial", name: "Ravi Kumar" });
});

afterEach(() => {
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

function user(overrides: Partial<CurrentUser> = {}): CurrentUser {
  return {
    id: "u-owner",
    name: "Ravi Kumar",
    role: "company_admin",
    platformAdmin: false,
    email: "ravi@example.com",
    countryCode: "+91",
    phoneNumber: "9876543210",
    employeeCode: null,
    status: "active",
    ...overrides,
  };
}

function respondWith(me: CurrentUser): void {
  setRespond((url) => {
    if (url.endsWith("/users/me")) return jsonResponse(me);
    if (url.endsWith("/attendance/leave/summary")) {
      return jsonResponse({
        activeEmployees: 4,
        counts: { pending: 2, approved: 1, revoked: 0, cancelled: 0, rejected: 0 },
      });
    }
    throw new TypeError(`offline in tests: ${url}`);
  });
}

type LoaderArgs = Parameters<typeof adminLoader>[0];

function loaderArgs(path = "/admin"): LoaderArgs {
  return {
    request: new Request(`https://console.test${path}`),
    params: {},
  } as unknown as LoaderArgs;
}

describe("toConsoleSubscription: the wire's optional fields become explicit", () => {
  it("defaults a backend that omits subscription facts to active, no trial", () => {
    const subscription = toConsoleSubscription(user({ subscription: null }));

    expect(subscription).toEqual({
      validUntil: null,
      planName: "Enterprise",
      billingCycle: "Annual",
      autoRenews: true,
      access: "active",
      daysLeft: null,
      renewalDue: false,
      trial: null,
    });
  });

  it("treats a missing subscription key exactly like a null one", () => {
    const subscription = toConsoleSubscription(user());

    expect(subscription.access).toBe("active");
    expect(subscription.trial).toBeNull();
    expect(subscription.validUntil).toBeNull();
  });

  it("derives expired from a past date when an older backend sends no access", () => {
    const subscription = toConsoleSubscription(
      user({ subscription: { validUntil: "2020-01-01T00:00:00.000Z" } }),
    );

    expect(subscription.access).toBe("expired");
    expect(subscription.validUntil).toBe("2020-01-01T00:00:00.000Z");
  });

  it("derives active from a future date when an older backend sends no access", () => {
    const subscription = toConsoleSubscription(
      user({ subscription: { validUntil: "2999-01-01T00:00:00.000Z" } }),
    );

    expect(subscription.access).toBe("active");
  });

  it("treats an unreadable date as active rather than inventing an expiry", () => {
    const subscription = toConsoleSubscription(
      user({ subscription: { validUntil: "not-a-date" } }),
    );

    expect(subscription.access).toBe("active");
  });

  it("lets the server's access win over the date in both directions", () => {
    const stillActive = toConsoleSubscription(
      user({
        subscription: { validUntil: "2020-01-01T00:00:00.000Z", access: "active" },
      }),
    );
    const alreadyEnded = toConsoleSubscription(
      user({
        subscription: { validUntil: "2999-01-01T00:00:00.000Z", access: "expired" },
      }),
    );

    expect(stillActive.access).toBe("active");
    expect(alreadyEnded.access).toBe("expired");
  });

  it("passes the trial block through untouched", () => {
    const trial = { endsAt: "2027-05-30T00:00:00.000Z", welcomeSeen: true };
    const subscription = toConsoleSubscription(
      user({ subscription: { validUntil: "2027-05-30T00:00:00.000Z", trial } }),
    );

    expect(subscription.trial).toEqual(trial);
    expect(subscription.trial?.welcomeSeen).toBe(true);
  });

  it("passes daysLeft and renewalDue through, keeping a zero-day count", () => {
    const subscription = toConsoleSubscription(
      user({
        subscription: {
          validUntil: "2026-12-02T00:00:00.000Z",
          daysLeft: 0,
          renewalDue: true,
        },
      }),
    );

    expect(subscription.daysLeft).toBe(0);
    expect(subscription.renewalDue).toBe(true);
  });
});

describe("adminLoader: only the owner of an expired company is blocked", () => {
  it("blocks an owner whose company access has ended, naming the end date", async () => {
    respondWith(
      user({
        subscription: { validUntil: "2026-11-01T00:00:00.000Z", access: "expired" },
      }),
    );

    const data = await adminLoader(loaderArgs());

    expect(data).toEqual({
      status: "blocked",
      name: "Ravi Kumar",
      endedOn: "2026-11-01T00:00:00.000Z",
    });
  });

  it("still blocks an owner on an older backend that sends only a past date", async () => {
    respondWith(user({ subscription: { validUntil: "2020-01-01T00:00:00.000Z" } }));

    const data = await adminLoader(loaderArgs());

    expect(data).toMatchObject({ status: "blocked", endedOn: "2020-01-01T00:00:00.000Z" });
  });

  it("keeps the console open for an owner whose access is active", async () => {
    respondWith(
      user({
        subscription: { validUntil: "2999-01-01T00:00:00.000Z", access: "active" },
      }),
    );

    const data = await adminLoader(loaderArgs());

    expect(data.status).toBe("ok");
    if (data.status !== "ok") return;
    expect(data.role).toBe("owner");
    expect(data.subscription.access).toBe("active");
    expect(data.pendingLeaves).toBe(2);
  });

  const neverBlocked: Array<[string, string, boolean]> = [
    ["an employee", "employee", false],
    ["a viewer", "viewer", false],
    ["Fenzit staff", "company_admin", true],
  ];

  it.each(neverBlocked)(
    "never blocks %s whose company access has ended",
    async (_who, role, platformAdmin) => {
      respondWith(
        user({
          role,
          platformAdmin,
          subscription: { validUntil: "2020-01-01T00:00:00.000Z", access: "expired" },
        }),
      );

      const data = await adminLoader(loaderArgs());

      expect(data.status).toBe("ok");
      if (data.status !== "ok") return;
      // The company fact is still reported; it just never gates this role.
      expect(data.subscription.access).toBe("expired");
      expect(data.pendingLeaves).toBeNull();
    },
  );
});

describe("adminLoader: an aborted navigation is not a failed check", () => {
  it("rethrows the abort instead of returning the failure state", async () => {
    const controller = new AbortController();
    controller.abort();
    let thrown: unknown = null;
    try {
      await adminLoader({
        request: new Request("https://console.test/admin", { signal: controller.signal }),
        params: {},
      } as unknown as LoaderArgs);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).not.toBeNull();
    expect(thrown).not.toEqual({ status: "failed" });
  });
});

describe("legacyExpired: the instant of expiry is already expired", () => {
  const AT = "2026-12-10T10:00:00.000Z";
  const at = Date.parse(AT);

  function withNow(now: number, run: () => void): void {
    const real = Date.now;
    Date.now = () => now;
    try {
      run();
    } finally {
      Date.now = real;
    }
  }

  it("is false with no date", () => {
    expect(legacyExpired(null)).toBe(false);
  });

  it("is false for an unreadable date", () => {
    expect(legacyExpired("not-a-date")).toBe(false);
  });

  it("is false one millisecond before the end", () => {
    withNow(at - 1, () => expect(legacyExpired(AT)).toBe(false));
  });

  it("is true exactly at the end, matching the server's now >= validUntil", () => {
    withNow(at, () => expect(legacyExpired(AT)).toBe(true));
  });

  it("is true after the end", () => {
    withNow(at + 1, () => expect(legacyExpired(AT)).toBe(true));
  });
});
