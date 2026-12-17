import { Link } from "react-router";
import {
  ArrowRight,
  Ban,
  FileSpreadsheet,
  Lock,
  LogOut,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserRoundX,
} from "lucide-react";
import { SALES_PHONE_DISPLAY, SALES_PHONE_HREF } from "../../config/contact";
import { fmtIstDay } from "../admin/format";
import styles from "./SubscriptionExpiredBlock.module.css";

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/** Whole India-time days since the plan ended, at least 1: the block appears
 *  on the first idle day, so "0 days" would understate it. Null when the date
 *  is unknown. */
function idleDays(endedOn: string | null): number | null {
  if (endedOn === null) return null;
  const endedAt = Date.parse(endedOn);
  if (!Number.isFinite(endedAt)) return null;
  const istDay = (ms: number) => Math.floor((ms + IST_OFFSET_MS) / DAY_MS) * DAY_MS;
  const days = Math.round((istDay(Date.now()) - istDay(endedAt)) / DAY_MS);
  return Math.max(1, days);
}

/**
 * The owner's blocking console once the company's plan has ended (approved
 * Stitch design, 2026-12-01). It replaces the console shell for that owner
 * only — employees, viewers and Fenzit staff never see it. The console frame
 * stays behind the card, blurred, so the lock reads as a popup over the
 * console rather than a different page.
 *
 * The copy names only what is actually blocked for the owner. The team keeps
 * marking attendance and updating jobs, so the card says so instead of
 * claiming the work stopped.
 *
 * "Check again" asks the server afresh (the identity cache is dropped first),
 * so a renewal applied a moment ago is seen without a sign-out.
 */
export function SubscriptionExpiredBlock({
  endedOn,
  checking,
  onCheckAgain,
  onLogOut,
}: {
  endedOn: string | null;
  checking: boolean;
  onCheckAgain: () => void;
  onLogOut: () => void;
}) {
  const endedDay =
    endedOn !== null && Number.isFinite(Date.parse(endedOn)) ? fmtIstDay(endedOn) : null;
  const idle = idleDays(endedOn);

  return (
    <div className={styles.page}>
      <div className={styles.frame} aria-hidden="true">
        <div className={styles.frameTop}>
          <span className={styles.frameBrand}>Fenzit</span>
          <span className={styles.frameChip} />
          <span className={styles.frameAvatar} />
        </div>
        <div className={styles.frameBody}>
          <div className={styles.frameRail}>
            <span className={styles.frameRailItem} />
            <span className={styles.frameRailItem} />
            <span className={styles.frameRailItem} />
            <span className={styles.frameRailItem} />
            <span className={styles.frameRailItem} />
            <span className={styles.frameRailItem} />
          </div>
          <div className={styles.frameMain}>
            <span className={styles.frameHeading} />
            <div className={styles.frameGrid}>
              <span className={styles.frameTile} />
              <span className={styles.frameTile} />
              <span className={styles.frameTile} />
              <span className={styles.frameTile} />
            </div>
          </div>
        </div>
      </div>

      <main className={styles.card} aria-labelledby="plan-ended-title">
        <section className={styles.left}>
          <span className={styles.pill}>
            <span className={styles.pillDot} aria-hidden="true" />
            Plan ended
          </span>
          <h1 id="plan-ended-title" className={styles.title}>
            Your plan has ended. Renew to continue.
          </h1>
          <p className={styles.copy}>
            {endedDay === null
              ? "Your plan has ended. Renew to manage your company on Fenzit."
              : `Your plan ended on ${endedDay}. Renew to manage your company on Fenzit.`}
          </p>

          {endedDay !== null || idle !== null ? (
            <div className={styles.stats}>
              {endedDay !== null ? (
                <div className={styles.stat}>
                  <span className={styles.statLabel}>Plan ended</span>
                  <span className={styles.statValue}>{endedDay}</span>
                </div>
              ) : null}
              {idle !== null ? (
                <div className={styles.stat}>
                  <span className={styles.statLabel}>Days since plan ended</span>
                  <span className={styles.statValue}>
                    {idle} {idle === 1 ? "day" : "days"}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}

          <p className={styles.safe}>
            <ShieldCheck className={styles.safeIcon} aria-hidden="true" />
            Nothing has been deleted.
          </p>
        </section>

        <section className={styles.right}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionLabel}>What you cannot do right now</h2>
            <span className={styles.sectionChip}>3 features paused</span>
          </div>

          <ul className={styles.blockedList}>
            <li className={styles.blockedRow}>
              <span className={styles.tile} aria-hidden="true">
                <Ban className={styles.tileIcon} />
              </span>
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>New jobs</span>
                <span className={styles.rowDetail}>You cannot assign, send or close jobs.</span>
              </span>
              <Lock className={styles.rowLock} aria-hidden="true" />
            </li>
            <li className={styles.blockedRow}>
              <span className={styles.tile} aria-hidden="true">
                <UserRoundX className={styles.tileIcon} />
              </span>
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>Team and customer changes</span>
                <span className={styles.rowDetail}>
                  You cannot add or update customers, employees or rates.
                </span>
              </span>
              <Lock className={styles.rowLock} aria-hidden="true" />
            </li>
            <li className={styles.blockedRow}>
              <span className={styles.tile} aria-hidden="true">
                <FileSpreadsheet className={styles.tileIcon} />
              </span>
              <span className={styles.rowText}>
                <span className={styles.rowTitle}>Reports and payroll</span>
                <span className={styles.rowDetail}>
                  Salary slips, reports and downloads are paused.
                </span>
              </span>
              <Lock className={styles.rowLock} aria-hidden="true" />
            </li>
          </ul>

          <p className={styles.teamNote}>
            <span className={styles.teamDot} aria-hidden="true" />
            Your team can still work. Attendance and job updates are saved.
          </p>

          <Link to="/pricing" className={styles.primaryAction}>
            Renew now
            <ArrowRight className={styles.actionIcon} aria-hidden="true" />
          </Link>

          <div className={styles.secondaryRow}>
            <a className={styles.secondaryAction} href={SALES_PHONE_HREF}>
              <Phone className={styles.actionIcon} aria-hidden="true" />
              Talk to us
            </a>
            <a className={styles.helpLine} href={SALES_PHONE_HREF}>
              Need help? Call {SALES_PHONE_DISPLAY}
            </a>
          </div>

          <div className={styles.footerRow}>
            <button
              type="button"
              className={styles.footerAction}
              onClick={onCheckAgain}
              disabled={checking}
            >
              <RefreshCw className={styles.footerIcon} aria-hidden="true" />
              {checking ? "Checking…" : "Already renewed? Check now"}
            </button>
            <button type="button" className={styles.footerAction} onClick={onLogOut}>
              <LogOut className={styles.footerIcon} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
