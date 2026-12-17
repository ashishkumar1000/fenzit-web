import { createElement } from "react";
import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { HolidaysSchedulePage } from "./HolidaysSchedulePage";
import type { HolidayScheduleData } from "../features/admin/holidayLoaders";
import type { HolidayRow } from "../features/admin/companyApi";

/** Shared schedule-page render and loader-data helpers for the G6 tests. */

export function renderSchedule(
  loader: (args: { request: Request }) => unknown,
  entry = "/",
): { router: ReturnType<typeof createMemoryRouter> } & ReturnType<typeof render> {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: createElement(HolidaysSchedulePage),
        loader,
        HydrateFallback: () => createElement("p"),
      },
    ],
    { initialEntries: [entry] },
  );
  const view = render(createElement(RouterProvider, { router }));
  return { ...view, router };
}

export function okSchedule(
  overrides: {
    year?: string;
    holidays?: HolidayRow[];
    offices?: Array<{ officeId: string; name: string; staffCount: number }>;
    unassignedCount?: number;
    weeklyOffDefaults?: Array<{ valid: string; days: number[] }>;
    selfName?: string | null;
  } = {},
): Extract<HolidayScheduleData, { state: "ok" }> {
  return {
    state: "ok",
    year: overrides.year ?? "2026",
    overview: {
      year: overrides.year ?? "2026",
      holidays: overrides.holidays ?? [],
      offices: overrides.offices ?? [
        { officeId: "o-1", name: "Head Office", staffCount: 3 },
        { officeId: "o-2", name: "Branch Office", staffCount: 2 },
      ],
      unassignedCount: overrides.unassignedCount ?? 0,
      weeklyOffDefaults: overrides.weeklyOffDefaults ?? [],
    },
    inspect: null,
    selfName: overrides.selfName === undefined ? "Beta Yela" : overrides.selfName,
  };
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
