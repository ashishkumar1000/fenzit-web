import type { ReviewsSummary } from "../playApi";
import { Stars } from "./Stars";
import styles from "./ReviewsSummaryStrip.module.css";

/** The last 90 days of synced reviews: count, average, waiting for a reply, star spread. */
export function ReviewsSummaryStrip({ summary }: { summary: ReviewsSummary }) {
  const most = Math.max(...summary.byStar, 1);
  return (
    <div className={styles.strip}>
      <div className={styles.headline}>
        <span className={styles.avg}>
          {summary.avgStars === null ? "—" : summary.avgStars.toFixed(1)}
        </span>
        <div className={styles.avgSide}>
          <Stars value={Math.round(summary.avgStars ?? 0)} size={18} />
          <span className={styles.caption}>Average of synced reviews, last 90 days</span>
        </div>
      </div>
      <dl className={styles.numbers}>
        <div className={styles.number}>
          <dt className={styles.numLabel}>Reviews</dt>
          <dd className={styles.numValue}>{summary.count.toLocaleString("en-IN")}</dd>
        </div>
        <div className={summary.unreplied > 0 ? styles.numberHot : styles.number}>
          <dt className={styles.numLabel}>Waiting for a reply</dt>
          <dd className={styles.numValue}>{summary.unreplied.toLocaleString("en-IN")}</dd>
        </div>
      </dl>
      <ul className={styles.bars} aria-label="Reviews by star rating">
        {[5, 4, 3, 2, 1].map((star) => {
          const n = summary.byStar[star - 1] ?? 0;
          return (
            <li key={star} className={styles.barRow}>
              <span className={styles.barLabel}>{star}★</span>
              <span className={styles.barTrack} aria-hidden="true">
                <span
                  className={styles.barFill}
                  style={{
                    ["--w" as string]: `${(n / most) * 100}%`,
                    ["--d" as string]: `${(5 - star) * 60}ms`,
                  }}
                />
              </span>
              <span className={styles.barCount}>
                {n}
                <span className={styles.visuallyHidden}>
                  {" "}
                  {n === 1 ? "review" : "reviews"} with {star} {star === 1 ? "star" : "stars"}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
