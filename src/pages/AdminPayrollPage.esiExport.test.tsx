import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { jsonResponse, sentRequests, setRespond } from "../testing/fetchMock";
import {
  payroll,
  payrollStandard,
  renderPayrollAt,
  runRow,
  setUpPayrollPageTests,
} from "../testing/payrollPageKit";

setUpPayrollPageTests();

const XLS_MIME = "application/vnd.ms-excel";
const ESI_EXPORT = "/payroll/esi/mc-export";

type ExportFake = {
  status?: number;
  errorCode?: string;
  /** null omits the header (the BE should always send it). */
  rows?: number | null;
  warnings?: string[];
  filename?: string;
  contentType?: string;
};

function exportResponse(fake: ExportFake = {}): Response {
  const headers = new Headers();
  headers.set("content-type", fake.contentType ?? XLS_MIME);
  headers.set(
    "content-disposition",
    `attachment; filename="${fake.filename ?? "esic-mc-2026-11.xls"}"`,
  );
  if (fake.rows !== null) headers.set("x-esi-mc-rows", String(fake.rows ?? 2));
  headers.set("x-esi-mc-warnings", encodeURIComponent(JSON.stringify(fake.warnings ?? [])));
  return new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), { status: 200, headers });
}

/** The payroll page's reads, plus the one binary export the card calls. */
function respondExport(fake: ExportFake = {}): void {
  setRespond((url) => {
    if (new URL(url, "http://localhost").pathname.endsWith(ESI_EXPORT)) {
      if (fake.status !== undefined && fake.status !== 200) {
        return jsonResponse(
          { error_code: fake.errorCode ?? "RESOURCE_NOT_FOUND", message: "refused" },
          fake.status,
        );
      }
      return exportResponse(fake);
    }
    return payrollStandard(url);
  });
}

const exportRequests = () =>
  sentRequests().filter((request) => new URL(request.url).pathname.endsWith(ESI_EXPORT));

const esiCard = (): HTMLElement => {
  const card = screen.getByRole("heading", { name: "ESIC Monthly Return" }).closest("section");
  if (!(card instanceof HTMLElement)) throw new Error("the ESIC card did not render");
  return card;
};

/** Captures what the browser was asked to save, and stops the real download. */
let downloads: string[] = [];
let revoked: string[] = [];
const realCreate = URL.createObjectURL;
const realRevoke = URL.revokeObjectURL;

document.addEventListener(
  "click",
  (event) => {
    const link = event.target;
    if (link instanceof HTMLAnchorElement && link.download) {
      downloads.push(link.download);
      event.preventDefault();
    }
  },
  { capture: true },
);

beforeEach(() => {
  downloads = [];
  revoked = [];
  URL.createObjectURL = () => "blob:esi";
  URL.revokeObjectURL = (url) => {
    revoked.push(url);
  };
});

afterEach(() => {
  URL.createObjectURL = realCreate;
  URL.revokeObjectURL = realRevoke;
});

describe("Payroll: the ESIC file download", () => {
  it("stays behind the Payroll page's payroll.config gate", async () => {
    // The page loader is the hide: a platform-staff user has no payroll.config
    // and is refused before the Runs tab (or this button) can render.
    setRespond((url) => {
      if (new URL(url, "http://localhost").pathname.endsWith("/users/me")) {
        return jsonResponse({
          id: "u-staff",
          role: null,
          name: "Fenzit Staff",
          platformAdmin: true,
          email: null,
          countryCode: "+91",
          phoneNumber: "9900000009",
          employeeCode: null,
          status: "active",
          isOwner: false,
        });
      }
      return payrollStandard(url);
    });
    renderPayrollAt("/admin/company/payroll?tab=runs");

    expect(await screen.findByText(/That page is for Fenzit staff only/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download ESIC file" })).toBeNull();
    expect(exportRequests()).toHaveLength(0);
  });

  it("is disabled with a reason when the month has no completed run", async () => {
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("heading", { name: "ESIC Monthly Return" });

    expect(within(esiCard()).getByRole("button", { name: "Download ESIC file" })).toBeDisabled();
    expect(within(esiCard()).getByText("Run payroll for this month first.")).toBeInTheDocument();
    expect(exportRequests()).toHaveLength(0);
  });

  it.each([
    [
      "a queued run",
      runRow({ month: "2026-11", status: "queued", startedAt: new Date().toISOString() }),
      "Salary calculation is still running. Download the file once it finishes.",
    ],
    [
      "a running run",
      runRow({ month: "2026-11", status: "running", startedAt: new Date().toISOString() }),
      "Salary calculation is still running. Download the file once it finishes.",
    ],
    [
      "a failed run",
      runRow({ month: "2026-11", status: "failed" }),
      "The salary calculation did not finish. Run payroll again first.",
    ],
    [
      "a run with no employees",
      {
        ...runRow({ month: "2026-11" }),
        summary: { ...runRow({ month: "2026-11" }).summary!, status: "no_employees" as const },
      },
      "No employee was in this month's salary run.",
    ],
  ])("is disabled with the right reason for %s", async (_label, run, reason) => {
    payroll.runs.history = [run];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("heading", { name: "ESIC Monthly Return" });

    expect(within(esiCard()).getByRole("button", { name: "Download ESIC file" })).toBeDisabled();
    expect(within(esiCard()).getByText(reason)).toBeInTheDocument();
    expect(exportRequests()).toHaveLength(0);
  });

  it("sits after the salary summary where the owner looks after a run", async () => {
    payroll.runs.history = [runRow({ month: "2026-11" })];
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByText("Salary Calculation Summary");

    const headings = screen.getAllByRole("heading").map((heading) => heading.textContent);
    expect(headings.indexOf("ESIC Monthly Return")).toBeGreaterThan(
      headings.indexOf("Salary Calculation Summary"),
    );
  });

  it("downloads the selected month's file, names every warning and frees the URL", async () => {
    const warnings = [
      "Left out — ESI number is not 10 digits: Asha V",
      "Not in the file — no paid days this month: Bunty R",
    ];
    payroll.runs.history = [runRow({ month: "2026-10" })];
    respondExport({ rows: 3, warnings, filename: "esic-mc-2026-10.xls" });
    renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-10");
    await screen.findByRole("heading", { name: "ESIC Monthly Return" });

    fireEvent.click(within(esiCard()).getByRole("button", { name: "Download ESIC file" }));

    expect(await screen.findByText("ESIC file saved: 3 employees.")).toBeInTheDocument();
    expect(within(esiCard()).getByText(warnings[0])).toBeInTheDocument();
    expect(within(esiCard()).getByText(warnings[1])).toBeInTheDocument();
    expect(within(esiCard()).queryByText(/Technician/)).toBeNull();
    expect(exportRequests()).toHaveLength(1);
    expect(new URL(exportRequests()[0].url).search).toBe("?month=2026-10");
    expect(exportRequests()[0].headers.get("authorization")).toBe("Bearer tok-1");
    expect(downloads).toEqual(["esic-mc-2026-10.xls"]);
    await waitFor(() => expect(revoked).toEqual(["blob:esi"]), { timeout: 1500 });
  });

  it("does not carry a result from one month into the next", async () => {
    payroll.runs.history = [runRow({ month: "2026-10" }), runRow({ month: "2026-11" })];
    respondExport({ rows: 3, filename: "esic-mc-2026-10.xls" });
    const router = renderPayrollAt("/admin/company/payroll?tab=runs&month=2026-10");
    await screen.findByRole("heading", { name: "ESIC Monthly Return" });

    fireEvent.click(within(esiCard()).getByRole("button", { name: "Download ESIC file" }));
    await screen.findByText("ESIC file saved: 3 employees.");

    await router.navigate("/admin/company/payroll?tab=runs&month=2026-11");
    await screen.findByText(/Download the ESIC monthly contribution file for November 2026/);
    expect(screen.queryByText("ESIC file saved: 3 employees.")).toBeNull();
  });

  it("says only that the file was saved when the row count header is missing", async () => {
    payroll.runs.history = [runRow({ month: "2026-11" })];
    respondExport({ rows: null });
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("heading", { name: "ESIC Monthly Return" });

    fireEvent.click(within(esiCard()).getByRole("button", { name: "Download ESIC file" }));

    expect(await within(esiCard()).findByText("ESIC file saved.")).toBeInTheDocument();
    expect(within(esiCard()).queryByText(/0 employees/)).toBeNull();
  });

  it("keeps the notice until it is dismissed, and replaces it on the next export", async () => {
    payroll.runs.history = [runRow({ month: "2026-11" })];
    respondExport({ rows: 2, warnings: ["Asha V has no ESI number."] });
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("heading", { name: "ESIC Monthly Return" });

    fireEvent.click(within(esiCard()).getByRole("button", { name: "Download ESIC file" }));
    await screen.findByText("ESIC file saved: 2 employees.");
    fireEvent.click(within(esiCard()).getByRole("button", { name: "Dismiss ESIC file result" }));
    expect(screen.queryByText("ESIC file saved: 2 employees.")).toBeNull();

    fireEvent.click(within(esiCard()).getByRole("button", { name: "Download ESIC file" }));
    expect(await screen.findByText("ESIC file saved: 2 employees.")).toBeInTheDocument();
  });

  it("sends one request when the button is clicked again while working", async () => {
    payroll.runs.history = [runRow({ month: "2026-11" })];
    let release: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    setRespond((url) => {
      if (new URL(url, "http://localhost").pathname.endsWith(ESI_EXPORT)) return pending;
      return payrollStandard(url);
    });
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("heading", { name: "ESIC Monthly Return" });

    const button = within(esiCard()).getByRole("button", { name: "Download ESIC file" });
    fireEvent.click(button);
    fireEvent.click(button);

    expect(within(esiCard()).getByRole("button", { name: "Preparing…" })).toBeDisabled();
    expect(exportRequests()).toHaveLength(1);
    release(exportResponse({ rows: 1 }));
    expect(await screen.findByText("ESIC file saved: 1 employee.")).toBeInTheDocument();
  });

  it("lets the owner try again after a failed export", async () => {
    payroll.runs.history = [runRow({ month: "2026-11" })];
    respondExport({ status: 404, errorCode: "RESOURCE_NOT_FOUND" });
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("heading", { name: "ESIC Monthly Return" });

    fireEvent.click(within(esiCard()).getByRole("button", { name: "Download ESIC file" }));
    expect(await within(esiCard()).findByRole("alert")).toHaveTextContent(
      "Run payroll for this month first.",
    );

    respondExport({ rows: 2 });
    fireEvent.click(within(esiCard()).getByRole("button", { name: "Download ESIC file" }));

    expect(await screen.findByText("ESIC file saved: 2 employees.")).toBeInTheDocument();
    expect(within(esiCard()).queryByRole("alert")).toBeNull();
    expect(exportRequests()).toHaveLength(2);
  });

  it("does not save a 200 that is not an Excel file", async () => {
    payroll.runs.history = [runRow({ month: "2026-11" })];
    respondExport({ contentType: "text/html; charset=utf-8" });
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("heading", { name: "ESIC Monthly Return" });

    fireEvent.click(within(esiCard()).getByRole("button", { name: "Download ESIC file" }));

    expect(await within(esiCard()).findByRole("alert")).toHaveTextContent(
      "We could not download the ESIC file. Please try again.",
    );
    expect(downloads).toEqual([]);
  });

  it.each([
    [404, "RESOURCE_NOT_FOUND", "Run payroll for this month first."],
    [422, "VALIDATION_ERROR", "No employee is covered by ESI this month, or the month is invalid."],
    [500, "INTERNAL_ERROR", "Something went wrong. Please try again in a few moments."],
  ])("shows the plain-English %d message", async (status, errorCode, copy) => {
    payroll.runs.history = [runRow({ month: "2026-11" })];
    respondExport({ status, errorCode });
    renderPayrollAt("/admin/company/payroll?tab=runs");
    await screen.findByRole("heading", { name: "ESIC Monthly Return" });

    fireEvent.click(within(esiCard()).getByRole("button", { name: "Download ESIC file" }));

    expect(await within(esiCard()).findByRole("alert")).toHaveTextContent(copy);
    expect(downloads).toEqual([]);
  });
});
