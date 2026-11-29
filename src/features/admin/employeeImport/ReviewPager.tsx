import { ChevronLeft, ChevronRight } from "lucide-react";
import styles from "./ReviewPager.module.css";

type Props = {
  page: number;
  pageCount: number;
  from: number;
  to: number;
  total: number;
  onPage: (page: number) => void;
};

/** Explicit paging, so the sticky bar is never the only way to reach the end. */
export function ReviewPager({ page, pageCount, from, to, total, onPage }: Props) {
  return (
    <nav className={styles.pager} aria-label="Rows pages">
      <p className={styles.range} aria-live="polite">
        Showing rows {from}–{to} of {total}
      </p>
      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.button}
          onClick={() => onPage(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <span className={styles.page}>
          Page {page} of {pageCount}
        </span>
        <button
          type="button"
          className={styles.button}
          onClick={() => onPage(page + 1)}
          disabled={page >= pageCount}
          aria-label="Next page"
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
