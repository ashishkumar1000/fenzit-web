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
import { MeSliceFailure } from "../features/admin/MeSliceFailure";
import { failureMessage, weeklyOffLabel } from "../features/admin/meCopy";
import styles from "./AdminMePage.module.css";

type SliceKey = "summary" | "month" | "leave";
type RetryTarget = SliceKey | "page";

/** The Me section: my profile, my attendance facts, my month, my leave. The
 *  job panels (New job, waiting for approval, activity, rejections, my jobs)
 *  live on the Jobs tab — the shared jobs page self-scopes on the server. */
export function AdminMePage() {
  const data = useLoaderData<typeof adminMeLoader>();
  const revalidator = useRevalidator();
  const checking = revalidator.state !== "idle";

  // A retry replaces the card in place, so the clicked button goes with it.
  // On success focus lands on the card content that came back; on a second
  // failure it lands on the alert itself, so a keyboard user hears the outcome
  // instead of being left on the body. Both are focused programmatically
  // only; neither is a control in the tab order.
  const restoredHeadingRef = useRef<HTMLHeadingElement>(null);
  const failedAlertRef = useRef<HTMLParagraphElement>(null);
  const summaryAlertRef = useRef<HTMLParagraphElement>(null);
  const monthAlertRef = useRef<HTMLParagraphElement>(null);
  const leaveAlertRef = useRef<HTMLParagraphElement>(null);
  const summaryOkRef = useRef<HTMLDivElement>(null);
  const monthOkRef = useRef<HTMLDivElement>(null);
  const leaveOkRef = useRef<HTMLDivElement>(null);
  const retryTarget = useRef<RetryTarget | null>(null);
  useEffect(() => {
    // Wait for the retry's answer; the router reports idle when it lands.
    if (revalidator.state !== "idle") return;
    const target = retryTarget.current;
    if (target === null) return;
    retryTarget.current = null;
    if (target === "page") {
      if (data.state === "failed") failedAlertRef.current?.focus();
      else restoredHeadingRef.current?.focus();
      return;
    }
    if (data.state === "failed") {
      failedAlertRef.current?.focus();
      return;
    }
    if (!data[target].ok) {
      const alertRef =
        target === "summary" ? summaryAlertRef : target === "month" ? monthAlertRef : leaveAlertRef;
      alertRef.current?.focus();
      return;
    }
    const okRef =
      target === "summary" ? summaryOkRef : target === "month" ? monthOkRef : leaveOkRef;
    okRef.current?.focus();
  }, [data, revalidator.state]);

  function requestRetry(target: RetryTarget): void {
    retryTarget.current = target;
    revalidator.revalidate();
  }

  if (data.state === "failed") {
    return (
      <div className={styles.stack}>
        <SectionCard title="My data">
          <div className={styles.unavailable}>
            <div className={styles.unavailableCopy} aria-busy={checking ? true : undefined}>
              <p ref={failedAlertRef} tabIndex={-1} className={styles.failed} role="alert">
                Your data could not load.
              </p>
              <Button
                onClick={() => {
                  if (!checking) requestRetry("page");
                }}
              >
                {checking ? "Retrying…" : "Retry"}
              </Button>
              <span className={styles.srOnly} role="status">
                {checking ? "Retrying…" : ""}
              </span>
            </div>
            <div className={styles.unavailableArt}>
              <MeUnavailableArt />
            </div>
          </div>
        </SectionCard>
      </div>
    );
  }

  const summary = data.summary;
  const month = data.month;
  const leave = data.leave;
  const s = summary.ok ? summary.data : null;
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
          <div
            ref={summaryOkRef}
            tabIndex={-1}
            className={styles.sliceFocus}
            role="group"
            aria-label="Attendance"
          >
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
                    <Fact
                      label="Late by"
                      value={record.lateMinutes === null ? "—" : `${record.lateMinutes} min`}
                    />
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="Attendance">
          <MeSliceFailure
            message={failureMessage("Attendance", summary.ok ? undefined : summary.failure)}
            alertRef={summaryAlertRef}
            checking={checking}
            onRetry={() => requestRetry("summary")}
          />
        </SectionCard>
      )}

      {month.ok ? (
        <SectionCard
          title="This month"
          meta={`${fmtDay(month.data.from)} – ${fmtDay(month.data.to)}`}
        >
          <div
            ref={monthOkRef}
            tabIndex={-1}
            className={styles.sliceFocus}
            role="group"
            aria-label="This month"
          >
            <div className={styles.factGrid}>
              <Fact label="Days worked" value={String(month.data.summary.daysWorked)} />
              <Fact label="Half days" value={String(month.data.summary.halfDays)} />
              <Fact label="Late" value={String(month.data.summary.lateCount)} />
              <Fact label="Leave credit" value={String(month.data.summary.leave)} />
              <Fact label="Weekly offs" value={String(month.data.summary.weeklyOffs)} />
              <Fact label="Holidays so far" value={String(month.data.summary.holidays)} />
              <Fact label="Absent" value={String(month.data.summary.absent)} />
              {month.data.summary.checkoutMissing > 0 ? (
                <Fact
                  label="Missing check-out"
                  value={String(month.data.summary.checkoutMissing)}
                />
              ) : null}
            </div>
            {month.data.upcomingHolidays.length > 0 ? (
              <>
                <p className={styles.holidayLabel}>Upcoming holidays</p>
                <div className={styles.holidayRow}>
                  {month.data.upcomingHolidays.map((h) => (
                    <Badge
                      key={`${h.holidayDate}-${h.holidayName}`}
                      label={`${fmtDay(h.holidayDate)} · ${h.holidayName}`}
                      tone="neutral"
                      className={styles.holidayPill}
                    />
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="This month">
          <MeSliceFailure
            message={failureMessage("This month", month.failure)}
            alertRef={monthAlertRef}
            checking={checking}
            onRetry={() => requestRetry("month")}
          />
        </SectionCard>
      )}

      {leave.ok ? (
        <SectionCard title="My leave" meta={String(leave.data.length)}>
          <div
            ref={leaveOkRef}
            tabIndex={-1}
            className={styles.sliceFocus}
            role="group"
            aria-label="My leave"
          >
            <DataTable
              columns={["From", "To", "Part", "Days", "State"]}
              empty="No leave requests."
              rows={leave.data.map((l): TableCell[] => [
                { text: fmtDay(l.startDate) },
                { text: fmtDay(l.endDate) },
                { text: humanize(l.part) },
                { text: `${leaveDays(l)} of ${l.totalDays}` },
                { text: l.status, status: true },
              ])}
            />
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="My leave">
          <MeSliceFailure
            message={failureMessage("Your leave", leave.failure)}
            alertRef={leaveAlertRef}
            checking={checking}
            onRetry={() => requestRetry("leave")}
          />
        </SectionCard>
      )}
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
