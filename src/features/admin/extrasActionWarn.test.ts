import { describe, expect, it } from "bun:test";
import { jsonResponse } from "../../testing/fetchMock";
import {
  ADD,
  be,
  EDIT,
  err,
  LINE,
  MEMBERSHIP,
  other,
  reads,
  run,
  setupExtrasHarness,
  writes,
} from "../../testing/extrasActionKit";

// The advisory over-salary warning (FR10), 28-13. Salary in the fake BE is
// exactly Rs 30,000.00 a month. Duplicates: extrasActionDup.test.ts.

setupExtrasHarness();

describe("over-salary warning", () => {
  it("does not warn when extras equal the monthly salary exactly", async () => {
    be.lines = () => jsonResponse([other({ amount: 20000 })]);
    const result = await run("extra-add", { ...ADD, amount: "10000.00" });
    expect(result.state).toBe("done");
    expect(writes()).toHaveLength(1);
  });

  it("warns at one paisa over the salary, and writes nothing", async () => {
    be.lines = () => jsonResponse([other({ amount: 20000 })]);
    const result = await run("extra-add", { ...ADD, amount: "10000.01" });
    expect(result.state).toBe("confirm");
    expect(result.message).toContain("more than");
    expect(result.message).toContain("Asha");
    expect(writes()).toHaveLength(0);
  });

  it("sums to the paisa (no float drift) across several lines", async () => {
    be.lines = () =>
      jsonResponse([
        other({ amount: 0.1 }),
        other({ id: "x", amount: 0.2 }),
        other({ id: "y", amount: 29999.7 }),
      ]);
    expect((await run("extra-add", { ...ADD, amount: "0.00" + "1" })).state).toBe("error"); // 3 decimals refused
    expect((await run("extra-add", { ...ADD, amount: "0.01" })).state).toBe("confirm");
    be.lines = () =>
      jsonResponse([
        other({ amount: 0.1 }),
        other({ id: "x", amount: 0.2 }),
        other({ id: "y", amount: 29999.69 }),
      ]);
    expect((await run("extra-add", { ...ADD, amount: "0.01" })).state).toBe("done");
  });

  it("saves after the owner confirms (confirmOver) without re-reading", async () => {
    be.lines = () => jsonResponse([other({ amount: 25000 })]);
    const result = await run("extra-add", {
      ...ADD,
      amount: "10000",
      confirmOver: "true",
    });
    expect(result.state).toBe("done");
    expect(reads("/salary-structures")).toHaveLength(0);
  });

  it("ignores recoveries (negative lines) in the extras total", async () => {
    be.lines = () => jsonResponse([other({ amount: -50000 })]);
    expect((await run("extra-add", { ...ADD, amount: "30000" })).state).toBe("done");
  });

  it("never warns for a recovery and does not even read", async () => {
    const result = await run("extra-add", {
      ...ADD,
      amount: "-999999",
      acknowledged: "true",
    });
    expect(result.state).toBe("done");
    expect(reads("/salary-structures")).toHaveLength(0);
  });

  it("an edit does not count the line being edited against itself", async () => {
    be.lines = () => jsonResponse([other({ id: LINE, amount: 30000 })]);
    expect((await run("extra-edit", { ...EDIT, amount: "30000" })).state).toBe("done");
    expect((await run("extra-edit", { ...EDIT, amount: "30000.01" })).state).toBe("confirm");
  });

  it("uses the salary in effect for the month, not a later revision", async () => {
    be.structures = () =>
      jsonResponse([
        {
          effectiveFrom: "2026-01-01",
          lines: [{ componentId: "c", componentName: "B", amount: "30000.00" }],
        },
        {
          effectiveFrom: "2026-12-01",
          lines: [{ componentId: "c", componentName: "B", amount: "1000.00" }],
        },
      ]);
    expect((await run("extra-add", { ...ADD, amount: "30000" })).state).toBe("done");
  });

  it.each([
    ["structure read fails", () => (be.structures = () => err(500, "INTERNAL_ERROR"))],
    ["lines read fails", () => (be.lines = () => err(500, "INTERNAL_ERROR"))],
    ["no structure exists", () => (be.structures = () => jsonResponse([]))],
    [
      "salary is zero",
      () => (be.structures = () => jsonResponse([{ effectiveFrom: "2026-01-01", lines: [] }])),
    ],
    [
      "a structure line has no amount",
      () =>
        (be.structures = () =>
          jsonResponse([
            {
              effectiveFrom: "2026-01-01",
              lines: [{ componentId: "c", componentName: "B", amount: null }],
            },
          ])),
    ],
  ])("skips the warning and saves when the %s", async (_name, arrange) => {
    arrange();
    const result = await run("extra-add", { ...ADD, amount: "9999999" });
    expect(result.state).toBe("done");
    expect(writes()).toHaveLength(1);
  });

  it("skips the warning when the form has no usable employee user id", async () => {
    const result = await run("extra-add", {
      ...ADD,
      employeeUserId: "",
      amount: "9999999",
    });
    expect(result.state).toBe("done");
    expect(reads("/salary-structures")).toHaveLength(0);
  });

  it("a repeat is judged on its first month and reads that month's lines for the employee", async () => {
    be.lines = () => jsonResponse([other({ amount: 20000 })]);
    const result = await run("extra-add", {
      ...ADD,
      amount: "10000.01",
      repeatMonths: "3",
    });
    expect(result.state).toBe("confirm");
    const lineRead = reads("/off-cycle-lines")[0];
    expect(new URL(lineRead.url).searchParams.get("month")).toBe("2026-11");
    expect(new URL(lineRead.url).searchParams.get("membershipId")).toBe(MEMBERSHIP);
  });
});
