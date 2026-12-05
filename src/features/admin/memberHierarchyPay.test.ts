import { describe, expect, it } from "bun:test";
import { ADMIN_TOP_LINE, reportsToLine, roleMap } from "./memberHierarchy";

// 28-20: only the owner sits at the top. A non-owner admin and a viewer have a
// real reporting line like everyone else.

const OWNER = { userId: "u-o", name: "Arjun", role: "company_admin", isOwner: true };
const chainToOwner = [{ userId: "u-o", name: "Arjun" }];
const roles = roleMap([{ ...OWNER } as never]);

describe("reportsToLine: the top-of-team line is the owner's alone", () => {
  it("owner: top line, whatever the chain says", () => {
    expect(reportsToLine({ isOwner: true, chain: chainToOwner }, roles)).toBe(ADMIN_TOP_LINE);
  });

  it("non-owner admin: shows the chain, or Not set", () => {
    expect(reportsToLine({ isOwner: false, chain: chainToOwner }, roles)).toBe("Arjun (Owner)");
    expect(reportsToLine({ isOwner: false, chain: [] }, roles)).toBe("Not set");
  });

  it("viewer: shows the chain, or Not set", () => {
    expect(reportsToLine({ chain: chainToOwner }, roles)).toBe("Arjun (Owner)");
    expect(reportsToLine({ chain: [] }, roles)).toBe("Not set");
  });
});
