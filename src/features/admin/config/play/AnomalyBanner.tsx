import { AnomalyGlyph } from "../configGlyphs";
import type { AnomalyRow } from "../playApi";
import { shortDate } from "../playFormat";
import styles from "./AnomalyBanner.module.css";

const METRIC_NAME: Record<string, string> = {
  crashRateMetricSet: "Crash rate",
  anrRateMetricSet: "ANR rate",
  slowStartRateMetricSet: "Slow starts",
  slowRenderingRateMetricSet: "Slow frames",
  excessiveWakeupRateMetricSet: "Wake-ups",
  stuckBackgroundWakelockRateMetricSet: "Stuck wake locks",
};

/** Shown only when Google Play flagged a sudden spike in the last 28 days. */
export function AnomalyBanner({ anomalies }: { anomalies: AnomalyRow[] }) {
  if (anomalies.length === 0) return null;
  return (
    <section className={styles.banner} role="status" aria-label="Spikes Google Play detected">
      <span className={styles.icon}>
        <AnomalyGlyph />
      </span>
      <div className={styles.text}>
        <p className={styles.title}>
          Google Play spotted {anomalies.length === 1 ? "a spike" : `${anomalies.length} spikes`}
        </p>
        <ul className={styles.list}>
          {anomalies.map((a, i) => (
            <li key={`${a.metricSet}-${i}`}>
              {METRIC_NAME[a.metricSet ?? ""] ?? a.metricSet ?? "A metric"} jumped
              {a.startDate ? ` from ${shortDate(a.startDate)}` : ""}.
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
