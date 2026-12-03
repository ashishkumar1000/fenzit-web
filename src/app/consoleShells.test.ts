import { describe, expect, it } from "bun:test";
import { CLIENT_ONLY_TITLES } from "./pageMeta";

/**
 * The static console pages that returned HTTP 404 on a direct load (audit
 * F-003). `scripts/prerender.ts` writes a 200 shell for every key in
 * CLIENT_ONLY_TITLES, so a missing key is a missing shell. Parameterised
 * routes (`jobs/:jobId`, `employees/:userId`, `employees/import/:batchId`)
 * cannot have a static shell; the Worker serves those — covered in
 * `src/worker.test.ts`.
 */
const AUDITED_STATIC_CONSOLE_PATHS = [
  "/admin/company/payroll",
  "/admin/company/approvals",
  "/admin/settings",
  "/admin/help",
  "/admin/company/leave",
  "/admin/company/jobs/new",
  "/admin/company/employees/import",
  "/admin/company/holidays/schedule",
  "/admin/company/holidays/upload",
  "/admin/me/new-job",
  "/admin/reports",
  "/admin/deletion-requests",
  "/admin/config",
];

describe("console client-only shells", () => {
  it("declares a non-empty title for every audited static console page", () => {
    for (const path of AUDITED_STATIC_CONSOLE_PATHS) {
      expect(CLIENT_ONLY_TITLES[path]).toBeTruthy();
    }
  });

  it("does not treat the 404 page as a client-only shell", () => {
    expect(CLIENT_ONLY_TITLES["404"]).toBeTruthy();
    expect(CLIENT_ONLY_TITLES["/404"]).toBeUndefined();
  });
});
