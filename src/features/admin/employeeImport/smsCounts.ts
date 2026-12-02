import type { BatchRow } from "./employeeImportApi";

/**
 * The SMS count for the summary: sent, failed, and every other reason as not
 * sent. Rows a development client skipped (`skipped_dev_client`) are held
 * apart — they are not waiting for anything, so they must neither read as
 * "waiting" nor make the batch claim every invitation went out.
 */
export function countSms(rows: BatchRow[]): {
  sent: number;
  failed: number;
  notSent: number;
  skippedDev: number;
} {
  let sent = 0;
  let failed = 0;
  let notSent = 0;
  let skippedDev = 0;
  for (const r of rows) {
    if (r.smsStatus === "sent") sent += 1;
    else if (r.smsStatus === "failed") failed += 1;
    else if (r.smsStatus === "skipped_dev_client") skippedDev += 1;
    else if (r.smsStatus !== null) notSent += 1;
  }
  return { sent, failed, notSent, skippedDev };
}
