import { describe, expect, it } from "bun:test";
import { KEY_REUSED_MESSAGE } from "./extrasErrors";
import { sentRequests } from "../../testing/fetchMock";
import {
  ADD,
  be,
  EDIT,
  err,
  KEY,
  KEY_2,
  LINE,
  MEMBERSHIP,
  OTHER_MEMBERSHIP,
  run,
  setupExtrasHarness,
  writes,
} from "../../testing/extrasActionKit";
import type { ExtrasIntent } from "./extrasAction";

// Extra-payment action (28-13/28-14): malformed input never reaches the BE,
// the idempotency key rides only the create, and every refusal reaches the
// dialog as a sentence. Cancel and failures: extrasActionCancel.test.ts.

setupExtrasHarness();

describe("malformed input is refused before any write", () => {
  const bad: Array<[string, ExtrasIntent, Record<string, string>]> = [
    ["add: no employee", "extra-add", { ...ADD, membershipId: "" }],
    ["add: employee id not a uuid", "extra-add", { ...ADD, membershipId: "abc" }],
    ["add: month 2026-13", "extra-add", { ...ADD, month: "2026-13" }],
    ["add: month 2026-00", "extra-add", { ...ADD, month: "2026-00" }],
    ["add: month empty", "extra-add", { ...ADD, month: "" }],
    ["add: blank reason", "extra-add", { ...ADD, label: "   " }],
    ["add: reason of 81 chars", "extra-add", { ...ADD, label: "x".repeat(81) }],
    ["add: amount empty", "extra-add", { ...ADD, amount: "" }],
    ["add: amount zero", "extra-add", { ...ADD, amount: "0" }],
    ["add: amount -0.00", "extra-add", { ...ADD, amount: "-0.00" }],
    ["add: amount 3 decimals", "extra-add", { ...ADD, amount: "1.234" }],
    ["add: amount text", "extra-add", { ...ADD, amount: "five" }],
    ["add: amount double minus", "extra-add", { ...ADD, amount: "--5" }],
    ["add: repeat of 1", "extra-add", { ...ADD, repeatMonths: "1" }],
    ["add: repeat of 13", "extra-add", { ...ADD, repeatMonths: "13" }],
    ["add: repeat of 2.5", "extra-add", { ...ADD, repeatMonths: "2.5" }],
    ["add: repeat of text", "extra-add", { ...ADD, repeatMonths: "many" }],
    ["add: repeat of -3", "extra-add", { ...ADD, repeatMonths: "-3" }],
    ["add: repeat of 0", "extra-add", { ...ADD, repeatMonths: "0" }],
    ["add: no idempotency key", "extra-add", { ...ADD, idempotencyKey: "" }],
    ["add: key not a uuid", "extra-add", { ...ADD, idempotencyKey: "k1" }],
    ["edit: no line id", "extra-edit", { ...EDIT, lineId: "" }],
    ["edit: line id not a uuid", "extra-edit", { ...EDIT, lineId: "42" }],
    ["edit: blank reason", "extra-edit", { ...EDIT, label: "" }],
    ["edit: amount zero", "extra-edit", { ...EDIT, amount: "0" }],
    ["edit: bad month", "extra-edit", { ...EDIT, month: "nov" }],
    ["cancel: no line id", "extra-cancel", { label: "Bonus" }],
    ["cancel: line id not a uuid", "extra-cancel", { lineId: "1 OR 1=1", label: "Bonus" }],
    ["cancel group: no group id", "extra-cancel-group", { label: "Bonus" }],
    ["cancel group: group id not a uuid", "extra-cancel-group", { groupId: "../x" }],
  ];

  it.each(bad)("%s", async (_name, intent, fields) => {
    const result = await run(intent, fields);
    expect(result.state).toBe("error");
    expect(result.kind).toBe(intent);
    expect(result.message).not.toBe("");
    expect(writes()).toHaveLength(0);
  });

  it("accepts the boundaries: an 80-char reason, 2 and 12 repeats, -0.01", async () => {
    for (const fields of [
      { ...ADD, label: "x".repeat(80) },
      { ...ADD, repeatMonths: "2" },
      { ...ADD, repeatMonths: "12", idempotencyKey: KEY_2 },
      { ...ADD, amount: "-0.01", acknowledged: "true" },
    ]) {
      expect((await run("extra-add", fields)).state).toBe("done");
    }
    expect(writes()).toHaveLength(4);
  });

  it("accepts a typed signed amount in the formats the field allows", async () => {
    await run("extra-add", { ...ADD, amount: "−500", acknowledged: "true" });
    await run("extra-add", { ...ADD, amount: "1,000.50" });
    expect(writes().map((w) => (w.body as { amount: number }).amount)).toEqual([-500, 1000.5]);
  });

  it("an edit ignores a repeat field (it is add-only)", async () => {
    await run("extra-edit", { ...EDIT, repeatMonths: "99" });
    expect(writes()).toHaveLength(1);
    expect(writes()[0].body).not.toHaveProperty("repeatMonths");
  });
});

describe("what a save sends", () => {
  it("add sends the trimmed body and the idempotency key on the POST only", async () => {
    const result = await run("extra-add", {
      ...ADD,
      label: "  Diwali bonus  ",
    });
    expect(result.state).toBe("done");
    const [post] = writes();
    expect(post.method).toBe("POST");
    expect(post.headers.get("x-idempotency-key")).toBe(KEY);
    expect(post.body).toEqual({
      membershipId: MEMBERSHIP,
      month: "2026-11",
      label: "Diwali bonus",
      amount: 5000,
      tag: "bonus",
      acknowledged: false,
    });
    const others = sentRequests().filter((r) => r !== post);
    expect(others.every((r) => r.headers.get("x-idempotency-key") === null)).toBe(true);
  });

  it("tags wage only for a positive amount", async () => {
    await run("extra-add", { ...ADD, wage: "true" });
    await run("extra-add", {
      ...ADD,
      wage: "true",
      amount: "-5",
      acknowledged: "true",
    });
    expect(writes().map((w) => (w.body as { tag: string }).tag)).toEqual(["wage", "bonus"]);
  });

  it("a repeat sends repeatMonths and reports the span", async () => {
    const result = await run("extra-add", {
      ...ADD,
      month: "2026-11",
      repeatMonths: "3",
    });
    expect(writes()[0].body).toMatchObject({ repeatMonths: 3 });
    expect(result.message).toContain("Saved 3 months");
    expect(result.message).toContain("November 2026");
    expect(result.message).toContain("January 2027");
  });

  it("edit PATCHes with no idempotency key and no membership move when unchanged", async () => {
    await run("extra-edit", EDIT);
    const [patch] = writes();
    expect(patch.method).toBe("PATCH");
    expect(patch.url).toContain(LINE);
    expect(patch.headers.get("x-idempotency-key")).toBeNull();
    expect(patch.body).toEqual({
      label: "Diwali bonus",
      amount: 5000,
      tag: "bonus",
    });
  });

  it("edit moves the line only when the employee changed, and sends acknowledgment for a negative", async () => {
    await run("extra-edit", {
      ...EDIT,
      originalMembershipId: OTHER_MEMBERSHIP,
      amount: "-200",
      acknowledged: "true",
    });
    expect(writes()[0].body).toMatchObject({
      membershipId: MEMBERSHIP,
      amount: -200,
      acknowledged: true,
    });
  });

  it("an unknown or tampered intent field never adds a body key", async () => {
    await run("extra-add", { ...ADD, role: "admin", tenantId: "t-2" } as Record<string, string>);
    expect(Object.keys(writes()[0].body as object).sort()).toEqual(
      ["acknowledged", "amount", "label", "membershipId", "month", "tag"].sort(),
    );
  });
});

describe("idempotency key on retry", () => {
  it("the same key is sent again when the same form is retried", async () => {
    await run("extra-add", ADD);
    await run("extra-add", ADD);
    expect(writes().map((w) => w.headers.get("x-idempotency-key"))).toEqual([KEY, KEY]);
  });

  it("a reused-key refusal is shown as our own sentence with its code, never the BE's developer copy", async () => {
    be.post = () =>
      err(409, "IDEMPOTENCY_KEY_REUSED", "This request ID was used with a different body");
    const result = await run("extra-add", ADD);
    expect(result).toMatchObject({
      state: "error",
      code: "IDEMPOTENCY_KEY_REUSED",
      message: KEY_REUSED_MESSAGE,
    });
  });

  it("after a reused-key refusal, a form carrying a new key sends that new key", async () => {
    be.post = () => err(409, "IDEMPOTENCY_KEY_REUSED");
    await run("extra-add", ADD);
    be.post = () => new Response(JSON.stringify({ id: LINE }), { status: 201 });
    const result = await run("extra-add", { ...ADD, idempotencyKey: KEY_2 });
    expect(result.state).toBe("done");
    expect(writes().map((w) => w.headers.get("x-idempotency-key"))).toEqual([KEY, KEY_2]);
  });
});
