import { describe, expect, it } from "bun:test";
import type { BatchRow } from "./employeeImportApi";
import { countSms } from "./smsCounts";

/** One imported row; only the SMS status matters here. */
function row(smsStatus: BatchRow["smsStatus"]): BatchRow {
  return {
    rowNumber: 2,
    name: "Asha Rao",
    status: "created",
    issue: null,
    smsStatus,
  };
}

// The summary's numbers drive two sentences: "sent to all" and "N waiting".
// A status must fall in exactly one bucket, and a row still waiting is not a
// row that failed.
describe("countSms", () => {
  it("puts every status in its own bucket", () => {
    const counts = countSms([
      row("sent"),
      row("sent"),
      row("failed"),
      row("skipped_dev_client"),
      row("pending"),
      row("not_sent"),
      row(null),
    ]);

    expect(counts).toEqual({ sent: 2, failed: 1, notSent: 2, skippedDev: 1 });
  });

  it("counts an empty batch as all zeroes", () => {
    expect(countSms([])).toEqual({ sent: 0, failed: 0, notSent: 0, skippedDev: 0 });
  });

  // The statuses that mean "no text, and none is coming" are not waiting.
  it("does not read a dev-client skip, a cap stop or an activated person as waiting", () => {
    const counts = countSms([
      row("skipped_dev_client"),
      row("refused_cap"),
      row("skipped_active"),
      row("not_configured"),
    ]);

    expect(counts.skippedDev).toBe(1);
    expect(counts.notSent).toBe(3);
    expect(counts.sent).toBe(0);
    expect(counts.failed).toBe(0);
  });

  it("counts a whole batch of dev-client skips, so the page never says 'sent to all'", () => {
    const counts = countSms([row("skipped_dev_client"), row("skipped_dev_client")]);
    expect(counts).toEqual({ sent: 0, failed: 0, notSent: 0, skippedDev: 2 });
  });
});
