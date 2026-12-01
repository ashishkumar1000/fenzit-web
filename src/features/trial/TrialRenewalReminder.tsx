import { useCallback } from "react";
import { useNavigate } from "react-router";
import { ArrowRight, CalendarDays, Phone } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { SALES_PHONE_DISPLAY, SALES_PHONE_HREF } from "../../config/contact";
import { fmtIstDay } from "../admin/format";
import styles from "./TrialRenewalReminder.module.css";

/** The ring's geometry, shared by the SVG and the arc maths. */
const RING_RADIUS = 72;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const REMINDER_DAYS = 7;

/**
 * The final-week renewal reminder (approved Stitch design, 2026-12-01).
 * Calm amber urgency, deliberately distinct from the one-time welcome. The
 * console shows it once per load while the server says access ends within a
 * week; dismissing only hides this load.
 */
export function TrialRenewalReminder({
  daysLeft,
  endsAt,
  onDismiss,
}: {
  daysLeft: number;
  endsAt: string;
  onDismiss: () => void;
}) {
  const navigate = useNavigate();
  const attach = useCallback((el: HTMLDialogElement | null) => {
    if (el !== null && !el.open) el.showModal();
  }, []);

  const days = Math.max(daysLeft, 0);
  const fraction = Math.min(days, REMINDER_DAYS) / REMINDER_DAYS;
  const dashOffset = RING_CIRCUMFERENCE * (1 - fraction);
  const headline = days <= 1 ? "Your plan ends tomorrow." : `Your plan ends in ${days} days.`;
  const ringNumber = days <= 1 ? "1" : String(days);
  const ringLabel = days <= 1 ? "DAY LEFT" : "DAYS LEFT";

  return (
    <dialog
      ref={attach}
      className={styles.dialog}
      aria-labelledby="trial-reminder-title"
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
    >
      <div className={styles.card}>
        <section className={styles.hero}>
          <span className={styles.pill}>
            <span className={styles.pillDot} aria-hidden="true" />
            Plan ending soon
          </span>
          <div className={styles.ringWrap}>
            <svg className={styles.ring} viewBox="0 0 170 170" aria-hidden="true">
              <circle className={styles.ringTrack} cx="85" cy="85" r={RING_RADIUS} />
              <circle
                className={styles.ringArc}
                cx="85"
                cy="85"
                r={RING_RADIUS}
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className={styles.ringBadge} aria-hidden="true">
              <CalendarDays className={styles.ringBadgeIcon} />
            </span>
            <span className={styles.ringText} aria-hidden="true">
              <span className={styles.ringNumber}>{ringNumber}</span>
              <span className={styles.ringLabel}>{ringLabel}</span>
            </span>
          </div>
          <div>
            <h2 id="trial-reminder-title" className={styles.headline}>
              {headline}
            </h2>
            <p className={styles.subline}>Full access stays on until then.</p>
          </div>
        </section>

        <section className={styles.body}>
          <p className={styles.copy}>
            Renew now to keep every feature and your whole team working without a pause. Your data
            stays safe either way.
          </p>
          <div className={styles.infoCard}>
            <div className={styles.infoColumn}>
              <span className={styles.infoLabel}>Plan ends</span>
              <span className={styles.infoValue}>{fmtIstDay(endsAt)}</span>
            </div>
            <div className={styles.infoColumn}>
              <span className={styles.infoLabel}>Access</span>
              <span className={styles.infoValue}>Full until then</span>
            </div>
          </div>
          <div className={styles.actions}>
            <Button className={styles.cta} onClick={() => navigate("/pricing")} autoFocus>
              Renew now
              <ArrowRight className={styles.ctaArrow} aria-hidden="true" />
            </Button>
            <button type="button" className={styles.later} onClick={onDismiss}>
              Remind me later
            </button>
          </div>
          <div className={styles.support}>
            <Phone className={styles.supportIcon} aria-hidden="true" />
            <span>
              Need help?{" "}
              <a className={styles.supportLink} href={SALES_PHONE_HREF}>
                Call {SALES_PHONE_DISPLAY}
              </a>
            </span>
          </div>
        </section>
      </div>
    </dialog>
  );
}
