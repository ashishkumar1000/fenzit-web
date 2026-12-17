import { createElement, Fragment } from "react";
import ExcelJS from "exceljs";
import { fireEvent, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AdminHolidayUploadPage } from "./AdminHolidayUploadPage";
import type { HolidayUploadData } from "../features/admin/holidayLoaders";
import type { ExistingHolidayRow } from "../features/admin/holidaysBulkSheet";
import { ToastHost } from "../components/ui/ToastHost";
import { writeSession } from "../services/session";
import { jsonResponse, setRespond } from "../testing/fetchMock";

/** Shared fixtures and render/upload drivers for the G6 upload page tests. */

export const PAGE_WAIT = { timeout: 5_000 };
export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const EXISTING_GANDHI: ExistingHolidayRow = {
  date: "2026-10-02",
  name: "Gandhi Jayanti",
  description: null,
  scope: "all",
  officeIds: [],
};

export const EXISTING_CHRISTMAS: ExistingHolidayRow = {
  date: "2026-12-25",
  name: "Christmas",
  description: null,
  scope: "all",
  officeIds: [],
};

export const EXISTING_DUMMY: ExistingHolidayRow = {
  date: "2026-11-28",
  name: "Dummy Holiday 1",
  description: null,
  scope: "all",
  officeIds: [],
};

export function uploadData(
  existing: ExistingHolidayRow[] = [],
  options: {
    offices?: Array<{ officeId: string; name: string; staffCount: number }>;
    unassignedCount?: number;
    weeklyOffDefaults?: Array<{ valid: string; days: number[] }>;
    year?: string;
    selfName?: string | null;
  } = {},
): HolidayUploadData {
  const year = options.year ?? "2026";
  return {
    state: "ok",
    year,
    overview: {
      year,
      holidays: [],
      offices: options.offices ?? [
        { officeId: "o-1", name: "Head Office", staffCount: 12 },
        { officeId: "o-2", name: "Branch Office", staffCount: 3 },
      ],
      unassignedCount: options.unassignedCount ?? 0,
      weeklyOffDefaults: options.weeklyOffDefaults ?? [],
    },
    existing,
    selfName: options.selfName === undefined ? "Beta Yela" : options.selfName,
  };
}

export async function sheetFile(
  rows: Array<Array<string | null>> = [["2026-12-25", "Christmas"]],
  options: { generatedOn?: string } = {},
): Promise<File> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Holidays");
  ws.addRow(["Date", "Holiday Name", "Description (optional)", "Offices (optional)"]);
  for (const row of rows) ws.addRow(row);
  if (options.generatedOn !== undefined) {
    ws.getCell("F1").value = `Generated on ${options.generatedOn}`;
  }
  const buffer = await wb.xlsx.writeBuffer();
  return new File([buffer], "holidays.xlsx");
}

export function pickFile(file: File): void {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
}

export async function pickRows(
  rows: Array<Array<string | null>> = [["2026-12-25", "Christmas"]],
  options: { generatedOn?: string } = {},
): Promise<void> {
  pickFile(await sheetFile(rows, options));
}

export function renderUploadPage(
  data: HolidayUploadData,
  options: { session?: boolean; withToastHost?: boolean; entry?: string } = {},
): void {
  if (options.session === false) window.localStorage.clear();
  else writeSession({ token: "tok-1", name: "Beta Yela" });
  const page = createElement(AdminHolidayUploadPage);
  const element =
    options.withToastHost === true
      ? createElement(Fragment, null, page, createElement(ToastHost))
      : page;
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element,
        loader: () => data,
        HydrateFallback: () => createElement("p"),
      },
    ],
    { initialEntries: [options.entry ?? "/"] },
  );
  render(createElement(RouterProvider, { router }));
}

export function answerBulk(responder: () => Response | Promise<Response>): void {
  setRespond((url) =>
    url.endsWith("/attendance/holidays/bulk")
      ? responder()
      : jsonResponse({ message: "unexpected request" }, 500),
  );
}

export function stubShowModal(): () => void {
  const original = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  return () => {
    HTMLDialogElement.prototype.showModal = original;
  };
}
