import type { BatchRow } from "./employeeImportApi";

/** The SMS count for the summary: sent, failed, and every other reason as not sent. */
export function countSms(rows: BatchRow[]): { sent: number; failed: number; notSent: number } {
  let sent = 0;
  let failed = 0;
  let notSent = 0;
  for (const r of rows) {
    if (r.smsStatus === "sent") sent += 1;
    else if (r.smsStatus === "failed") failed += 1;
    else if (r.smsStatus !== null) notSent += 1;
  }
  return { sent, failed, notSent };
}
