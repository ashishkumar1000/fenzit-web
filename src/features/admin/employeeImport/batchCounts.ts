import type { BatchStatusView } from "./employeeImportApi";

/** Rows finished so far (added, failed or skipped) out of the batch's total. */
export function doneCount(batch: BatchStatusView): number {
  return batch.created + batch.failed + batch.skipped;
}
