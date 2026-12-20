import { useId, useRef, useState } from "react";
import { Link } from "react-router";
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { HolidayRow, LeaveRow, Page } from "../companyApi";
import type { WeeklyOffDefault } from "../holidaysMath";
import {
  approvedLeaveDaysInMonth,
  groupApprovedByDate,
  localIsoToday,
  monthDay,
  monthLabel,
  shiftMonth,
  weekdayName,
} from "../leaveDateMath";
import { buildTypeGroups, typeShort } from "../leaveTypeUi";
import { leaveCalendarUrl } from "../leaveUrl";
import { LeaveCalendarGrid } from "./LeaveCalendarGrid";
import { LeaveTimeline, groupUpcoming } from "./LeaveTimeline";
import { LeaveBreakdownCard } from "./LeaveBreakdownCard";
import { LeaveDayModal } from "./LeaveDayModal";
import { EmptyState } from "./EmptyState";
import { SectionCard } from "./SectionCard";
import dialogStyles from "./JobSettingsDialog.module.css";
import styles from "./LeaveCalendarTab.module.css";

const HOLIDAYS_SHOWN = 4;
const HOLIDAYS_PATH = "/admin/company/holidays";

type CalendarView = "grid" | "timeline";

/** The month's pulse numbers, counted before any filter so the rail stays
 *  stable while the grid narrows — the members page's tiles rule. Days are
 *  part-weighted approved working days; people only when their in-month
 *  total is above zero. */
function pulseOf(
  rows: LeaveRow[],
  month: string,
  weeklyOffDefaults: WeeklyOffDefault[] | null,
  holidays: HolidayRow[],
): { people: number; days: number } {
  const people = new Set<string>();
  let days = 0;
  for (const row of rows) {
    const inMonth = approvedLeaveDaysInMonth(row, month, weeklyOffDefaults, holidays);
    if (inMonth === 0) continue;
    people.add(row.employeeId);
    days += inMonth;
  }
  return { people: people.size, days };
}

/** The calendar tab — the design's "Upcoming leave" screen. One controls
 *  card (month nav pill, Timeline | Monthly Grid toggle, type filter pills,
 *  search) over the active view, with the Monthly Pulse, Upcoming Holidays
 *  and Leave Breakdown cards riding the rail. The month is URL state; the
 *  view and filters are component state, reset by the page's month remount. */
export function LeaveCalendarTab({
  month,
  page,
  upcoming,
  upcomingHasMore,
  holidays,
  weeklyOffDefaults = null,
}: {
  month: string;
  page: Page<LeaveRow>;
  upcoming: LeaveRow[];
  upcomingHasMore: boolean;
  holidays: HolidayRow[];
  weeklyOffDefaults?: WeeklyOffDefault[] | null;
}) {
  const today = localIsoToday();
  const dayTitleId = useId();
  const dayDescriptionId = useId();
  const [view, setView] = useState<CalendarView>("grid");
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [openCount, setOpenCount] = useState(0);

  const typeGroups = buildTypeGroups(page.data);
  const normalizedQuery = query.trim().toLowerCase();
  const matches = (row: LeaveRow) =>
    (typeFilter === null || row.leaveTypeId === typeFilter) &&
    (normalizedQuery === "" ||
      `${row.employeeName ?? ""} ${row.employeeCode ?? ""}`
        .toLowerCase()
        .includes(normalizedQuery));

  const filteredRows = page.data.filter(matches);
  const byDate = groupApprovedByDate(filteredRows, weeklyOffDefaults, holidays);
  const allScopeHolidays = holidays.filter(
    (holiday) => holiday.scope === undefined || holiday.scope === null || holiday.scope === "all",
  );
  const holidayNames = new Map(allScopeHolidays.map((holiday) => [holiday.date, holiday.name]));
  const groups = groupUpcoming(upcoming.filter(matches), today);

  const pulse = pulseOf(page.data, month, weeklyOffDefaults, holidays);

  const holidaysNext = holidays
    .filter((holiday) => holiday.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, HOLIDAYS_SHOWN);
  const holidayYear = holidaysNext[0]?.date.slice(0, 4) ?? today.slice(0, 4);

  const hasActiveFilters = typeFilter !== null || normalizedQuery !== "";
  const timelineTotal = groups.thisWeek.length + groups.nextWeek.length + groups.later.length;
  const hasVisibleMatches = view === "grid" ? filteredRows.length > 0 : timelineTotal > 0;
  const clearFilters = (
    <button
      type="button"
      className={styles.clearFilters}
      onClick={() => {
        setTypeFilter(null);
        setQuery("");
      }}
    >
      Clear filters
    </button>
  );

  const openDayModal = (date: string) => {
    setOpenDay(date);
    setOpenCount((count) => count + 1);
    dialogRef.current?.showModal();
  };

  return (
    <div className={styles.layout}>
      <div className={styles.main}>
        <div className={styles.controls}>
          <div className={styles.controlsTop}>
            <div className={styles.navPill}>
              <Link
                className={styles.navStep}
                to={leaveCalendarUrl(shiftMonth(month, -1))}
                aria-label={`Previous month, ${monthLabel(shiftMonth(month, -1))}`}
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </Link>
              <h2 className={styles.monthLabel}>{monthLabel(month)}</h2>
              <Link
                className={styles.navStep}
                to={leaveCalendarUrl(shiftMonth(month, 1))}
                aria-label={`Next month, ${monthLabel(shiftMonth(month, 1))}`}
              >
                <ChevronRight size={14} aria-hidden="true" />
              </Link>
              <Link className={styles.thisMonth} to={leaveCalendarUrl("")}>
                <span className={styles.thisMonthDot} aria-hidden="true" />
                This Month
              </Link>
            </div>
            <div className={styles.toggle} role="group" aria-label="Calendar view">
              <button
                type="button"
                className={styles.toggleBtn}
                aria-pressed={view === "timeline"}
                onClick={() => setView("timeline")}
              >
                <CalendarRange size={14} aria-hidden="true" />
                Timeline
              </button>
              <button
                type="button"
                className={styles.toggleBtn}
                aria-pressed={view === "grid"}
                onClick={() => setView("grid")}
              >
                <CalendarDays size={14} aria-hidden="true" />
                Monthly Grid
              </button>
            </div>
          </div>
          <div className={styles.controlsBottom}>
            <div className={styles.filterPills} role="group" aria-label="Filter by leave type">
              <button
                type="button"
                className={typeFilter === null ? styles.filterActive : styles.filter}
                aria-pressed={typeFilter === null}
                onClick={() => setTypeFilter(null)}
              >
                All Leaves
              </button>
              {typeGroups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  className={typeFilter === group.id ? styles.filterActive : styles.filter}
                  data-code={group.code}
                  aria-pressed={typeFilter === group.id}
                  onClick={() => setTypeFilter(group.id)}
                >
                  <span className={styles.filterDot} aria-hidden="true" />
                  {typeShort(group.name)}
                </button>
              ))}
            </div>
            <div className={styles.searchWrap}>
              <Search size={13} className={styles.searchGlyph} aria-hidden="true" />
              <input
                type="search"
                className={styles.search}
                placeholder="Search team member…"
                aria-label="Search team member"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            {hasActiveFilters && hasVisibleMatches ? clearFilters : null}
          </div>
        </div>
        <SectionCard
          title="Who is away"
          meta="Approved leave only — pending requests live on the Requests tab."
          headingLevel={2}
        >
          {view === "grid" ? (
            page.data.length === 0 ? (
              <EmptyState
                art="setup"
                headingLevel={3}
                title="No approved leave overlaps this month."
                description="Approved time off appears here as your team books leave."
              />
            ) : filteredRows.length === 0 ? (
              <EmptyState
                art="setup"
                headingLevel={3}
                title="No approved leave matches the filters."
                description="Clear the filters to see the whole month."
                action={clearFilters}
              />
            ) : (
              <LeaveCalendarGrid
                month={month}
                byDate={byDate}
                holidayNames={holidayNames}
                weeklyOffDefaults={weeklyOffDefaults}
                holidays={holidays}
                today={today}
                openDay={openDayModal}
              />
            )
          ) : upcoming.length === 0 ? (
            <EmptyState
              art="setup"
              headingLevel={3}
              title="Nothing scheduled in the upcoming window."
              description="Approved time off appears here as your team books leave."
            />
          ) : groups.thisWeek.length + groups.nextWeek.length + groups.later.length === 0 ? (
            <EmptyState
              art="setup"
              headingLevel={3}
              title="No upcoming leave matches the filters."
              description="Clear the filters to see the whole window."
              action={clearFilters}
            />
          ) : (
            <LeaveTimeline
              groups={groups}
              today={today}
              weeklyOffDefaults={weeklyOffDefaults}
              holidays={holidays}
            />
          )}
          {view === "timeline" && upcomingHasMore ? (
            <p className={styles.hasMore} role="status">
              More approvals exist than fit the upcoming window — use Requests for the full list.
            </p>
          ) : null}
          {page.hasMore ? (
            <p className={styles.hasMore} role="status">
              More requests exist than fit here — use Requests for the full list.
            </p>
          ) : null}
        </SectionCard>
      </div>
      <div className={styles.rail}>
        <SectionCard title="Monthly Pulse" meta={monthLabel(month)} headingLevel={2}>
          <div className={styles.pulseTiles}>
            <div className={styles.pulseTile}>
              <span className={styles.pulseNumber}>{pulse.people}</span>
              <span className={styles.pulseText}>Team on leave</span>
            </div>
            <div className={styles.pulseTile}>
              <span className={styles.pulseNumber}>{pulse.days}</span>
              <span className={styles.pulseText}>Total days out</span>
            </div>
          </div>
          <p className={styles.railNote}>
            {page.hasMore
              ? "First 50 approvals only — use Requests for the full month; filters above narrow the grid and timeline."
              : "Whole month — the filters above narrow the grid and timeline only."}
          </p>
        </SectionCard>
        <SectionCard
          title="Upcoming Holidays"
          headingLevel={2}
          meta={holidaysNext.length > 0 ? `${holidaysNext.length} Upcoming` : undefined}
          footer={
            <Link className={styles.holidaysLink} to={HOLIDAYS_PATH}>
              View {holidayYear} Holiday Calendar →
            </Link>
          }
        >
          {holidaysNext.length === 0 ? (
            <p className={styles.empty}>No holidays ahead this year.</p>
          ) : (
            <ul className={styles.holidays}>
              {holidaysNext.map((holiday) => (
                <li key={holiday.id} className={styles.holidayRow}>
                  <span className={styles.dateTile} aria-hidden="true">
                    <span className={styles.dateTileMonth}>
                      {monthDay(holiday.date).split(" ")[0]}
                    </span>
                    <span className={styles.dateTileDay}>{Number(holiday.date.slice(8, 10))}</span>
                  </span>
                  <span className={styles.holidayBody}>
                    <span className={styles.holidayName}>{holiday.name}</span>
                    <span className={styles.holidayMeta}>
                      {weekdayName(holiday.date)} · Single Day ·{" "}
                      {holiday.scope === "offices" ? "Selected offices" : "All Offices"}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <LeaveBreakdownCard
          month={month}
          rows={page.data}
          weeklyOffDefaults={weeklyOffDefaults}
          holidays={holidays}
          truncated={page.hasMore}
        />
      </div>
      <dialog
        ref={dialogRef}
        className={`${dialogStyles.dialog} ${styles.dayDialog}`}
        aria-labelledby={openDay !== null ? dayTitleId : undefined}
        aria-describedby={openDay !== null ? dayDescriptionId : undefined}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current?.close();
        }}
      >
        {openDay !== null ? (
          <LeaveDayModal
            key={openCount}
            date={openDay}
            byDate={byDate}
            today={today}
            weeklyOffDefaults={weeklyOffDefaults}
            holidays={holidays}
            titleId={dayTitleId}
            descriptionId={dayDescriptionId}
            close={() => dialogRef.current?.close()}
          />
        ) : null}
      </dialog>
    </div>
  );
}
