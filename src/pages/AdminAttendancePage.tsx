import { Link, useLoaderData, useLocation, useNavigation, useRevalidator } from "react-router";
import type {
  adminAttendanceLoader,
  AttendanceData,
  AttendanceFilters,
} from "../features/admin/adminBrowseLoaders";
import { readAttendanceFilters } from "../features/admin/adminBrowseLoaders";
import { ATTENDANCE_PATH, ATTENDANCE_NO_OFFICE } from "../features/admin/attendanceUrl";
import {
  RegionFormSkeleton,
  RegionTableSkeleton,
  RegionTilesSkeleton,
} from "../features/admin/components/RegionSkeleton";
import { PageHeader } from "../features/admin/components/PageHeader";
import { SectionCard } from "../features/admin/components/SectionCard";
import { Tabs } from "../features/admin/components/Tabs";
import { SkeletonSlot } from "../components/ui/Skeleton";
import { LinkButton } from "../components/ui/LinkButton";
import { fmtDay } from "../features/admin/format";
import { ReportExportCard } from "../features/admin/ReportExportCard";
import { ConsoleTiles, type ConsoleTile } from "../features/admin/components/ConsoleTiles";
import { ExportAttendanceButton } from "../features/admin/components/AttendanceExport";
import {
  AttendanceChips,
  ClearAllButton,
  OfficeDropdown,
  SortDropdown,
} from "../features/admin/components/AttendanceFilterBar";
import { Pager, RowsPerPage } from "../features/admin/components/AttendancePager";
import { Avatar } from "../features/admin/components/Avatar";
import { TableScroll } from "../features/admin/components/Table";
import { ApprovalTagIcon, BellIcon, UserCheckIcon, UsersIcon } from "../components/ui/consoleIcons";
import { HeadingWithRole } from "../features/admin/components/HeadingWithRole";
import { useIsOwner } from "../features/admin/useIsOwner";
import { EmptyState } from "../features/admin/components/EmptyState";
import { LoadFailed } from "../features/admin/components/LoadFailed";
import { SectionUnavailableArt } from "../features/admin/components/SectionUnavailableArt";
import { EMPLOYEES_PATH } from "../features/admin/employeeImport/employeeTabs";
import styles from "./AdminAttendancePage.module.css";

const ATTENDANCE_TABS = [
  { value: "month", label: "This month" },
  { value: "report", label: "Report" },
];

/** The attendance page, one tab per panel: the running month's tallies for
 *  every employee — chips, office filter, sort and pager all in the browser
 *  (the roster arrives whole and the monthly endpoint is expensive) — and
 *  the attendance report PDF, which already scopes offices and keeps its own
 *  history. Only the active tab's data is fetched — a tab change is
 *  navigation (`?tab=`), a filter change is an address the route's
 *  shouldRevalidate serves without a refetch. */
export function AdminAttendancePage() {
  const data = useLoaderData<typeof adminAttendanceLoader>();
  const revalidator = useRevalidator();
  const isOwner = useIsOwner();
  // The month table's filters are read from the address on every render, not
  // from loader data — a filter navigation revalidates nothing, so this is
  // what keeps the table honest with the URL.
  const location = useLocation();
  const filters = readAttendanceFilters(new URLSearchParams(location.search));
  const navigation = useNavigation();
  // The roster region's load: the route refetches only on a tab change (the
  // filters are client-side and served without a refetch), so only a tab
  // change moves the region — the roster's tiles and table stand in while
  // the load persists past the delay, and the report tab's card when the
  // report is what's loading. Same-address revalidations keep the region.
  const regionPending =
    navigation.state === "loading" &&
    navigation.location?.pathname === location.pathname &&
    navigation.location?.search !== location.search;
  const pendingTab = regionPending
    ? new URLSearchParams(navigation.location?.search ?? "").get("tab") === "report"
      ? "report"
      : "month"
    : null;

  if (data.state === "failed") {
    return (
      <>
        <TopBar />
        <div className={styles.stack}>
          <Tabs
            basePath={ATTENDANCE_PATH}
            tabs={ATTENDANCE_TABS}
            current={data.tab}
            preserveSearch
          />
          <SectionCard title="Attendance" headingLevel={2}>
            <LoadFailed art={<SectionUnavailableArt />} retryLabel="Try again">
              This page could not load.
            </LoadFailed>
          </SectionCard>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader>
        <TopBar />
        <header className={styles.pageHead}>
          <div>
            <HeadingWithRole headingClassName={styles.heading} isOwner={isOwner}>
              {data.selfName === null ? "Hello" : `Hello, ${data.selfName}`}
            </HeadingWithRole>
            <p className={styles.lede}>
              See who worked, who came late and who was absent at each office, along with monthly
              reports.
            </p>
          </div>
          <div className={styles.pageActions}>
            {data.state === "ok" && data.tab === "month" ? (
              <ExportAttendanceButton rows={data.rows} />
            ) : null}
          </div>
        </header>
      </PageHeader>
      <Tabs
        basePath={ATTENDANCE_PATH}
        tabs={ATTENDANCE_TABS}
        current={pendingTab ?? data.tab}
        preserveSearch
      />
      <p className={styles.srOnly} role="status" aria-live="polite">
        {regionPending ? "Loading attendance…" : ""}
      </p>
      <SkeletonSlot
        show={regionPending}
        className={styles.stack}
        skeleton={
          <>
            {pendingTab === "report" ? (
              // The report tab is a form (from/to dates + the generate button)
              // with the history beneath — a form-shaped card, not a table.
              <RegionFormSkeleton fields={3} />
            ) : (
              <>
                <RegionTilesSkeleton />
                <RegionTableSkeleton rows={8} columns={[2.4, 1.4, 1, 1, 1, 1, 1]} />
              </>
            )}
          </>
        }
      >
        {data.state === "ok" && data.tab === "month" ? (
          <MonthPanel data={data} filters={filters} />
        ) : null}
        {data.state === "ok" && data.tab === "report" ? (
          <SectionCard title="Attendance report" headingLevel={2}>
            <ReportExportCard
              reportType="attendance_report"
              history={data.history}
              offices={data.offices}
              attendanceEmployees={data.employees}
              onRetryHistory={() => revalidator.revalidate()}
            />
          </SectionCard>
        ) : null}
      </SkeletonSlot>
    </>
  );
}

/** The month tab: the four tally tiles, the filter strip and the paged
 *  table. Everything derives from the one roster the loader fetched. */
function MonthPanel({
  data,
  filters,
}: {
  data: Extract<AttendanceData, { state: "ok"; tab: "month" }>;
  filters: AttendanceFilters;
}) {
  const rows = data.rows;
  // The tiles' whole-roster sums — they do not move as the filters change.
  const totals = rows.reduce(
    (acc, e) => ({
      worked: acc.worked + e.summary.daysWorked,
      half: acc.half + e.summary.halfDays,
      late: acc.late + e.summary.lateCount,
      leave: acc.leave + e.summary.leave,
      absent: acc.absent + e.summary.absent,
    }),
    { worked: 0, half: 0, late: 0, leave: 0, absent: 0 },
  );

  const tiles: ConsoleTile[] = [
    {
      label: "Worked days",
      value: totals.worked,
      icon: UserCheckIcon,
      tone: "done",
      sub: "Days worked across everyone this month",
    },
    {
      label: "Half days & late",
      value: totals.half + totals.late,
      icon: BellIcon,
      tone: "scheduled",
      sub: `${totals.half} half days · ${totals.late} late arrivals`,
    },
    {
      label: "On approved leave",
      value: totals.leave,
      icon: ApprovalTagIcon,
      tone: "violet",
      sub: "Days covered by approved leave",
    },
    {
      label: "Absent graded",
      value: totals.absent,
      icon: UsersIcon,
      tone: "primary",
      sub: "Graded absent days this month",
    },
  ];

  // The office name as the filter sees it: trimmed, and blank after trimming
  // means no office. The table keeps displaying the raw string; the filter
  // compares normalized, so a padded or empty officeName still behaves.
  const officeOf = (e: { officeName: string | null }): string | null => {
    const name = e.officeName?.trim();
    return name ? name : null;
  };
  // The offices the roster actually names, alphabetically — the filter's
  // option set. Employees with no office filter under "No office".
  const offices = Array.from(
    new Set(rows.map(officeOf).filter((name): name is string => name !== null)),
  ).sort((a, b) => a.localeCompare(b));

  // ── The chips' whole-roster counts ──────────────────────────────────────
  const counts = {
    all: rows.length,
    present: rows.filter((e) => e.summary.daysWorked > 0).length,
    late: rows.filter((e) => e.summary.lateCount > 0).length,
    absent: rows.filter((e) => e.summary.absent > 0).length,
  };

  // ── Filter, sort, page — the browser's work ─────────────────────────────
  const filtered = rows.filter((e) => {
    if (filters.chip === "present" && e.summary.daysWorked === 0) return false;
    if (filters.chip === "late" && e.summary.lateCount === 0) return false;
    if (filters.chip === "absent" && e.summary.absent === 0) return false;
    if (filters.office === ATTENDANCE_NO_OFFICE && officeOf(e) !== null) return false;
    if (
      filters.office !== "" &&
      filters.office !== ATTENDANCE_NO_OFFICE &&
      officeOf(e) !== filters.office
    ) {
      return false;
    }
    return true;
  });
  const sorted = [...filtered].sort((a, b) => {
    if (filters.sort === "az") return a.employeeName.localeCompare(b.employeeName);
    // Most absent first, late arrivals breaking the tie, then the name.
    if (b.summary.absent !== a.summary.absent) return b.summary.absent - a.summary.absent;
    if (b.summary.lateCount !== a.summary.lateCount)
      return b.summary.lateCount - a.summary.lateCount;
    return a.employeeName.localeCompare(b.employeeName);
  });
  const pages = Math.max(1, Math.ceil(sorted.length / filters.pageSize));
  const page = Math.min(filters.page, pages);
  const pageRows = sorted.slice((page - 1) * filters.pageSize, page * filters.pageSize);
  const from = sorted.length === 0 ? 0 : (page - 1) * filters.pageSize + 1;
  const to = Math.min(page * filters.pageSize, sorted.length);

  return (
    <>
      <ConsoleTiles tiles={tiles} />
      <SectionCard
        title="Attendance this month"
        meta={`${fmtDay(data.from)} – ${fmtDay(data.to)}`}
        headingLevel={2}
      >
        <div className={styles.filterBar}>
          <AttendanceChips filters={filters} counts={counts} />
          <div className={styles.filterControls}>
            <ClearAllButton filters={filters} />
            <OfficeDropdown filters={filters} offices={offices} />
            <SortDropdown filters={filters} />
          </div>
        </div>
        {sorted.length === 0 ? (
          <EmptyState
            headingLevel={3}
            title={rows.length === 0 ? "Attendance starts here" : "Nothing matched"}
            description={
              rows.length === 0
                ? data.headcount === 0
                  ? "No employees added yet. Invite your first employee and their attendance will be tracked here."
                  : data.headcount === null
                    ? "No attendance tracked yet. Attendance appears here once employees are enrolled and check in."
                    : "No attendance tracked yet. Your team is here, but nobody is enrolled for attendance — set it up for an employee and this month's tallies will appear here."
                : "No employees match these filters. Try changing them or clearing them."
            }
            action={
              rows.length === 0 && data.headcount === 0 ? (
                <LinkButton to={EMPLOYEES_PATH} variant="primary">
                  Invite your first employee
                </LinkButton>
              ) : undefined
            }
          />
        ) : (
          <TableScroll label="Attendance table" className={styles.tableWrap}>
            <table className={styles.table} aria-label="Attendance table">
              <thead>
                <tr>
                  <th scope="col">Employee</th>
                  <th scope="col">Office</th>
                  <th scope="col">Worked</th>
                  <th scope="col">Half days</th>
                  <th scope="col">Late</th>
                  <th scope="col">Leave</th>
                  <th scope="col">Absent</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((e) => (
                  <tr key={e.employeeId}>
                    <td>
                      <div className={styles.employeeCell}>
                        <Avatar name={e.employeeName} imageUrl={e.avatarUrl ?? null} />
                        {/* The name opens the employee's profile — the same
                            link-blue affordance the jobs table wears
                            (owner request, 2026-11-28). */}
                        <Link
                          to={`/admin/company/employees/${e.employeeId}`}
                          className={styles.employeeLink}
                          title="Open the employee's profile"
                        >
                          <span className={styles.employeeName}>{e.employeeName}</span>
                        </Link>
                      </div>
                    </td>
                    <td className={styles.quiet}>{officeOf(e) ?? "—"}</td>
                    <td className={styles.worked}>{e.summary.daysWorked}</td>
                    <td className={styles.quiet}>{e.summary.halfDays}</td>
                    <td className={e.summary.lateCount > 0 ? styles.late : styles.quiet}>
                      {e.summary.lateCount}
                    </td>
                    <td className={styles.quiet}>{e.summary.leave}</td>
                    <td className={e.summary.absent > 0 ? styles.absent : styles.quiet}>
                      {e.summary.absent}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
        {sorted.length > 0 ? (
          <footer className={styles.tableFooter}>
            <p className={styles.showing}>
              Showing {from}–{to} of {sorted.length}{" "}
              {sorted.length === 1 ? "employee" : "employees"}
            </p>
            <RowsPerPage filters={filters} />
            <Pager filters={filters} page={page} pages={pages} />
          </footer>
        ) : rows.length > 0 ? (
          <footer className={styles.tableFooter}>
            <RowsPerPage filters={filters} />
            <Pager filters={filters} page={page} pages={pages} />
          </footer>
        ) : null}
      </SectionCard>
    </>
  );
}

/** The page's top bar: the breadcrumb. The export action lives in the
 *  greeting block; the report is the Report tab's card. */
function TopBar() {
  return (
    <div className={styles.topBar}>
      <nav className={styles.crumbs} aria-label="Breadcrumb">
        <Link to="/admin" className={styles.crumbRoot}>
          Console
        </Link>
        <span className={styles.crumbSep} aria-hidden="true">
          ›
        </span>
        <span className={styles.crumbHere} aria-current="page">
          Attendance
        </span>
      </nav>
    </div>
  );
}
