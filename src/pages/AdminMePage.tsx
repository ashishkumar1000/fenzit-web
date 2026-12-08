// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- UI focus lifecycle only
import { useEffect, useRef } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import type { adminMeLoader } from "../features/admin/adminMeLoader";
import { Button } from "../components/ui/Button";
import { SectionCard } from "../features/admin/components/SectionCard";
import { MeUnavailableArt } from "../features/admin/components/MeUnavailableArt";
import { Badge } from "../features/admin/components/Badge";
import { humanize } from "../features/admin/status";
import { GlyphMe } from "../features/admin/components/glyphs";
import { DataTable, type TableCell } from "../features/admin/components/Table";
import { fmtDay, fmtDistance, fmtPhone, fmtWhen } from "../features/admin/format";
import { leaveDays } from "../features/admin/leaveDateMath";
import styles from "./AdminMePage.module.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function weeklyOffLabel(days: number[] | undefined): string {
  // An older payload may omit the list; that is "none", not a crash.
  if (days === undefined || days.length === 0) return "none";
  return days.map((d) => WEEKDAYS[d - 1] ?? String(d)).join(", ");
}

/** The Me section: my profile, my attendance facts, my month, my leave. The
 *  job panels (New job, waiting for approval, activity, rejections, my jobs)
 *  live on the Jobs tab — the shared jobs page self-scopes on the server. */
export function AdminMePage() {
  const data = useLoaderData<typeof adminMeLoader>();
  const revalidator = useRevalidator();
  const checking = revalidator.state !== "idle";

  // A retry replaces the card in place, so the clicked button goes with it.
  // On success focus lands on the heading that came back; on a second failure
  // it lands on the alert itself, so a keyboard user hears the outcome
  // instead of being left on the body. Both are focused programmatically
  // only; neither is a control in the tab order.
  const restoredHeadingRef = useRef<HTMLHeadingElement>(null);
  const failedAlertRef = useRef<HTMLParagraphElement>(null);
  const retryRequested = useRef(false);
  useEffect(() => {
    // Wait for the retry's answer; the router reports idle when it lands.
    if (revalidator.state !== "idle") return;
    if (!retryRequested.current) return;
    retryRequested.current = false;
    if (data.state === "failed") failedAlertRef.current?.focus();
    else restoredHeadingRef.current?.focus();
  }, [data.state, revalidator.state]);

  if (data.state === "failed") {
    return (
      <div className={styles.stack}>
        <SectionCard title="My data">
          <div className={styles.unavailable}>
            <div className={styles.unavailableCopy}>
              <p ref={failedAlertRef} tabIndex={-1} className={styles.failed} role="alert">
                Your data could not load.
              </p>
              <Button
                onClick={() => {
                  retryRequested.current = true;
                  revalidator.revalidate();
                }}
                disabled={checking}
              >
                {checking ? "Retrying…" : "Retry"}
              </Button>
            </div>
            <div className={styles.unavailableArt}>
              <MeUnavailableArt />
            </div>
          </div>
        </SectionCard>
      </div>
    );
  }

  const s = data.summary.ok ? data.summary.data : null;
  const today = s?.today ?? null;
  const record = s?.todayRecord ?? null;

  return (
    <div className={styles.stack}>
      <header className={styles.identity}>
        <span className={styles.avatar} aria-hidden="true">
          <GlyphMe size={26} />
        </span>
        <div>
          <h2 ref={restoredHeadingRef} tabIndex={-1} className={styles.name}>
            {data.me.name ?? "(no name)"}
          </h2>
          <p className={styles.facts}>
            <span>{fmtPhone(data.me.countryCode, data.me.phoneNumber)}</span>
            {data.me.email !== null ? <span>{data.me.email}</span> : null}
            {data.me.employeeCode !== null ? <span>code {data.me.employeeCode}</span> : null}
            {data.me.role !== null ? <Badge label={humanize(data.me.role)} tone="neutral" /> : null}
            {data.me.status !== null ? (
              <Badge label={data.me.status} tone="neutral" />
            ) : (
              <span>not part of a team yet</span>
            )}
          </p>
        </div>
      </header>

      {s ? (
        <SectionCard title="Attendance" meta={s.officeName ?? "no office"}>
          <div className={styles.factGrid}>
            <Fact label="Office" value={s.officeName ?? "—"} />
            <Fact label="Shift" value={`${s.startTime ?? "—"} – ${s.endTime ?? "—"}`} />
            <Fact
              label="Late after"
              value={typeof s.lateCutOffMinutes !== "number" ? "—" : `${s.lateCutOffMinutes} min`}
            />
            <Fact label="Weekly off" value={weeklyOffLabel(s.weeklyOffDays)} />
            <Fact label="Geofence" value={fmtDistance(s.officeRadius)} />
            <Fact
              label="Office pin"
              value={
                // A payload without a placed office has no pin; an older one
                // may omit the pair entirely rather than send null.
                typeof s.officeLatitude !== "number" || typeof s.officeLongitude !== "number"
                  ? "—"
                  : `${s.officeLatitude.toFixed(4)}, ${s.officeLongitude.toFixed(4)}`
              }
            />
            {today ? (
              <Fact
                label="Today"
                value={
                  today.isHoliday
                    ? `holiday${today.holidayName ? ` · ${today.holidayName}` : ""}`
                    : today.isWeeklyOff
                      ? "weekly off"
                      : today.leaveState
                        ? `on leave (${humanize(today.leaveState)})`
                        : today.isWorkingDay
                          ? "working day"
                          : "—"
                }
              />
            ) : null}
            {record ? (
              <>
                <Fact label="Check-in" value={fmtWhen(record.checkinAt)} />
                <Fact label="Check-out" value={fmtWhen(record.checkoutAt)} />
                <Fact
                  label="Worked"
                  value={record.workedMinutes === null ? "—" : `${record.workedMinutes} min`}
                />
                {record.isLate ? (
                  <Fact label="Late by" value={`${record.lateMinutes} min`} />
                ) : null}
              </>
            ) : null}
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="Attendance">
          <p className={styles.failed} role="alert">
            Attendance could not load — it may not be enabled for you yet.
          </p>
        </SectionCard>
      )}

      {data.month.ok ? (
        <SectionCard
          title="This month"
          meta={`${fmtDay(data.month.data.from)} – ${fmtDay(data.month.data.to)}`}
        >
          <div className={styles.factGrid}>
            <Fact label="Days worked" value={String(data.month.data.summary.daysWorked)} />
            <Fact label="Half days" value={String(data.month.data.summary.halfDays)} />
            <Fact label="Late" value={String(data.month.data.summary.lateCount)} />
            <Fact label="Leave credit" value={String(data.month.data.summary.leave)} />
            <Fact label="Weekly offs" value={String(data.month.data.summary.weeklyOffs)} />
            <Fact label="Holidays" value={String(data.month.data.summary.holidays)} />
            <Fact label="Absent" value={String(data.month.data.summary.absent)} />
            {data.month.data.summary.checkoutMissing > 0 ? (
              <Fact
                label="Missing check-out"
                value={String(data.month.data.summary.checkoutMissing)}
              />
            ) : null}
          </div>
          {data.month.data.upcomingHolidays.length > 0 ? (
            <div className={styles.holidayRow}>
              {data.month.data.upcomingHolidays.map((h) => (
                <Badge key={h.id} label={`${fmtDay(h.date)} · ${h.name}`} tone="neutral" />
              ))}
            </div>
          ) : null}
        </SectionCard>
      ) : null}

      {data.leave.ok ? (
        <SectionCard title="My leave" meta={String(data.leave.data.length)}>
          <DataTable
            columns={["From", "To", "Part", "Days", "State"]}
            empty="No leave requests."
            rows={data.leave.data.map((l): TableCell[] => [
              { text: fmtDay(l.startDate) },
              { text: fmtDay(l.endDate) },
              { text: humanize(l.part) },
              { text: `${leaveDays(l)} of ${l.totalDays}` },
              { text: l.status, status: true },
            ])}
          />
        </SectionCard>
      ) : null}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.fact}>
      <p className={styles.factLabel}>{label}</p>
      <p className={styles.factValue}>{value}</p>
    </div>
  );
}
