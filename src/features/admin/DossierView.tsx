import { Badge } from "./components/Badge";
import { CompanyPicker } from "./components/CompanyPicker";
import { DossierArt } from "./components/CardArt";
import { GlyphMe, GlyphShield } from "./components/glyphs";
import { StatTiles, type StatTile } from "./components/StatTiles";
import type { LookupResponse } from "./dossier-types";
import { fmtPhone, fmtWhen } from "./format";
import { SubscriptionSection } from "./SubscriptionSection";
import {
  ActivitySection,
  AttendanceSection,
  AuditSection,
  CompaniesSection,
  CompanySummarySection,
  InvitesSection,
  JobsSection,
  LeaveEventsSection,
  LeaveSection,
  ModerationsSection,
  NotificationsSection,
  OfficesSection,
  ReportsSection,
  SkillsSection,
} from "./DossierSections";
import styles from "./DossierView.module.css";

/**
 * The staff dossier: identity first, glanceable totals, then one card per
 * dataset — the web rendering of the super-CLI whois. Destructive work has
 * no place here; this view is read-only by design.
 */
/**
 * `picker` is set only where staff pick a company (the Inspect lookup). Without it, no picker shows.
 */
export function DossierView({
  d,
  picker,
}: {
  d: LookupResponse;
  picker?: { activeCompanyId: string | null };
}) {
  const tiles: StatTile[] = [
    { label: "Jobs", value: d.counts.jobs },
    { label: "Attendance Records", value: d.counts.attendanceRecords },
    { label: "Check-in Attempts", value: d.counts.attendanceAttempts },
    { label: "Leave Requests", value: d.counts.leaveRequests },
    { label: "Invitations Sent", value: d.counts.invitesSent },
    { label: "Notifications", value: d.counts.notifications },
    { label: "Change History", value: d.counts.auditRows },
    { label: "Recent Activity", value: d.counts.activityRows },
  ];
  return (
    <div className={styles.root}>
      <header className={styles.identity}>
        <span className={styles.avatar} aria-hidden="true">
          <GlyphMe size={26} />
        </span>
        <div className={styles.who}>
          <h2 className={styles.name}>{d.user.name ?? "No Name"}</h2>
          <p className={styles.badges}>
            {d.user.platformAdmin ? <Badge label="Fenzit Staff" tone="progress" /> : null}
            {d.user.disabled ? <Badge label="Disabled" tone="cancelled" /> : null}
            {d.user.platformAdmin || d.user.disabled ? null : (
              <Badge label="Regular account" tone="neutral" />
            )}
            {d.company?.isFounder ? <Badge label="Founder" tone="done" /> : null}
          </p>
        </div>
        <span className={styles.art} aria-hidden="true">
          <DossierArt />
        </span>
        <span className={styles.shield} aria-hidden="true">
          <GlyphShield size={22} />
        </span>
      </header>
      <p className={styles.facts}>
        <span>{fmtPhone(d.user.countryCode, d.user.phoneNumber)}</span>
        <span>{d.user.email ?? "Email: Not Available"}</span>
        <span>Joined on {fmtWhen(d.user.createdAt)}</span>
        <span>
          {d.user.lastSignInAt === null
            ? "Never Signed In"
            : `Last signed in ${fmtWhen(d.user.lastSignInAt)}`}
        </span>
        <span className={styles.uid}>{d.user.id}</span>
      </p>
      <StatTiles tiles={tiles} />
      <div className={styles.grid}>
        {picker ? (
          <CompanyPicker memberships={d.memberships} activeCompanyId={picker.activeCompanyId} />
        ) : null}
        {d.company ? <CompanySummarySection company={d.company} /> : null}
        {picker?.activeCompanyId ? (
          <SubscriptionSection
            key={picker.activeCompanyId}
            companyId={picker.activeCompanyId}
            validityUntil={
              d.memberships.find((m) => m.companyId === picker.activeCompanyId)?.validityUntil ??
              null
            }
          />
        ) : null}
        <CompaniesSection memberships={d.memberships} />
        <JobsSection jobs={d.jobs} total={d.counts.jobs} />
        <AttendanceSection attendance={d.attendance} />
        <LeaveSection d={d} />
        <LeaveEventsSection d={d} />
        <OfficesSection offices={d.offices} />
        <SkillsSection skills={d.skills} />
        <InvitesSection
          invites={d.invites.sent}
          total={d.counts.invitesSent}
          invitedBy={d.invites.invitedBy}
        />
        <ModerationsSection corrections={d.authored.corrections} />
        <NotificationsSection notifications={d.notifications} total={d.counts.notifications} />
        <AuditSection rows={d.audit} total={d.counts.auditRows} />
        <ActivitySection rows={d.activity} total={d.counts.activityRows} />
        <ReportsSection rows={d.reports} total={d.counts.reports} />
      </div>
    </div>
  );
}
