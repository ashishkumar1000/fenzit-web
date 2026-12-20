import { afterEach, beforeEach, describe, expect, it, jest } from "bun:test";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { HolidayScheduleData } from "../features/admin/holidayLoaders";
import type { HolidayImpact, HolidayRow } from "../features/admin/companyApi";
import { okSchedule, renderSchedule, stubShowModal } from "./holidaysScheduleTestSupport";

/**
 * The schedule page's interactions: rows open and close the inspector by
 * click and keyboard, Edit opens the modal without changing the address,
 * Print / Export Calendar / Add Holiday wire their native side effects, and
 * a slow filter navigation swaps the region for its skeleton then back.
 */

type OkData = Extract<HolidayScheduleData, { state: "ok" }>;

const CHRISTMAS: HolidayRow = {
  id: "h-christmas",
  date: "2026-12-25",
  name: "Christmas",
  description: null,
  scope: "all",
  officeIds: [],
};

const AUGUST: HolidayRow = {
  id: "h-aug",
  date: "2026-08-15",
  name: "Independence Day",
  description: null,
  scope: "all",
  officeIds: [],
};

const IMPACT: HolidayImpact = {
  date: "2026-12-25",
  holiday: CHRISTMAS,
  affectedEmployees: [],
  approvedLeaveCount: 1,
  trackedCount: 5,
  perOffice: [
    { officeId: "o-1", name: "Head Office", staffCount: 3, closed: true },
    { officeId: "o-2", name: "Branch Office", staffCount: 2, closed: true },
  ],
  unassignedCount: 0,
};

function makeData(year = "2026"): OkData {
  return okSchedule({ year, holidays: [CHRISTMAS, AUGUST] });
}

function urlLoader(base: OkData): (args: { request: Request }) => HolidayScheduleData {
  return ({ request }) => {
    const inspect = new URL(request.url).searchParams.get("inspect");
    return { ...base, inspect: inspect === "2026-12-25" ? IMPACT : null };
  };
}

let restoreShowModal = (): void => undefined;

beforeEach(() => {
  jest.setSystemTime(new Date("2026-06-15T06:30:00Z"));
  restoreShowModal = stubShowModal();
});

afterEach(() => {
  jest.useRealTimers();
  restoreShowModal();
  cleanup();
});

function rowForChristmas(): HTMLElement {
  return screen.getByRole("row", { name: "Inspect Christmas on 2026-12-25" });
}

describe("HolidaysSchedulePage: inspector navigation and edit", () => {
  it("opens on click, Enter and Space; closes from the inspector and clears ?inspect", async () => {
    const { router } = renderSchedule(urlLoader(makeData()), "/");
    await screen.findByRole("region", { name: "Holiday schedule table" });

    fireEvent.click(rowForChristmas());
    await waitFor(() => expect(router.state.location.search).toBe("?inspect=2026-12-25"));
    const inspector = await screen.findByRole("dialog", { name: "Holiday inspector" });
    expect(
      within(inspector).getByRole("heading", { name: "Friday, 25 Dec 2026" }),
    ).toBeInTheDocument();
    expect(within(inspector).getByText("● Christmas")).toBeInTheDocument();

    fireEvent.click(within(inspector).getByRole("button", { name: "Close inspector" }));
    await waitFor(() => expect(router.state.location.search).toBe(""));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Holiday inspector" })).toBeNull(),
    );
    await waitFor(() => expect(document.activeElement).toBe(rowForChristmas()));

    expect(fireEvent.keyDown(rowForChristmas(), { key: "Tab" })).toBe(true);
    expect(router.state.location.search).toBe("");
    expect(fireEvent.keyDown(rowForChristmas(), { key: "Enter" })).toBe(false);
    await waitFor(() => expect(router.state.location.search).toBe("?inspect=2026-12-25"));
    await screen.findByRole("dialog", { name: "Holiday inspector" });
    fireEvent.click(screen.getByRole("button", { name: "Close inspector" }));
    await waitFor(() => expect(router.state.location.search).toBe(""));

    expect(fireEvent.keyDown(rowForChristmas(), { key: " " })).toBe(false);
    await waitFor(() => expect(router.state.location.search).toBe("?inspect=2026-12-25"));
    await screen.findByRole("dialog", { name: "Holiday inspector" });
    fireEvent.click(screen.getByRole("button", { name: "Close inspector" }));
    await waitFor(() => expect(router.state.location.search).toBe(""));
  });

  it("the inspector's Edit Holiday Details opens the prefilled modal and keeps ?inspect", async () => {
    const { router } = renderSchedule(urlLoader(makeData()), "/?inspect=2026-12-25");
    const inspector = await screen.findByRole("dialog", { name: "Holiday inspector" });

    fireEvent.click(within(inspector).getByRole("button", { name: "Edit Holiday Details" }));
    expect(await screen.findByRole("heading", { name: "Edit Holiday" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Holiday Name/)).toHaveValue("Christmas");
    expect(router.state.location.search).toBe("?inspect=2026-12-25");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("heading", { name: "Edit Holiday" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Holiday inspector" })).toBeInTheDocument();
  });

  it("the row's Edit button opens the modal without opening the inspector", async () => {
    const { router } = renderSchedule(urlLoader(makeData()), "/");
    await screen.findByRole("region", { name: "Holiday schedule table" });

    fireEvent.click(screen.getByRole("button", { name: "Edit Christmas" }));
    expect(await screen.findByRole("heading", { name: "Edit Holiday" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Holiday Name/)).toHaveValue("Christmas");
    expect(router.state.location.search).toBe("");
    expect(screen.queryByRole("dialog", { name: "Holiday inspector" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("heading", { name: "Edit Holiday" })).toBeNull();
  });
});

describe("HolidaysSchedulePage: print, export and add", () => {
  it("prints, exports the year's ics and seeds Add Holiday off IST today or the viewed year", async () => {
    renderSchedule(() => makeData("2026"), "/");
    await screen.findByRole("region", { name: "Holiday schedule table" });

    const realPrint = window.print;
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    const realClick = HTMLAnchorElement.prototype.click;
    let prints = 0;
    let savedBlob: Blob | null = null;
    let clicked: { download: string; href: string } | null = null;
    let revoked = "";
    window.print = () => {
      prints += 1;
    };
    URL.createObjectURL = ((blob: Blob) => {
      savedBlob = blob;
      return "blob:schedule-ics";
    }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = ((url: string) => {
      revoked = url;
    }) as typeof URL.revokeObjectURL;
    HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
      clicked = { download: this.download, href: this.href };
    };
    try {
      fireEvent.click(screen.getByRole("button", { name: /Print/ }));
      expect(prints).toBe(1);
      fireEvent.click(screen.getByRole("button", { name: "Export Calendar" }));
      const clickedResult = (): { download: string; href: string } | null => clicked;
      expect(clickedResult()).toEqual({
        download: "fenzit-holidays-2026.ics",
        href: "blob:schedule-ics",
      });
      expect(revoked).toBe("blob:schedule-ics");
      const text = await (savedBlob as unknown as Blob).text();
      expect(text).toContain("BEGIN:VCALENDAR");
      expect(text).toContain("SUMMARY:Christmas");
    } finally {
      window.print = realPrint;
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
      HTMLAnchorElement.prototype.click = realClick;
    }

    fireEvent.click(screen.getByRole("button", { name: "+ Add Holiday" }));
    expect(await screen.findByRole("heading", { name: "Add New Holiday" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Select Date/)).toHaveValue("2026-06-15");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    cleanup();

    renderSchedule(() => makeData("2099"), "/");
    await screen.findByRole("heading", { level: 1, name: "Hello, Beta Yela" });
    fireEvent.click(screen.getByRole("button", { name: "+ Add Holiday" }));
    expect(await screen.findByRole("heading", { name: "Add New Holiday" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Select Date/)).toHaveValue("2099-01-01");
  });
});

describe("HolidaysSchedulePage: a slow filter navigation", () => {
  it("swaps the loaded region for the schedule skeleton, then restores the filtered table", async () => {
    const base = makeData();
    let calls = 0;
    let release: (data: HolidayScheduleData) => void = () => undefined;
    const loader = () => {
      calls += 1;
      if (calls === 1) return base;
      return new Promise<HolidayScheduleData>((resolve) => {
        release = resolve;
      });
    };
    const { router } = renderSchedule(loader, "/");
    await screen.findByRole("region", { name: "Holiday schedule table" });

    fireEvent.click(screen.getByRole("button", { name: "Aug" }));
    await waitFor(() => expect(calls).toBe(2));
    await waitFor(
      () => expect(screen.queryByRole("region", { name: "Holiday schedule table" })).toBeNull(),
      { timeout: 1_500 },
    );
    await act(async () => {
      release(base);
    });
    const table = await screen.findByRole(
      "region",
      { name: "Holiday schedule table" },
      { timeout: 2_500 },
    );
    expect(router.state.location.search).toBe("?month=08");
    expect(within(table).getByText("Independence Day")).toBeInTheDocument();
    expect(within(table).queryByText("Christmas")).toBeNull();
  });
});
