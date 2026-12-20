import { afterEach, describe, expect, it } from "bun:test";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AuditPanel } from "./AuditPanel";
import type { AuditEntryView } from "../../payrollRunApi";
import type { MemberRow } from "../../companyApi";
import { member, renderRouted, resetFake } from "../../../../testing/extrasKit";
import { fmtDay } from "../../format";

afterEach(resetFake);

const EMPTY_TITLE = "No changes have been recorded yet.";
const EMPTY_GUIDANCE = "Once you start making salary-related changes, they will appear here.";

const members: { ok: true; data: MemberRow[] } = {
  ok: true,
  data: [member("u-1", "Asha V"), member("u-2", "Ravi Kumar")],
};

/** Three changes across two IST days, newest first — the shape the BE answers.
 *  `month_locked` carries no target on the wire, so neither does this one. */
const history: AuditEntryView[] = [
  {
    id: "a-lock",
    createdAt: "2026-11-20T18:18:00Z",
    actorId: "u-1",
    action: "payroll.month_locked",
    targetUserId: null,
    details: { month: "2026-11", issuedOn: "2026-11-20" },
  },
  {
    id: "a-run",
    createdAt: "2026-11-20T09:10:00Z",
    actorId: "u-1",
    action: "payroll.run_completed",
    targetUserId: null,
    details: { month: "2026-11", payslips: 5 },
  },
  {
    id: "a-head",
    createdAt: "2026-11-19T11:48:00Z",
    actorId: "u-1",
    action: "payroll.head_saved",
    targetUserId: null,
    details: { name: "Professional Tax", amount: "200.00" },
  },
];

const entry: AuditEntryView = {
  id: "a-1",
  createdAt: "2026-11-20T00:00:00Z",
  actorId: "u-1",
  action: "payroll.component_created",
  targetUserId: null,
  details: { name: "Basic salary" },
};

function row(over: Partial<AuditEntryView> & { id: string }): AuditEntryView {
  return {
    createdAt: "2026-11-20T10:00:00Z",
    actorId: "u-1",
    action: "payroll.component_updated",
    targetUserId: null,
    details: {},
    ...over,
  };
}

/** The panel needs no router until a read fails, so a plain render can be
 *  re-rendered with a fresh entry list — the behaviour a refresh must keep. */
function renderAudit(entries: AuditEntryView[] = history) {
  return render(<AuditPanel entries={{ ok: true, data: entries }} members={members} />);
}

/** Every per-entry disclosure is a button inside its own list row. */
function rowControls(): HTMLElement[] {
  return screen
    .getAllByRole("button")
    .filter((button) => button.closest("li") !== null) as HTMLElement[];
}

/** Every date band's toggle is the button inside its heading. */
function dateBands(): HTMLElement[] {
  return screen
    .getAllByRole("button")
    .filter((button) => button.closest("h3") !== null) as HTMLElement[];
}

describe("Audit panel: first run", () => {
  it("draws the setup state when nothing has been recorded", () => {
    renderRouted(<AuditPanel entries={{ ok: true, data: [] }} members={members} />);
    expect(screen.getByText(EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.getByText(EMPTY_GUIDANCE)).toBeInTheDocument();
  });

  it("keeps the panel's own explanation above it", () => {
    renderRouted(<AuditPanel entries={{ ok: true, data: [] }} members={members} />);
    expect(screen.getByText(/See all changes made to salary settings/)).toBeInTheDocument();
  });

  it("lists recorded changes, and no setup block, once one exists", () => {
    renderAudit([entry]);
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
    expect(screen.queryByText(EMPTY_GUIDANCE)).toBeNull();
  });

  it("holds one heading outline in both states: card title, then date bands", () => {
    const empty = render(<AuditPanel entries={{ ok: true, data: [] }} members={members} />);
    const headingLevels = screen.getAllByRole("heading").map((h) => Number(h.tagName.slice(1)));
    // The card title, then the empty state's own heading — both rank 2.
    expect(headingLevels.every((level) => level === 2)).toBe(true);
    expect(screen.getByRole("heading", { level: 2, name: "History" })).toBeInTheDocument();
    empty.unmount();

    // The card title is the section; each date band is a subsection under it,
    // so a band never claims the same rank as the card it sits in.
    renderAudit();
    const levels = screen.getAllByRole("heading").map((h) => Number(h.tagName.slice(1)));
    expect(levels[0]).toBe(2);
    expect(levels.slice(1).every((level) => level === 3)).toBe(true);
    expect(levels.length).toBeGreaterThan(1);
  });

  it("a failed read reports the failure, never an empty history", () => {
    renderRouted(<AuditPanel entries={{ ok: false }} members={members} />);
    expect(screen.getByText("We could not load the history.")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_TITLE)).toBeNull();
  });
});

describe("Audit panel: the compact row", () => {
  it("gives every entry exactly one disclosure control, closed on arrival", () => {
    renderAudit();
    const rows = rowControls();
    expect(rows).toHaveLength(history.length);
    for (const row of rows) expect(row.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens one row's full sentence without touching its neighbours", () => {
    renderAudit();
    const rows = rowControls();
    const summary = within(rows[0] as HTMLElement).getByText(/made a change/);
    expect(summary.getAttribute("data-open")).toBe("false");

    fireEvent.click(rows[0] as HTMLElement);
    expect(rows[0]?.getAttribute("aria-expanded")).toBe("true");
    expect(summary.getAttribute("data-open")).toBe("true");
    expect(rows[1]?.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(rows[0] as HTMLElement);
    expect(summary.getAttribute("data-open")).toBe("false");
  });

  it("points aria-controls at the sentence it opens", () => {
    renderAudit();
    const control = rowControls()[0] as HTMLElement;
    const target = document.getElementById(control.getAttribute("aria-controls") ?? "");
    expect(target).not.toBeNull();
    expect(target?.textContent).toContain("made a change");
  });

  it("puts the event label before the time in the row, so the time is the tail", () => {
    renderAudit();
    const lock = rowControls()[0] as HTMLElement;
    const time = lock.querySelector("time")?.textContent ?? "";
    const text = lock.textContent ?? "";
    expect(time).not.toBe("");
    expect(text.indexOf("Month locked")).toBeGreaterThanOrEqual(0);
    expect(text.indexOf("Month locked")).toBeLessThan(text.indexOf(time));
  });

  it("keeps the newest-first order the wire sent", () => {
    renderAudit();
    const rows = rowControls();
    expect(rows[0]?.textContent).toContain("Month locked");
    expect(rows[1]?.textContent).toContain("Salary calculation completed");
    expect(rows[2]?.textContent).toContain("Deduction added");
  });

  it("keeps the whole sentence available from the row, not only what fits", () => {
    renderAudit();
    const lock = rowControls()[0];
    expect(lock?.getAttribute("title")).toContain("November 2026");
    expect(lock?.textContent).toContain("November 2026");
  });

  it("keeps a clipped label recoverable on hover", () => {
    renderAudit([
      row({ id: "a-divisor", action: "payroll.divisor_saved", details: { old: "a", new: "b" } }),
    ]);
    const label = screen.getByText("How a day's pay is worked out changed");
    expect(label.getAttribute("title")).toBe("How a day's pay is worked out changed");
  });

  it("prints a revision's start date as a date, never the wire's 2027-01-01", () => {
    renderAudit([
      row({
        id: "a-structure",
        action: "payroll.structure_saved",
        targetUserId: "u-2",
        details: { effective_from: "2027-01-01", changed_fields: ["lines"] },
      }),
    ]);
    expect(
      screen.getByText(
        new RegExp(`made a change for Ravi Kumar: Starts from ${fmtDay("2027-01-01")}\\.`),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/2027-01-01/)).toBeNull();
  });

  it("names a newly approved month in words, and says which month", () => {
    renderAudit([
      row({
        id: "a-approved",
        action: "payroll.month_approved",
        targetUserId: "u-2",
        details: { month: "2026-11", runId: "run-1" },
      }),
    ]);
    expect(screen.getByText("Month approved")).toBeInTheDocument();
    expect(screen.getByText(/made a change for Ravi Kumar: November 2026/)).toBeInTheDocument();
    expect(screen.queryByText(/payroll\./)).toBeNull();
  });

  it("names the ESI setting changes and reads their details in words", () => {
    renderAudit([
      row({
        id: "a-esi-config",
        action: "payroll.esi_config_saved",
        details: { effective_from: "2027-01-01", covered: true, employeeRate: "0.7500" },
      }),
      row({
        id: "a-esi-exclusion",
        action: "payroll.esi_exclusion_set",
        targetUserId: "u-2",
        details: { excluded: true },
      }),
    ]);
    expect(screen.getByText("ESI settings updated")).toBeInTheDocument();
    expect(screen.getByText("Employee's ESI settings updated")).toBeInTheDocument();
    const [config, exclusion] = rowControls();
    expect(config?.getAttribute("title")).toContain(
      `From ${fmtDay("2027-01-01")} – employee share 0.75% – ESI will apply to employees.`,
    );
    expect(exclusion?.getAttribute("title")).toContain("Employee is not covered by ESI.");
  });

  it("names the deduction head edits, resumes and deletes with their figures", () => {
    renderAudit([
      row({
        id: "a-head-updated",
        action: "payroll.head_updated",
        details: {
          name: "Professional Tax",
          effective_from: "2026-09-01",
          previous: { kind: "flat", amount: "200.00", basis: null },
          saved: { kind: "flat", amount: "250.00", basis: null },
        },
      }),
      row({
        id: "a-head-resumed",
        action: "payroll.head_resumed",
        details: { name: "Professional Tax", effective_from: "2026-09-01", amount: "250.00" },
      }),
      row({
        id: "a-head-deleted",
        action: "payroll.head_deleted",
        details: {
          name: "Professional Tax",
          amount: "250.00",
          effective_from: "2026-11-01",
          active: true,
        },
      }),
    ]);
    expect(screen.getByText("Deduction changed")).toBeInTheDocument();
    expect(screen.getByText("Deduction resumed")).toBeInTheDocument();
    expect(screen.getByText("Deduction deleted")).toBeInTheDocument();
    const [changed, resumed, deleted] = rowControls();
    // An edit answers "what was it before" with both figures.
    expect(changed?.getAttribute("title")).toContain("Professional Tax – ₹200.00 → ₹250.00");
    expect(resumed?.getAttribute("title")).toContain("Professional Tax – ₹250.00");
    expect(deleted?.getAttribute("title")).toContain("Professional Tax");
  });

  it("says an ESI override changed the employee's amount, not PF", () => {
    renderAudit([
      row({
        id: "a-esi-override",
        action: "payroll.run_override_set",
        targetUserId: "u-2",
        details: { field: "esi_employee", amount: "150.00", month: "2026-11" },
      }),
    ]);
    expect(rowControls()[0]?.getAttribute("title")).toContain(
      "Employee's ESI amount changed to ₹150.00 for November 2026",
    );
  });

  it("says a change to one's own record without naming the person twice", () => {
    renderAudit([
      row({
        id: "a-self",
        action: "payroll.component_updated",
        targetUserId: "u-1",
        details: { changed_fields: ["name"] },
      }),
    ]);
    const control = rowControls()[0] as HTMLElement;
    expect(control.textContent).toContain("Asha V changed their own details");
    expect(control.textContent).not.toContain("for Asha V");
  });

  it("keeps the plain 'made a change for' wording when someone edits another person", () => {
    renderAudit([row({ id: "a-target", targetUserId: "u-2" })]);
    expect(rowControls()[0]?.textContent).toContain("made a change for Ravi Kumar");
  });

  it("never shows a machine key for an action the table has not learned yet", () => {
    renderAudit([
      {
        ...history[0],
        id: "a-future",
        action: "payroll.future_thing_done",
        details: {},
      },
    ]);
    expect(screen.getByText("Future thing done")).toBeInTheDocument();
    expect(screen.queryByText(/payroll\./)).toBeNull();
    expect(screen.queryByText(/_/)).toBeNull();
  });

  it("gives a failed run its own dot, never the success one", () => {
    renderAudit([
      row({ id: "a-ok", action: "payroll.run_completed" }),
      row({ id: "a-failed", action: "payroll.run_failed" }),
    ]);
    const [completed, failed] = rowControls();
    const completedTone = completed?.querySelector("[data-tone]")?.getAttribute("data-tone");
    const failedTone = failed?.querySelector("[data-tone]")?.getAttribute("data-tone");
    expect(completedTone).toBe("calculation");
    expect(failedTone).toBe("failed");
    expect(failedTone).not.toBe(completedTone);
  });
});

describe("Audit panel: the date bands", () => {
  it("bands the rows by day without moving any of them", () => {
    renderAudit();
    const bands = screen.getAllByRole("region");
    expect(bands).toHaveLength(2);
    expect(bands[0]?.querySelectorAll("li")).toHaveLength(2);
    expect(bands[1]?.querySelectorAll("li")).toHaveLength(1);
    expect(rowControls()).toHaveLength(3);
    // Each band's heading names its own region — never a second landmark label.
    expect(bands[0]?.getAttribute("aria-labelledby")).not.toBeNull();
    expect(bands[0]?.getAttribute("aria-label")).toBeNull();
  });

  it("files a 00:30 IST change under that IST day, whatever the reader's zone", () => {
    // 18:00Z is 19 Nov 23:30 IST; 19:00Z is 20 Nov 00:30 IST.
    renderAudit([
      row({ id: "a-early", createdAt: "2026-11-19T19:00:00Z", action: "payroll.run_completed" }),
      row({
        id: "a-late",
        createdAt: "2026-11-19T18:00:00Z",
        action: "payroll.month_locked",
        details: { month: "2026-11", issuedOn: "2026-11-20" },
      }),
    ]);
    const bands = screen.getAllByRole("region");
    expect(bands).toHaveLength(2);
    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent ?? "");
    expect(headings[0]).toMatch(/20 Nov/);
    expect(headings[1]).toMatch(/19 Nov/);
  });

  it("merges a day that reappears later instead of splitting it in two", () => {
    renderAudit([
      row({ id: "a-20a", createdAt: "2026-11-20T12:00:00Z" }),
      row({ id: "a-19", createdAt: "2026-11-19T12:00:00Z" }),
      row({ id: "a-20b", createdAt: "2026-11-20T08:00:00Z" }),
    ]);
    const bands = screen.getAllByRole("region");
    expect(bands).toHaveLength(2);
    expect(bands[0]?.querySelectorAll("li")).toHaveLength(2);
    // One collapse, one list: the day is a single band.
    const toggles = dateBands();
    expect(toggles).toHaveLength(2);
  });
});

describe("Audit panel: collapsing a date band", () => {
  /** The rows stay mounted for the animation; `inert` is what takes a closed
   *  band out of the tab order and the accessibility tree. */
  function listOf(band: HTMLElement): HTMLElement {
    return document.getElementById(band.getAttribute("aria-controls") ?? "") as HTMLElement;
  }

  it("closes with inert, aria-expanded and data-open in step, then gives the rows back", () => {
    renderAudit();
    const [firstBand] = dateBands();
    const list = listOf(firstBand as HTMLElement);
    const body = list.parentElement as HTMLElement;
    expect(firstBand?.getAttribute("aria-expanded")).toBe("true");
    expect(list.hasAttribute("inert")).toBe(false);
    expect(body.getAttribute("data-open")).toBe("true");
    expect(list.querySelectorAll("li")).toHaveLength(2);

    fireEvent.click(firstBand as HTMLElement);
    expect(firstBand?.getAttribute("aria-expanded")).toBe("false");
    expect(list.hasAttribute("inert")).toBe(true);
    expect(body.getAttribute("data-open")).toBe("false");
    // Still mounted: the band has to animate shut, and reopening must not rebuild it.
    expect(list.querySelectorAll("li")).toHaveLength(2);

    fireEvent.click(firstBand as HTMLElement);
    expect(firstBand?.getAttribute("aria-expanded")).toBe("true");
    expect(list.hasAttribute("inert")).toBe(false);
    expect(body.getAttribute("data-open")).toBe("true");
  });

  it("moves focus to the band header when it closes under a focused row", () => {
    renderAudit();
    const [firstBand] = dateBands();
    const firstRow = rowControls()[0] as HTMLElement;
    firstRow.focus();
    expect(document.activeElement).toBe(firstRow);

    fireEvent.click(firstBand as HTMLElement);
    expect(document.activeElement).toBe(firstBand);
  });

  it("leaves the other days open when one is collapsed", () => {
    renderAudit();
    const [first, second] = dateBands();
    fireEvent.click(first as HTMLElement);

    expect(second?.getAttribute("aria-expanded")).toBe("true");
    expect(listOf(second as HTMLElement).hasAttribute("inert")).toBe(false);
    expect(listOf(second as HTMLElement).querySelectorAll("li")).toHaveLength(1);
    expect(screen.getByText("Deduction added")).toBeInTheDocument();
  });

  it("says how much a band holds, in words, single and plural", () => {
    renderAudit();
    const [first, second] = dateBands();
    expect(within(first as HTMLElement).getByText(/· 2 events/)).toBeInTheDocument();
    expect(within(second as HTMLElement).getByText(/· 1 event$/)).toBeInTheDocument();
  });

  it("keeps a band the reader closed closed when the entries refresh", () => {
    const view = renderAudit();
    const [firstBand] = dateBands();
    fireEvent.click(firstBand as HTMLElement);

    // A refresh lands a new day's change; the closed day must not spring open.
    view.rerender(
      <AuditPanel
        entries={{
          ok: true,
          data: [{ ...history[0], id: "a-new", createdAt: "2026-11-21T08:00:00Z" }, ...history],
        }}
        members={members}
      />,
    );

    const bandsAfter = dateBands();
    expect(bandsAfter).toHaveLength(3);
    expect(bandsAfter[0]?.getAttribute("aria-expanded")).toBe("true");
    expect(bandsAfter[1]?.getAttribute("aria-expanded")).toBe("false");
    expect(listOf(bandsAfter[1] as HTMLElement).hasAttribute("inert")).toBe(true);
  });
});
