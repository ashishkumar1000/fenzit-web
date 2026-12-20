import { Link, useLoaderData, useLocation, useNavigation, useRevalidator } from "react-router";
// Focus handoff after a successful retry is UI lifecycle only; no data is
// read or synced here — the router loader still owns every read.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- UI focus lifecycle only
import { useEffect, useRef } from "react";
import { RefreshCw } from "lucide-react";
import type { adminPayrollLoader } from "../features/admin/payrollLoaders";
import { PageHeader } from "../features/admin/components/PageHeader";
import { RegionTableSkeleton } from "../features/admin/components/RegionSkeleton";
import { Tabs } from "../features/admin/components/Tabs";
import { SkeletonSlot } from "../components/ui/Skeleton";
import { HeadingWithRole } from "../features/admin/components/HeadingWithRole";
import { ComponentsPanel } from "../features/admin/components/payroll/ComponentsPanel";
import { StructuresPanel } from "../features/admin/components/payroll/StructuresPanel";
import { DeductionSections } from "../features/admin/components/payroll/DeductionSections";
import { RunsPanel } from "../features/admin/components/payroll/RunsPanel";
import { ExtrasPanel } from "../features/admin/components/payroll/ExtrasPanel";
import { RevisionsPanel } from "../features/admin/components/payroll/RevisionsPanel";
import { AuditPanel } from "../features/admin/components/payroll/AuditPanel";
import { PayrollUnavailableArt } from "../features/admin/components/PayrollUnavailableArt";
import { Button } from "../components/ui/Button";
import styles from "./AdminPayrollPage.module.css";

/**
 * The payroll page: seven tabs, one per concern — the jobs page's idiom, where
 * the URL's `?tab=` picks the section and the loader fetches only what the
 * section shows. Components/Structures/Deductions configure payroll (the
 * Deductions tab now holds the statutory PF/ESI cards and the company's own
 * heads); Runs and History are its day-two record. The old Salary Calendar
 * tab is gone (28-5). The retired Government Rules tab is an alias of
 * Deductions, so old links still land on the right screen.
 */

const TAB_LIST = [
  { value: "components", label: "Components" },
  { value: "structures", label: "Structure" },
  { value: "revisions", label: "Revisions" },
  { value: "deductions", label: "Deductions" },
  { value: "runs", label: "Runs" },
  { value: "extras", label: "Extra Payments" },
  { value: "audit", label: "History" },
];

export function AdminPayrollPage() {
  const data = useLoaderData<typeof adminPayrollLoader>();
  const location = useLocation();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const retrying = revalidator.state !== "idle";
  // A retry that succeeds replaces this card with the page; the clicked
  // button vanishes, so focus must land on the page heading instead of
  // falling back to <body>.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const wasFailed = useRef(data.state === "failed");
  useEffect(() => {
    if (wasFailed.current && data.state !== "failed") headingRef.current?.focus();
    wasFailed.current = data.state === "failed";
  }, [data.state]);
  // The panel region's load: every address change on this page (tab, month)
  // is a genuine refetch — while it persists past the delay the panel below
  // the tab strip stands in. A different page's navigation is the shell's
  // skeleton; a same-address revalidation (a run's action, a lock) keeps
  // the panel — its own busy states carry that.
  const regionPending =
    navigation.state === "loading" &&
    navigation.location?.pathname === location.pathname &&
    navigation.location?.search !== location.search;
  const pendingTab = regionPending
    ? new URLSearchParams(navigation.location?.search).get("tab")
    : null;

  if (data.state === "failed") {
    return (
      <div className={styles.card}>
        <div className={styles.failedLayout}>
          <div className={styles.failedArt}>
            <PayrollUnavailableArt />
          </div>
          <div className={styles.failedBody}>
            <h1 className={styles.heading}>Salary</h1>
            <p className={styles.failed} role="alert">
              This page could not load.
            </p>
            <Button onClick={() => revalidator.revalidate()} disabled={retrying}>
              {retrying ? (
                "Trying…"
              ) : (
                <>
                  <RefreshCw size={16} aria-hidden="true" />
                  Try again
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <PageHeader>
        <TopBar />
        <header className={styles.pageHead}>
          <div>
            <HeadingWithRole
              headingClassName={styles.heading}
              isOwner={data.isOwner}
              headingRef={headingRef}
              tabIndex={-1}
            >
              Salary
            </HeadingWithRole>
            <p className={styles.lede}>
              Set up how employee salaries are calculated and paid. Manage salary details,
              deductions and extra payments from here.
            </p>
          </div>
        </header>
      </PageHeader>
      <Tabs
        basePath="/admin/company/payroll"
        tabs={TAB_LIST}
        current={
          pendingTab !== null && TAB_LIST.some((tab) => tab.value === pendingTab)
            ? pendingTab
            : data.tab
        }
      />
      <SkeletonSlot show={regionPending} skeleton={<RegionTableSkeleton rows={6} />}>
        {data.tab === "components" ? <ComponentsPanel components={data.components} /> : null}
        {data.tab === "structures" ? (
          <StructuresPanel
            members={data.members}
            employee={data.employee}
            structures={data.structures}
            components={data.components}
            settings={data.settings}
          />
        ) : null}
        {data.tab === "revisions" ? (
          <RevisionsPanel month={data.month} salaryMonth={data.salaryMonth} report={data.report} />
        ) : null}
        {data.tab === "deductions" ? (
          <DeductionSections
            month={data.salaryMonth}
            monthKnown={data.salaryMonthKnown}
            overrideAllowed={data.overrideAllowed}
            overrides={data.overrides}
            heads={data.heads}
            members={data.members}
            pfRows={data.pfRows}
            pfExclusions={data.pfExclusions}
            esiConfig={data.esiConfig}
            esiExclusions={data.esiExclusions}
          />
        ) : null}
        {data.tab === "runs" ? (
          <RunsPanel
            month={data.month}
            salaryMonth={data.salaryMonth}
            viewingOther={data.viewingOther}
            isOwner={data.isOwner}
            monthStatus={data.monthStatus}
            run={data.run}
            runStale={data.runStale}
            history={data.history}
            lock={data.lock}
            members={data.members}
            overrides={data.overrides}
          />
        ) : null}
        {data.tab === "extras" ? <ExtrasPanel data={data} /> : null}
        {data.tab === "audit" ? <AuditPanel entries={data.entries} members={data.members} /> : null}
      </SkeletonSlot>
    </>
  );
}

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
          Salary
        </span>
      </nav>
    </div>
  );
}
