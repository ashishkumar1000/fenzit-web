import { Link } from "react-router";
import { EmptyReviewsGlyph, TabReviewsGlyph } from "../configGlyphs";
import { PlayCard } from "../play/PlayCard";
import type { ReviewsPage } from "../playApi";
import { nextLimit, reviewsHref, type ReviewFilters } from "../reviewsQuery";
import { ReviewFiltersBar } from "./ReviewFiltersBar";
import { ReviewItem } from "./ReviewItem";
import { ReviewsSummaryStrip } from "./ReviewsSummaryStrip";
import styles from "./ReviewsTab.module.css";

/** Reviews tab: synced Play reviews with filters, inline replies and "Show more". */
export function ReviewsTab({ reviews, filters }: { reviews: ReviewsPage; filters: ReviewFilters }) {
  const more = reviews.nextCursor !== null ? nextLimit(filters.limit) : null;
  const filtered =
    filters.stars.length > 0 || filters.unreplied || filters.versionCode !== "" || filters.q !== "";
  return (
    <PlayCard
      title="Play Store reviews"
      subtitle="Google shares reviews with text from the last 7 days; older ones here come from our sync."
      glyph={<TabReviewsGlyph />}
      envelope={{ ...reviews.sync, data: reviews.sync.error === "not_configured" ? null : true }}
      kinds={["reviews"]}
    >
      <ReviewsSummaryStrip summary={reviews.summary} />
      <ReviewFiltersBar filters={filters} />
      {reviews.items.length === 0 ? (
        <div className={styles.empty}>
          <EmptyReviewsGlyph size={120} className={styles.emptyArt} />
          <p className={styles.emptyTitle}>
            {filtered ? "No reviews match these filters" : "No reviews synced yet"}
          </p>
          <p className={styles.emptyText}>
            {filtered
              ? "Try fewer filters, or clear them to see every review."
              : "When people leave reviews on Google Play, they appear here after the next sync."}
          </p>
          {filtered ? (
            <Link className={styles.clear} to="?tab=reviews">
              Clear filters
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <ul className={styles.list} aria-label="Reviews">
            {reviews.items.map((r, i) => (
              <ReviewItem key={r.reviewId} review={r} index={i} />
            ))}
          </ul>
          <div className={styles.footer}>
            <span className={styles.count}>
              Showing {reviews.items.length}
              {reviews.nextCursor !== null ? "+" : ""}
            </span>
            {more !== null ? (
              <Link
                className={styles.more}
                to={reviewsHref({ ...filters, limit: more })}
                preventScrollReset
              >
                Show more
              </Link>
            ) : reviews.nextCursor !== null ? (
              <span className={styles.count}>
                Showing the newest 100. Use filters to find older ones.
              </span>
            ) : null}
          </div>
        </>
      )}
    </PlayCard>
  );
}
