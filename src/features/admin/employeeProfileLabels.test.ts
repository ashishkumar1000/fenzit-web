import { describe, expect, it } from "bun:test";
import { accrualCaption } from "./employeeProfileLabels";

// The leave balance card's caption comes from the balance row itself: monthly
// and annual accrual both use the singular for one day and the plural above
// it, and any other mode says the owner adds leave by hand.

describe("accrualCaption", () => {
  it("uses the singular for one day a month and the plural above it", () => {
    expect(accrualCaption("monthly", 1)).toBe("1 day added every month.");
    expect(accrualCaption("monthly", 2)).toBe("2 days added every month.");
  });

  it("uses the singular for one day a year and the plural above it", () => {
    expect(accrualCaption("annual", 1)).toBe("1 day added every year.");
    expect(accrualCaption("annual", 12)).toBe("12 days added every year.");
  });

  it("falls back to the manual caption for any other mode", () => {
    expect(accrualCaption("manual", 0)).toBe("Leave added by the owner.");
    expect(accrualCaption("", 5)).toBe("Leave added by the owner.");
  });
});
