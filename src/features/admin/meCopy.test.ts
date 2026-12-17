import { describe, expect, it } from "bun:test";
import { failureMessage, weeklyOffLabel } from "./meCopy";

describe("weeklyOffLabel", () => {
  it("reads an absent or empty weekly-off list as none", () => {
    expect(weeklyOffLabel(undefined)).toBe("none");
    expect(weeklyOffLabel([])).toBe("none");
  });

  it("labels the days in order with short weekday names", () => {
    expect(weeklyOffLabel([7])).toBe("Sun");
    expect(weeklyOffLabel([1, 7])).toBe("Mon, Sun");
    expect(weeklyOffLabel([1, 2, 3, 4, 5, 6, 7])).toBe("Mon, Tue, Wed, Thu, Fri, Sat, Sun");
  });
});

describe("failureMessage", () => {
  it("names each 403 product gate in plain English", () => {
    expect(failureMessage("Attendance", { kind: "not_tracked" })).toBe(
      "Attendance is not active for you yet.",
    );
    expect(failureMessage("Attendance", { kind: "disabled" })).toBe(
      "This section is turned off by your company.",
    );
    expect(failureMessage("Attendance", { kind: "forbidden" })).toBe(
      "You do not have permission to see this.",
    );
  });

  it("names the section for an unavailable read or a missing failure", () => {
    expect(failureMessage("Attendance", { kind: "unavailable" })).toBe(
      "Attendance could not load.",
    );
    expect(failureMessage("Attendance", undefined)).toBe("Attendance could not load.");
    expect(failureMessage("This month", { kind: "unavailable" })).toBe(
      "This month could not load.",
    );
    expect(failureMessage("Your leave", undefined)).toBe("Your leave could not load.");
  });

  it("keeps the gate copy independent of the subject", () => {
    expect(failureMessage("This month", { kind: "not_tracked" })).toBe(
      "Attendance is not active for you yet.",
    );
  });
});
