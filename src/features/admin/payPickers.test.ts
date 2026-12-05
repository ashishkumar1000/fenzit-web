import { describe, expect, it } from "bun:test";
import type { MemberRow } from "./companyApi";
import { isPayTracked, PAY_BLOCKED_REASON, payOption, payRoster } from "./payPickers";

// Who payroll tracks (28-20): everyone but the owner. Pickers also drop the
// caller and apply their own status rule; a person the caller may not pay-edit
// is shown disabled with the reason, never hidden and never silently pickable.

const m = (userId: string, over: Partial<MemberRow> = {}): MemberRow =>
  ({
    userId,
    membershipId: `m-${userId}`,
    name: userId,
    role: "employee",
    status: "active",
    employeeCode: `E-${userId}`,
    ...over,
  }) as MemberRow;

const OWNER = m("owner", { role: "company_admin", isOwner: true });
const ADMIN = m("admin", { role: "company_admin", isOwner: false });
const VIEWER = m("viewer", { role: "viewer" });
const ASHA = m("asha");
const active = (s: MemberRow["status"]) => s === "active";
const ids = (rows: MemberRow[]) => rows.map((r) => r.userId);

describe("isPayTracked", () => {
  it("is false only for the owner; a missing flag (older BE) is tracked", () => {
    expect(isPayTracked(OWNER)).toBe(false);
    expect(isPayTracked(ADMIN)).toBe(true);
    expect(isPayTracked(VIEWER)).toBe(true);
    expect(isPayTracked(m("x"))).toBe(true);
  });
});

describe("payRoster", () => {
  const all = [OWNER, ADMIN, VIEWER, ASHA];

  it("lists non-owners including the admin and the viewer, never the owner", () => {
    expect(ids(payRoster(all, "nobody", active))).toEqual(["admin", "viewer", "asha"]);
  });

  it("excludes the caller, whatever their role", () => {
    expect(ids(payRoster(all, "admin", active))).toEqual(["viewer", "asha"]);
    expect(ids(payRoster(all, "asha", active))).toEqual(["admin", "viewer"]);
  });

  it("an unknown caller id ('') excludes nobody", () => {
    expect(payRoster(all, "", active)).toHaveLength(3);
  });

  it("applies the picker's status rule (active only for structures/statutory)", () => {
    const mixed = [
      ASHA,
      m("parked", { status: "deactivated" }),
      m("invitee", { status: "invited" }),
      m("gone", { status: "removed" }),
      m("parked-admin", { role: "company_admin", status: "deactivated" }),
    ];
    expect(ids(payRoster(mixed, "", active))).toEqual(["asha"]);
    expect(ids(payRoster(mixed, "", (s) => s === "active" || s === "deactivated"))).toEqual([
      "asha",
      "parked",
      "parked-admin",
    ]);
  });

  it("an empty team or only the owner gives an empty list", () => {
    expect(payRoster([], "x", active)).toEqual([]);
    expect(payRoster([OWNER], "x", active)).toEqual([]);
  });
});

describe("payOption", () => {
  it("is selectable when canEditPay is true", () => {
    const o = payOption(m("a", { canEditPay: true }), "val");
    expect(o).toEqual({ value: "val", label: "a", meta: "E-a" });
  });

  it("a missing canEditPay (older BE) stays selectable", () => {
    const o = payOption(ASHA, "val");
    expect(o.disabled).toBeUndefined();
    expect(o.disabledReason).toBeUndefined();
  });

  it("canEditPay === false is disabled with the stated reason", () => {
    const o = payOption(m("a", { canEditPay: false }), "val");
    expect(o.disabled).toBe(true);
    expect(o.disabledReason).toBe("Only the first admin above them or the owner can change this");
    expect(PAY_BLOCKED_REASON).toBe(o.disabledReason!);
  });

  it("uses the caller's value (user id or membership id) and a fallback name", () => {
    expect(payOption(m("a", { name: null }), "m-a")).toMatchObject({
      value: "m-a",
      label: "No Name",
    });
  });
});
