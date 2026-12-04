import { describe, expect, it } from "bun:test";
import { jsonResponse } from "../../testing/fetchMock";
import {
  ADD,
  be,
  EDIT,
  err,
  LINE,
  other,
  reads,
  run,
  setupExtrasHarness,
} from "../../testing/extrasActionKit";

// The duplicate refusal (28-13): the clashing Staged line is offered, an
// Applied one or a repeat is not.

setupExtrasHarness();

describe("duplicate extra payment", () => {
  const DUP = () => err(409, "DUPLICATE_RESOURCE");
  // A recovery, so the over-salary read does not muddy the lines read.
  const dupAdd = {
    ...ADD,
    label: "  diwali BONUS ",
    amount: "-100",
    acknowledged: "true",
  };

  it("offers the clashing Staged line, matched case-insensitively and trimmed", async () => {
    be.post = DUP;
    be.lines = () =>
      jsonResponse([
        other({
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          label: "Diwali Bonus",
        }),
      ]);
    const result = await run("extra-add", dupAdd);
    expect(result).toMatchObject({
      state: "error",
      code: "DUPLICATE_RESOURCE",
      existingLineId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    });
    expect(result.message).toContain("already has an extra payment");
  });

  it("does not offer to open an Applied (locked in) line", async () => {
    be.post = DUP;
    be.lines = () => jsonResponse([other({ label: "Diwali bonus", status: "applied" })]);
    const result = await run("extra-add", dupAdd);
    expect(result.state).toBe("error");
    expect(result.code).toBe("DUPLICATE_RESOURCE");
    expect(result).not.toHaveProperty("existingLineId");
  });

  it("still refuses plainly when the lookup of the clashing line fails", async () => {
    be.post = DUP;
    be.lines = () => err(500, "INTERNAL_ERROR");
    const result = await run("extra-add", dupAdd);
    expect(result).toMatchObject({
      state: "error",
      code: "DUPLICATE_RESOURCE",
    });
    expect(result).not.toHaveProperty("existingLineId");
  });

  it("does not match a different reason", async () => {
    be.post = DUP;
    be.lines = () => jsonResponse([other({ label: "Diwali bonus 2" })]);
    expect(await run("extra-add", dupAdd)).not.toHaveProperty("existingLineId");
  });

  it("a repeat that clashes is refused without a single-line lookup", async () => {
    be.post = DUP;
    be.lines = () => jsonResponse([other({ label: "Diwali bonus" })]);
    const result = await run("extra-add", { ...dupAdd, repeatMonths: "3" });
    expect(result).toMatchObject({
      state: "error",
      code: "DUPLICATE_RESOURCE",
    });
    expect(result).not.toHaveProperty("existingLineId");
    expect(reads("/off-cycle-lines")).toHaveLength(0);
  });

  it("an edit that clashes never offers the line being edited", async () => {
    be.patch = DUP;
    be.lines = () => jsonResponse([other({ id: LINE, label: "Diwali bonus" })]);
    const result = await run("extra-edit", {
      ...EDIT,
      amount: "-100",
      acknowledged: "true",
    });
    expect(result).toMatchObject({
      state: "error",
      code: "DUPLICATE_RESOURCE",
    });
    expect(result).not.toHaveProperty("existingLineId");
  });

  it("an edit that clashes with another staged line offers that line", async () => {
    be.patch = DUP;
    be.lines = () =>
      jsonResponse([
        other({
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          label: "diwali bonus",
        }),
      ]);
    const result = await run("extra-edit", {
      ...EDIT,
      amount: "-100",
      acknowledged: "true",
    });
    expect(result.existingLineId).toBe("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  });
});
