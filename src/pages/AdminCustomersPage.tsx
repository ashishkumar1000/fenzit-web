import { Link, useLoaderData, useLocation, useNavigation } from "react-router";
import type { ReactNode } from "react";
import type { adminCustomersLoader } from "../features/admin/adminBrowseLoaders";
import { BulkImportPanel } from "../features/admin/bulkImport/BulkImportPanel";
import { PageHeader } from "../features/admin/components/PageHeader";
import { Tabs } from "../features/admin/components/Tabs";
import { CUSTOMERS_PATH } from "../features/admin/customersUrl";
import { ConsoleTiles, type ConsoleTile } from "../features/admin/components/ConsoleTiles";
import { CustomersTable } from "../features/admin/components/CustomersTable";
import { TableSkeleton } from "../features/admin/components/Table";
import { AddCustomerControl } from "../features/admin/components/AddCustomerDialog";
import { ExportCustomersButton } from "../features/admin/components/CustomersExport";
import {
  BucketChips,
  ClearAllButton,
  SearchBox,
  FilterDropdown,
} from "../features/admin/components/CustomersFilterBar";
import { Pager, RowsPerPage } from "../features/admin/components/CustomersPager";
import { CUSTOMER_SORT_WORDS } from "../features/admin/customersLabels";
import { UserCheckIcon, UserIcon, UsersIcon, ZapIcon } from "../components/ui/consoleIcons";
import { RolePill } from "../features/admin/components/RolePill";
import { useIsOwner } from "../features/admin/useIsOwner";
import styles from "./AdminCustomersPage.module.css";
import { LoadFailed } from "../features/admin/components/LoadFailed";
import { SectionUnavailableArt } from "../features/admin/components/SectionUnavailableArt";
import { EmptyState } from "../features/admin/components/EmptyState";

/** The page's two sections, one tab each — the same pattern as the Jobs page:
 *  a tab change is navigation (`?tab=`), and the loader fetches only the
 *  active tab's data. */
const TABS = [
  { value: "customers", label: "All Customers" },
  { value: "import", label: "Bulk Import" },
];

/** The list tab's greeting line; the import tab passes its own. */
const LIST_LEDE =
  "Manage all your customers, their phone numbers, addresses and booked jobs in one place.";

/**
 * The customers page in the console's new design: a top bar (breadcrumb), the
 * greeting block with its actions, the four console tiles, then the customers
 * card — bucket chips, search and sort dropdown, the paged table, and the
 * pager with rows-per-page and go-to. Every filter state is the URL's; the
 * loader asks /customers/page for exactly that view.
 *
 * Bulk Import is the page's second tab: the shipped panel, given the owner's
 * own company, with no tiles and no add/export actions of its own.
 */

export function AdminCustomersPage() {
  const data = useLoaderData<typeof adminCustomersLoader>();
  const navigation = useNavigation();
  const location = useLocation();

  if (data.state === "failed") {
    return (
      <>
        <TopBar />
        <Tabs basePath={CUSTOMERS_PATH} tabs={TABS} current={data.tab} preserveSearch />
        <div className={styles.card}>
          <LoadFailed art={<SectionUnavailableArt />}>
            We could not load the customer list.
          </LoadFailed>
        </div>
      </>
    );
  }

  if (data.tab === "import") {
    return (
      <>
        <TopBar />
        <PageHead selfName={data.selfName} lede="Upload your customer list from a spreadsheet." />
        <Tabs basePath={CUSTOMERS_PATH} tabs={TABS} current={data.tab} preserveSearch />
        <div className={styles.cardSlot}>
          {/* The panel's card title is an <h3>; this keeps the page's outline
              descending (h1 → h2 → h3) without a second visible heading. */}
          <h2 className={styles.visuallyHidden}>Bulk import</h2>
          <BulkImportPanel companyId={data.companyId} countries={data.countries} />
        </div>
      </>
    );
  }

  const { result, filters, countries, selfName } = data;
  const from = (result.page - 1) * result.pageSize + 1;
  const to = Math.min(result.page * result.pageSize, result.total);
  const busy = navigation.state !== "idle";
  // This page's own reload (a filter or page changed — the address's search
  // moved while the pathname stayed) — the table's rows are about to be
  // replaced, so the skeleton stands in. Navigating to another page is the
  // shell's skeleton; a same-address revalidation keeps the current rows on
  // screen (the "— Updating…" cue carries).
  const navigating =
    navigation.state === "loading" &&
    navigation.location?.pathname === location.pathname &&
    navigation.location?.search !== location.search;

  const tiles: ConsoleTile[] = [
    {
      label: "Total Customers",
      value: result.stats.total,
      icon: UsersIcon,
      tone: "primary",
      sub: "All customers in your company.",
    },
    {
      label: "New Customers",
      value: result.stats.new,
      icon: ZapIcon,
      tone: "scheduled",
      pill: { label: "No jobs yet", tone: "scheduled" },
      sub: "Waiting for their first job",
    },
    {
      label: "One Job",
      value: result.stats.single,
      icon: UserIcon,
      tone: "done",
      sub: "Customers who have booked only one job.",
    },
    {
      label: "Repeat Customers",
      value: result.stats.repeat,
      icon: UserCheckIcon,
      tone: "violet",
      pill: { label: "2+ jobs", tone: "violet" },
      sub: "Customers who have booked more than one job. Customers with 10 or more jobs get a VIP tag.",
    },
  ];

  return (
    <>
      <PageHeader>
        <TopBar />
        <PageHead
          selfName={selfName}
          actions={
            <>
              <AddCustomerControl countries={countries} />
              <ExportCustomersButton />
            </>
          }
        />
      </PageHeader>
      <Tabs basePath={CUSTOMERS_PATH} tabs={TABS} current={data.tab} preserveSearch />
      <ConsoleTiles tiles={tiles} />
      <div className={styles.card}>
        <div className={styles.filterBar}>
          <BucketChips filters={filters} counts={result.stats} />
          <div className={styles.filterControls}>
            <ClearAllButton filters={filters} />
            <SearchBox filters={filters} />
            <FilterDropdown
              label="Sort By"
              field="sort"
              value={filters.sort}
              valueLabel={CUSTOMER_SORT_WORDS[filters.sort]}
              defaultValue="created_new"
              showSearch={false}
              options={[
                { value: "created_new", text: "Newest Added" },
                { value: "created_old", text: "Oldest Added" },
                { value: "name_az", text: "Name (A to Z)" },
                { value: "name_za", text: "Name (Z to A)" },
                { value: "recent_activity", text: "Recently Active" },
              ]}
              filters={filters}
            />
          </div>
        </div>
        {result.data.length === 0 ? (
          <>
            {/* `total` is the filtered count — a no-match search must not
                read "add your first customer" to a company that has
                customers; the tiles' whole-company count is the honest key
                (found in review 2026-11-25). */}
            <EmptyState
              title={
                result.stats.total === 0 ? "Your customer list starts here" : "Nothing matched"
              }
              description={
                result.stats.total === 0
                  ? "No customers added yet. Add your first customer, or create a job for someone. Their details will be saved automatically."
                  : "No customers found. Try changing your search or filters."
              }
            />
            {result.total > 0 ? (
              <footer className={styles.tableFooter}>
                <RowsPerPage filters={filters} />
                <Pager filters={filters} page={result.page} pages={result.pages} />
              </footer>
            ) : null}
          </>
        ) : navigating ? (
          <TableSkeleton rows={6} />
        ) : (
          <>
            <div className={styles.tableWrap}>
              <CustomersTable rows={result.data} sort={filters.sort} filters={filters} />
            </div>
            <footer className={styles.tableFooter}>
              <p className={styles.showing}>
                Showing {from} to {to} of {result.total}{" "}
                {result.total === 1 ? "customer" : "customers"}
                {busy ? " — Updating…" : ""}
              </p>
              <RowsPerPage filters={filters} />
              <Pager filters={filters} page={result.page} pages={result.pages} />
            </footer>
          </>
        )}
      </div>
    </>
  );
}

/** The greeting block, on both tabs: the owner's name and the Owner pill. The
 *  `lede` follows the tab, since each one is a different job. The list tab
 *  carries the page's two actions; the import tab passes none — it adds
 *  customers from a sheet, not one at a time, and has nothing to export. */
function PageHead({
  selfName,
  lede = LIST_LEDE,
  actions,
}: {
  selfName: string | null;
  lede?: string;
  actions?: ReactNode;
}) {
  const isOwner = useIsOwner();
  return (
    <header className={styles.pageHead}>
      <div>
        <h1 className={styles.heading}>
          {selfName === null ? "Hello" : `Hello, ${selfName}`}
          <RolePill role="company_admin" isOwner={isOwner} size="heading" />
        </h1>
        <p className={styles.lede}>{lede}</p>
      </div>
      {actions === undefined ? null : <div className={styles.pageActions}>{actions}</div>}
    </header>
  );
}

/** The page's top bar: the breadcrumb. The search lives in the filter strip;
 *  the add and export actions live in the greeting block. */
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
          Customers
        </span>
      </nav>
    </div>
  );
}
