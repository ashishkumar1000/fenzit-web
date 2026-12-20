import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useFetchers,
  useLoaderData,
  useLocation,
  useNavigate,
  useNavigation,
  useRevalidator,
  useRouteLoaderData,
  useSearchParams,
} from "react-router";
// The phone menu closes when the address changes. That is UI lifecycle tied
// to a navigation, not server data fetched in an effect — the router loader
// still owns every read.
// eslint-disable-next-line no-restricted-imports -- UI navigation/visibility sync only; no data fetched here
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CircleQuestionMark,
  Flag,
  LogOut,
  Menu as MenuIcon,
  Palmtree,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  RefreshCw,
  Settings,
  X,
} from "lucide-react";
import { useRevalidateOnReturn } from "../hooks/useRevalidateOnReturn";
import { SALES_PHONE_DISPLAY, SALES_PHONE_HREF } from "../config/contact";
import { CLIENT_ONLY_TITLES } from "../app/pageMeta";
import { Button } from "../components/ui/Button";
import { Container } from "../components/ui/Container";
import { FullPageLoader } from "../components/ui/FullPageLoader";
import { LoadingOverlay } from "../components/ui/LoadingOverlay";
import { SkeletonBlock, SkeletonSlot } from "../components/ui/Skeleton";
import { ToastHost } from "../components/ui/ToastHost";
import { legacyExpired, sectionGroupsFor, sectionsFor } from "../features/admin/adminLoader";
import { invalidateIdentityCache } from "../features/admin/identityCache";
import { SubscriptionExpiredBlock } from "../features/trial/SubscriptionExpiredBlock";
import { TrialRenewalReminder } from "../features/trial/TrialRenewalReminder";
import { TrialWelcomeDialog } from "../features/trial/TrialWelcomeDialog";
import {
  RegionDetailSkeleton,
  RegionRowsSkeleton,
  RegionTilesSkeleton,
} from "../features/admin/components/RegionSkeleton";
import { AccessCheckArt } from "../features/admin/components/AccessCheckArt";
import type { adminLoader, ConsoleRole } from "../features/admin/adminLoader";
import {
  ConsoleArt,
  GlyphAccount,
  GlyphArrow,
  GlyphAttendance,
  GlyphCompany,
  GlyphConfig,
  GlyphCustomers,
  GlyphDeletion,
  GlyphHolidays,
  GlyphInspect,
  GlyphJobs,
  GlyphMe,
  GlyphPayroll,
  GlyphShield,
} from "../features/admin/components/glyphs";
import logo from "../assets/brand/logo.png";
import logo2x from "../assets/brand/logo-2x.png";
import logo3x from "../assets/brand/logo-3x.png";
import { clearSession } from "../services/session";
import styles from "./AdminPage.module.css";

/** Shown while the access check runs on a direct visit to /admin: the
 *  full-page Pour loader centered on a light blurred pane (2026-11-26),
 *  instead of the plain text line it replaced. The loader's own
 *  role="status" announces the label politely, so the screen-reader
 *  contract of the old text is kept. */
export function AdminChecking() {
  return <FullPageLoader label="Checking your access…" />;
}

/** Reports uses the lucide flag icon, the same family as the mobile app. */
function GlyphReports({ size = 20 }: { size?: number }) {
  return <Flag size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Leave uses the lucide palm — time off, the same icon family. */
function GlyphLeave({ size = 20 }: { size?: number }) {
  return <Palmtree size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** Help & Support uses the lucide question circle, the same family. */
function GlyphHelp({ size = 20 }: { size?: number }) {
  return <CircleQuestionMark size={size} strokeWidth={1.75} aria-hidden="true" />;
}

/** The design's Settings row: a gear, shown disabled until the screen ships. */
function GlyphSettings({ size = 20 }: { size?: number }) {
  return <Settings size={size} strokeWidth={1.75} aria-hidden="true" />;
}

const GLYPHS: Record<string, (props: { size?: number }) => React.JSX.Element> = {
  "/admin/inspect": GlyphInspect,
  "/admin/account": GlyphAccount,
  "/admin/reports": GlyphReports,
  "/admin/deletion-requests": GlyphDeletion,
  "/admin/config": GlyphConfig,
  "/admin/company": GlyphCompany,
  "/admin/company/customers": GlyphCustomers,
  "/admin/company/employees": GlyphMe,
  "/admin/company/payroll": GlyphPayroll,
  "/admin/company/jobs": GlyphJobs,
  "/admin/company/holidays": GlyphHolidays,
  "/admin/company/holidays/schedule": GlyphHolidays,
  "/admin/company/leave": GlyphLeave,
  "/admin/company/attendance": GlyphAttendance,
  "/admin/me": GlyphMe,
  "/admin/help": GlyphHelp,
  "/admin/settings": GlyphSettings,
};

const ROLE_CAPTION: Record<ConsoleRole, string> = {
  staff: "Fenzit Staff",
  owner: "Company Owner",
  member: "Team Member",
};

/** The rail's expanded/collapsed choice, remembered between visits. */
const SIDEBAR_STATE_KEY = "fenzit.console.sidebar";

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STATE_KEY) === "collapsed";
  } catch {
    return false;
  }
}

/** The signed-in person's company, under the Fenzit mark: the logo they set in
 *  Settings → Profile, with the company name beside it. A failed presigned
 *  image falls back to initials rather than a broken-image glyph. */
function CompanyBrand({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  // Keyed by URL, not a latch: a new presigned link (or a re-upload) must
  // render even after an earlier one failed.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const showImage = logoUrl !== null && brokenUrl !== logoUrl;
  return (
    <div className={styles.workspace} title={name}>
      <span className={styles.workspaceLogo} aria-hidden="true">
        {showImage ? (
          <img
            src={logoUrl ?? ""}
            alt=""
            className={styles.workspaceImage}
            onError={() => setBrokenUrl(logoUrl)}
          />
        ) : (
          <span className={styles.workspaceInitials}>{initialsFor(name)}</span>
        )}
      </span>
      <span className={styles.workspaceName}>{name}</span>
    </div>
  );
}

function BrandMark() {
  return (
    <Link to="/" className={styles.brand} aria-label="Fenzit home">
      {/* Same brand glyph as the mobile app; the wordmark beside it names it. */}
      <img
        className={styles.mark}
        src={logo}
        srcSet={`${logo} 1x, ${logo2x} 2x, ${logo3x} 3x`}
        width={32}
        height={32}
        alt=""
      />
      <span className={styles.brandName}>Fenzit</span>
      {/* The design's plan pill — static brand copy until a plan concept
          exists to hang it on. */}
      <span className={styles.brandBadge}>PRO</span>
    </Link>
  );
}

/** The initials on the collapsed rail's avatar: the last two words of the
 *  name ("PQA Owner Ashok Rao" → "AR"), because the first words can be the
 *  company. One word gives its first letter. */
function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/);
  const picked = words.length > 1 ? words.slice(-2) : words;
  return picked.map((word) => word[0]?.toUpperCase() ?? "").join("");
}

function UserChip({
  name,
  role,
  avatarUrl,
}: {
  name: string | null;
  role?: ConsoleRole;
  avatarUrl?: string | null;
}) {
  // A missing name shows the role as the chip's first line — never a
  // "(no name)" placeholder.
  // A blank or whitespace-only name counts as missing.
  const label = name !== null && name.trim() !== "" ? name : null;
  const primary = label ?? (role !== undefined ? ROLE_CAPTION[role] : "Signed In");
  const initials = label === null ? null : initialsFor(label);
  // Same URL-keyed fallback: after a failed load, the NEXT photo still shows.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const showPhoto = avatarUrl !== undefined && avatarUrl !== null && brokenUrl !== avatarUrl;
  return (
    <span
      className={`${styles.chip}${showPhoto ? ` ${styles.chipWithPhoto}` : ""}`}
      title={role !== undefined ? `${primary} (${ROLE_CAPTION[role]})` : primary}
    >
      <span className={styles.chipGlyph} aria-hidden="true">
        {showPhoto ? (
          <img
            src={avatarUrl ?? ""}
            alt=""
            className={styles.chipAvatar}
            onError={() => setBrokenUrl(avatarUrl ?? null)}
          />
        ) : (
          <GlyphMe size={15} />
        )}
      </span>
      {!showPhoto && initials !== null ? (
        <span className={styles.chipInitials} aria-hidden="true">
          {initials}
        </span>
      ) : null}
      <span className={styles.chipText}>
        <span className={styles.chipName}>{primary}</span>
        {label !== null && role !== undefined ? (
          <span className={styles.chipRole}>{ROLE_CAPTION[role]}</span>
        ) : null}
      </span>
      <span className={styles.chipStatus} aria-hidden="true" />
    </span>
  );
}

function NavLinks({
  role,
  landing,
  pendingLeaves,
  collapsed,
}: {
  role: ConsoleRole;
  landing: boolean;
  pendingLeaves: number | null;
  collapsed: boolean;
}) {
  return (
    <nav id="console-nav" className={styles.nav} aria-label="Console Menu">
      {sectionGroupsFor(role).map((group, groupIndex) => (
        <div key={group.caption ?? `group-${groupIndex}`} className={styles.navGroup}>
          {group.caption !== null ? <p className={styles.navCaption}>{group.caption}</p> : null}
          {group.links.map((section, index) => {
            const Glyph = GLYPHS[section.to] ?? GlyphMe;
            // On the landing the first section reads as where you are — the index
            // below opens with it, so the sidebar says so too. Visual only: no
            // aria-current, because the URL is still /admin.
            const leadsLanding = landing && groupIndex === 0 && index === 0;
            // The Leave badge: the tenant's pending requests, the design's
            // count chip on the row. It names the count for AT too.
            const pendingBadge =
              section.to === "/admin/company/leave" && pendingLeaves !== null && pendingLeaves > 0
                ? pendingLeaves
                : null;
            // Landing sections own their address exactly: Overview must not stay
            // lit on /admin/company/jobs or any other sub-list.
            const exact = section.to === "/admin/company";
            if (section.disabled) {
              return (
                <span
                  key={section.to}
                  className={`${styles.navLink} ${styles.navLinkDisabled}`}
                  role="link"
                  aria-disabled="true"
                  aria-label={section.label}
                  tabIndex={0}
                  title={`${section.label} is coming soon.`}
                >
                  <span className={styles.navGlyph} aria-hidden="true">
                    <Glyph size={18} />
                  </span>
                  <span className={styles.navLabel}>{section.label}</span>
                </span>
              );
            }
            return (
              <NavLink
                key={section.to}
                to={section.to}
                end={exact}
                title={collapsed ? section.label : undefined}
                aria-label={
                  pendingBadge !== null
                    ? `Leave – ${pendingBadge} ${pendingBadge === 1 ? "request" : "requests"} waiting`
                    : undefined
                }
                className={({ isActive }) =>
                  isActive || leadsLanding
                    ? `${styles.navLink} ${styles.navLinkActive}`
                    : styles.navLink
                }
              >
                <span className={styles.navGlyph} aria-hidden="true">
                  <Glyph size={18} />
                </span>
                <span className={styles.navLabel}>{section.label}</span>
                {pendingBadge !== null ? (
                  <span className={styles.navBadge} aria-hidden="true">
                    {pendingBadge}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** Whether a refused address is the path itself or something beneath it —
 *  `/admin/companyfoo` is not inside `/admin/company`. */
function isPathOrUnder(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`);
}

const STAFF_ONLY_PATHS = [
  "/admin/inspect",
  "/admin/account",
  "/admin/reports",
  "/admin/deletion-requests",
  "/admin/config",
];

function deniedMessageFor(denied: string, role: ConsoleRole | null): string {
  if (isPathOrUnder(denied, "/admin/me")) return "That page is for employees.";
  if (isPathOrUnder(denied, "/admin/company")) {
    return role === "member"
      ? "You do not have permission to open that page."
      : "That page is for company admins.";
  }
  if (STAFF_ONLY_PATHS.some((path) => isPathOrUnder(denied, path))) {
    return "That page is for Fenzit staff only.";
  }
  // Unknown refused paths for a member still read as a permission denial,
  // never as if their own console were Fenzit-staff-only.
  return role === "member"
    ? "You do not have permission to open that page."
    : "That page is for Fenzit staff only.";
}

/** The console layout: the brand, this role's sections in a sidebar on wide
 *  screens (top tabs on phones), then the section itself. */
export function AdminLayout() {
  const data = useLoaderData<typeof adminLoader>();
  const revalidator = useRevalidator();
  const navigate = useNavigate();
  const location = useLocation();
  // The rail's two design states: the full 280px navigation and the 72px
  // icon-only rail. Phones keep their top bar either way.
  const [railCollapsed, setRailCollapsed] = useState(readSidebarCollapsed);
  // Phones: the ten-section nav would wrap into five rows above every page,
  // so it waits behind one Menu control. Desktop ignores this state — the
  // rail is always visible there.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement | null>(null);
  // A navigation is the menu's job done: the panel closes behind the tap.
  // Closing in the link's own click handler would detach the anchor before
  // the browser follows it; the address change is the honest signal. The
  // location key rather than the path, because a tab or month change is a
  // navigation too and the panel must not sit over the page it opened.
  const menuLocationKey = useRef(location.key);
  useEffect(() => {
    if (menuLocationKey.current === location.key) return;
    menuLocationKey.current = location.key;
    setMenuOpen(false);
  }, [location.key]);
  const toggleRail = () => {
    setRailCollapsed((wasCollapsed) => {
      const next = !wasCollapsed;
      try {
        window.localStorage.setItem(SIDEBAR_STATE_KEY, next ? "collapsed" : "expanded");
      } catch {
        // A private-mode quota failure only costs the memory of the choice.
      }
      return next;
    });
  };
  // The inspect page uses the whole width: its import table is wide.
  const wide = location.pathname.startsWith("/admin/inspect");
  // A refused section redirects here with the address it refused, so the
  // owner is told why instead of landing on the overview unexplained.
  const [searchParams] = useSearchParams();
  const denied = searchParams.get("denied");
  const deniedMessage =
    denied === null ? null : deniedMessageFor(denied, data.status === "ok" ? data.role : null);
  // A trailing slash is the same page, so it gets the same header rule. The
  // employee profile's param'd address draws its own header too.
  const ownHeader = pageHasOwnHeader(location.pathname);
  const navigation = useNavigation();
  // Fetchers count too: a mutation posted from the bottom of a long page is
  // exactly the activity the console must make visible.
  const fetchers = useFetchers();
  const busy =
    navigation.state !== "idle" ||
    revalidator.state !== "idle" ||
    fetchers.some((fetcher) => fetcher.state !== "idle");

  // The trial surfaces snapshot once per console load, from the server's
  // answer at mount: a revalidation (the welcome's own POST) must not unmount
  // an open card, and the reminder must not reappear on every section hop.
  // The server flag stays the truth for the *next* load.
  const ownerSubscription =
    data.status === "ok" && data.role === "owner" ? data.subscription : null;
  const trial = ownerSubscription?.trial ?? null;
  const welcomeDue = trial != null && trial.welcomeSeen === false;
  const [welcomeOpen, setWelcomeOpen] = useState(welcomeDue);
  const [reminderOpen, setReminderOpen] = useState(
    ownerSubscription?.renewalDue === true && !welcomeDue,
  );

  // A plan can lapse or be renewed while the console stays open. Coming back
  // to the tab re-runs the loaders only when it matters: on the blocked screen
  // (a renewal must lift it) or once the owner's plan end time has passed (so
  // the block shows). Any other tab switch fires no API (re-running every
  // loader is a burst on heavy pages).
  const ownerOrBlocked =
    (data.status === "ok" && data.role === "owner") || data.status === "blocked";
  // If the server still says "ok" after the end time (a grace period), one
  // refresh per end date is enough; a renewal changes the date and re-arms it.
  const refreshedFor = useRef<string | null>(null);
  useRevalidateOnReturn(
    ownerOrBlocked,
    () => {
      if (data.status === "blocked") return true;
      if (data.status !== "ok") return false;
      const until = data.subscription.validUntil;
      if (!legacyExpired(until) || refreshedFor.current === until) return false;
      refreshedFor.current = until;
      return true;
    },
    revalidator.revalidate,
  );

  // The failure card replaces the checking screen in place (same route), so
  // focus would stay on a removed element. Put it on the heading that says
  // what happened; it is programmatic focus, so no ring is drawn.
  const errorHeadingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (data.status === "failed") errorHeadingRef.current?.focus();
  }, [data.status]);

  // A different console page is loading (a route navigation — includes the
  // target page's first lazy chunk and both loader levels): the content
  // region stands in with the target page's archetype while the load
  // persists past the delay. Same-page revalidations and query-only
  // navigations (tab/month/filter changes) keep the current page — the
  // pages scope those to their own regions, and the loading cases' cue for
  // visible data is stale-while-revalidate, not a full swap.
  const pendingPathname =
    navigation.state === "loading" ? navigation.location?.pathname : undefined;
  const pageNavigating =
    pendingPathname !== undefined &&
    pendingPathname.startsWith("/admin") &&
    pendingPathname.replace(/\/+$/, "") !== location.pathname.replace(/\/+$/, "");
  const targetPathname = pendingPathname ?? location.pathname;

  const logOut = () => {
    clearSession();
    // The identity cache is keyed by token (CAP-8) — nothing the old session
    // fetched may serve the next sign-in.
    invalidateIdentityCache();
    navigate("/login", { replace: true });
  };

  if (data.status === "blocked") {
    return (
      <SubscriptionExpiredBlock
        endedOn={data.endedOn}
        checking={revalidator.state !== "idle"}
        onCheckAgain={() => {
          // The identity cache would replay the pre-renewal answer for up to
          // 30 seconds, so drop it before asking again.
          invalidateIdentityCache();
          revalidator.revalidate();
        }}
        onLogOut={logOut}
      />
    );
  }

  if (data.status === "failed") {
    return (
      <div className={styles.accessPage}>
        <title>{CLIENT_ONLY_TITLES["/admin"]}</title>
        <header className={styles.accessBar}>
          <Container>
            <BrandMark />
          </Container>
        </header>
        <main className={styles.accessMain} aria-labelledby="access-error-title">
          <div className={styles.accessCard}>
            <div className={styles.accessArt}>
              <AccessCheckArt />
            </div>
            <div className={styles.accessBody}>
              <h1
                id="access-error-title"
                className={styles.accessTitle}
                tabIndex={-1}
                ref={errorHeadingRef}
              >
                We couldn&apos;t check your account
              </h1>
              <p className={styles.accessLead} role="alert">
                We couldn&apos;t connect to our server. Please check your internet connection and
                try again.
              </p>
              <div className={styles.accessActions}>
                <Button
                  onClick={() => revalidator.revalidate()}
                  disabled={busy}
                  className={styles.accessPrimary}
                >
                  {busy ? (
                    "Checking…"
                  ) : (
                    <>
                      <RefreshCw size={16} aria-hidden="true" />
                      Try Again
                    </>
                  )}
                </Button>
                <button type="button" className={styles.accessSecondary} onClick={logOut}>
                  Log In Again
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
              <div className={styles.accessRule} aria-hidden="true" />
              <div className={styles.accessSupport}>
                <p className={styles.accessHelp}>
                  <Phone size={15} aria-hidden="true" />
                  <span>
                    Still having trouble? Call us at{" "}
                    <a className={styles.accessPhone} href={SALES_PHONE_HREF}>
                      {SALES_PHONE_DISPLAY}
                    </a>
                    .
                  </span>
                </p>
                <p className={styles.accessNote}>
                  You&apos;re still logged in. Nothing has changed.
                </p>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div
      className={railCollapsed ? `${styles.page} ${styles.pageRail}` : styles.page}
      onKeyDown={(event) => {
        // Any focus inside the shell closes the phone menu — the panel is a
        // disclosure, not a modal, so Escape must work from the page too.
        if (event.key !== "Escape" || !menuOpen) return;
        setMenuOpen(false);
        menuToggleRef.current?.focus();
      }}
    >
      <title>{CLIENT_ONLY_TITLES["/admin"]}</title>
      <a href="#console-content" className={styles.skipLink}>
        Skip to content
      </a>
      <aside
        id="console-sidebar"
        className={styles.sidebar}
        aria-label="Console sidebar"
        data-collapsed={railCollapsed ? "true" : "false"}
        data-menu={menuOpen ? "open" : "closed"}
      >
        <div className={styles.sidebarHead}>
          <BrandMark />
          <div className={styles.sidebarActions}>
            <button
              type="button"
              className={styles.railToggle}
              onClick={toggleRail}
              aria-label={railCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!railCollapsed}
              aria-controls="console-sidebar"
              title={railCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {railCollapsed ? (
                <PanelLeftOpen size={16} aria-hidden="true" />
              ) : (
                <PanelLeftClose size={16} aria-hidden="true" />
              )}
            </button>
            <button
              ref={menuToggleRef}
              type="button"
              className={styles.menuToggle}
              onClick={() => setMenuOpen((wasOpen) => !wasOpen)}
              aria-expanded={menuOpen}
              aria-controls="console-nav"
            >
              {menuOpen ? (
                <X size={18} aria-hidden="true" />
              ) : (
                <MenuIcon size={18} aria-hidden="true" />
              )}
              <span>Menu</span>
            </button>
          </div>
        </div>
        {data.companyName !== null ? (
          <CompanyBrand name={data.companyName} logoUrl={data.companyLogoUrl} />
        ) : null}
        <NavLinks
          role={data.role}
          landing={location.pathname.replace(/\/+$/, "") === "/admin"}
          pendingLeaves={data.pendingLeaves}
          collapsed={railCollapsed}
        />
        <div className={styles.sidebarFoot}>
          <UserChip name={data.name} role={data.role} avatarUrl={data.avatarUrl} />
          <Button variant="secondary" className={styles.logOut} onClick={logOut}>
            <LogOut className={styles.logOutIcon} size={16} aria-hidden="true" />
            <span className={styles.logOutText}>Log Out</span>
          </Button>
        </div>
      </aside>
      <div className={wide ? styles.contentWide : styles.content}>
        <main id="console-content" tabIndex={-1} className={styles.main}>
          {denied !== null && deniedMessage !== null ? (
            <p className={styles.denied} role="status">
              {deniedMessage}{" "}
              <Link to="/admin" className={styles.deniedLink}>
                Dismiss
              </Link>
            </p>
          ) : null}
          {ownHeader ? null : (
            <h1 className={styles.heading}>
              {data.name === null ? "Hello" : `Hello, ${data.name}`}
            </h1>
          )}
          <SkeletonSlot show={pageNavigating} skeleton={<NavSkeleton pathname={targetPathname} />}>
            <Outlet />
          </SkeletonSlot>
        </main>
      </div>
      {/* The console's activity overlay: the Pour loader floating over the
          console while any router work runs — navigations, revalidations and
          fetchers. It replaces the old 3px line loader (owner, 2026-11-26):
          loud enough to see from the bottom of a long page, transparent and
          click-through so the shell beneath stays usable. Its own timing
          (300ms in, 500ms minimum) keeps quick operations flash-free. */}
      <LoadingOverlay show={busy} />
      {/* The console's toast layer (CAP-5): one host for the whole shell, so
          a mutation's outcome outlives the card that started it and any
          scroll away from its status line. */}
      <ToastHost />
      {/* The owner's one-time welcome and final-week reminder. Both are in the
          top layer via their native <dialog>; the snapshot above decides
          whether they are due for this load, and the server decides the next. */}
      {ownerSubscription !== null && welcomeOpen && trial !== null ? (
        <TrialWelcomeDialog endsAt={trial.endsAt} onDismiss={() => setWelcomeOpen(false)} />
      ) : null}
      {ownerSubscription !== null &&
      reminderOpen &&
      !welcomeOpen &&
      ownerSubscription.renewalDue &&
      ownerSubscription.daysLeft !== null &&
      ownerSubscription.validUntil !== null ? (
        <TrialRenewalReminder
          daysLeft={ownerSubscription.daysLeft}
          endsAt={ownerSubscription.validUntil}
          onDismiss={() => setReminderOpen(false)}
        />
      ) : null}
    </div>
  );
}

/** The content region's target-archetype skeleton (CAP-2): while a route
 *  navigation loads a different console page, the shell renders this in the
 *  slot, shaped like the page the user is heading to. Purely decorative —
 *  the LoadingOverlay carries the announcement. */
function NavSkeleton({ pathname }: { pathname: string }) {
  const archetype = targetArchetype(pathname);
  if (archetype === "dashboard") {
    return (
      <div className={styles.navStack}>
        <SkeletonBlock width="34%" height={20} />
        <RegionTilesSkeleton />
        <RegionRowsSkeleton rows={3} columns={[1.2, 2.5, 1.2]} />
      </div>
    );
  }
  if (archetype === "detail") {
    return <RegionDetailSkeleton />;
  }
  if (archetype === "calendar") {
    return (
      <div className={styles.navStack}>
        <SkeletonBlock width="30%" height={20} />
        <div className={styles.navColumns}>
          <RegionRowsSkeleton rows={5} columns={[1]} />
          <RegionRowsSkeleton rows={4} columns={[1]} />
        </div>
      </div>
    );
  }
  return (
    <div className={styles.navStack}>
      <SkeletonBlock width="30%" height={20} />
      <RegionRowsSkeleton rows={8} columns={[2.4, 1.6, 1.2, 1.2, 1.4]} />
    </div>
  );
}

/** The target page's archetype, from the loading cases' surface map: the
 *  company overview reads as a dashboard of tiles and panels; a single
 *  job's or employee's page and the form/profile pages read as detail
 *  bodies; the holidays calendar is a two-column card grid; everything
 *  else is a table or list. */
function targetArchetype(pathname: string): "table" | "dashboard" | "detail" | "calendar" {
  const clean = pathname.replace(/\/+$/, "");
  if (clean === "/admin/company") {
    return "dashboard";
  }
  if (
    /^\/admin\/company\/jobs\/[^/]+$/.test(clean) ||
    /^\/admin\/company\/employees\/[^/]+$/.test(clean)
  ) {
    return "detail";
  }
  // The bulk-upload tab is a form card, not a list — the detail body reads
  // right where a table skeleton would mislead.
  if (clean === "/admin/company/holidays/upload") {
    return "detail";
  }
  // The calendar tab's body is the month card and the side lists in two
  // columns — the schedule tab beside it stays a table, as it is one.
  if (clean === "/admin/company/holidays") {
    return "calendar";
  }
  if (clean === "/admin/config" || clean === "/admin/me" || clean.startsWith("/admin/me/")) {
    return "detail";
  }
  return "table";
}

/** The pages that draw their own heading block (breadcrumb, greeting, page
 *  actions) — the console h1 steps aside for them. The employee profile's
 *  address carries the member id, so it matches by prefix. */
function pageHasOwnHeader(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, "");
  return PAGES_WITH_OWN_HEADER.has(clean) || clean.startsWith("/admin/company/employees/");
}

const PAGES_WITH_OWN_HEADER = new Set([
  "/admin/settings",
  "/admin/config",
  "/admin/inspect",
  "/admin/account",
  "/admin/reports",
  "/admin/deletion-requests",
  "/admin/company",
  "/admin/company/employees",
  "/admin/company/customers",
  "/admin/company/jobs",
  "/admin/company/leave",
  "/admin/company/attendance",
  "/admin/company/payroll",
  // All three holidays pages draw the design's full header: crumbs, greeting, offices.
  "/admin/company/holidays",
  "/admin/company/holidays/schedule",
  "/admin/company/holidays/upload",
  "/admin/help",
]);

/** One plain-English line per section, shown under its name on the landing
 *  index. Keyed by the section's route, the same key the glyphs use. */
const SECTION_BLURBS: Record<string, string> = {
  "/admin/inspect": "View all details about a person in one place.",
  "/admin/account": "Manage staff access and sign-in settings.",
  "/admin/reports": "Review job photos reported by users. You can hide or dismiss them.",
  "/admin/deletion-requests":
    "View requests from people who want their data deleted and check what action was taken.",
  "/admin/config": "Manage app updates and support contact details.",
  "/admin/company": "See today's business summary, job reports and company details.",
  "/admin/company/customers": "View your customers and the jobs booked for them.",
  "/admin/company/employees": "Manage your team, their details and office assignments.",
  "/admin/company/payroll": "Manage salary details, deductions and government rules.",
  "/admin/company/jobs": "Create jobs, assign them to employees and track their progress.",
  "/admin/company/holidays": "Manage holidays for your team.",
  "/admin/company/holidays/schedule": "See every holiday of the year in one table.",
  "/admin/company/leave": "Review leave requests and manage leave types.",
  "/admin/company/attendance": "See who checked in, where they checked in and at what time.",
  "/admin/help": "Answers to common questions and a direct line to the Fenzit team.",
};

/** Members never reach the index: AdminHome sends them to Me first. */
type IndexRole = Exclude<ConsoleRole, "member">;

const LEDE: Record<IndexRole, string> = {
  staff: "Manage the entire system from one place.",
  owner: "Manage your entire business from one place.",
};

/** The landing index: one row per section this role can open, the whole row
 *  the link. The sidebar repeats the same sections for in-app navigation. */
function SectionIndex({ role }: { role: IndexRole }) {
  return (
    <>
      <p className={styles.lede}>{LEDE[role]}</p>
      <ul className={styles.index}>
        {sectionsFor(role).map((section) => {
          const Glyph = GLYPHS[section.to] ?? GlyphMe;
          return (
            <li key={section.to}>
              <Link to={section.to} className={styles.indexRow}>
                <span className={styles.indexGlyph} aria-hidden="true">
                  <Glyph size={22} />
                </span>
                <span className={styles.indexText}>
                  <span className={styles.indexName}>{section.label}</span>
                  {SECTION_BLURBS[section.to] ? (
                    <span className={styles.indexDesc}>{SECTION_BLURBS[section.to]}</span>
                  ) : null}
                </span>
                <span className={styles.indexGo} aria-hidden="true">
                  <GlyphArrow size={18} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The landing: an owner is sent straight to the merged Overview (the
 *  dashboard and the overview were two pages saying the same things — they
 *  are one page now); everyone else sees this role's sections as an index,
 *  with the console art beside it. A member's console IS the Me section — no
 *  welcome screen to click past. */
export function AdminHome() {
  const data = useRouteLoaderData<typeof adminLoader>("admin");
  const location = useLocation();

  if (data === undefined) {
    return (
      <p className={styles.lede} role="status">
        Loading your dashboard…
      </p>
    );
  }
  if (data.status === "failed") {
    return (
      <p className={styles.error} role="alert">
        We could not load your dashboard. Please check your internet connection and try again.
      </p>
    );
  }

  if (data.status === "blocked") {
    // The shell renders the full-page block instead of this outlet. This
    // branch only keeps the union exhaustive.
    return null;
  }

  if (data.role === "member") {
    // Keep the refusal (and any other query) so the Me page shows why the
    // refused route was not theirs instead of dropping the banner silently.
    return <Navigate to={`/admin/me${location.search}`} replace />;
  }

  if (data.role === "owner") {
    // The dashboard's old deep links carried their report window in this
    // address's query — ride it over instead of landing on the default
    // period (the approvals redirect's rule: keep filters and cursors).
    return <Navigate to={`/admin/company${location.search}`} replace />;
  }

  return (
    <div className={styles.home}>
      <div className={styles.homeArt}>
        <ConsoleArt />
      </div>
      <SectionIndex role={data.role} />
      {data.role === "staff" ? (
        <p className={styles.footnote}>
          <GlyphShield size={14} />
          You cannot delete anything from this page.
        </p>
      ) : null}
    </div>
  );
}
