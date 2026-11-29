import { Form, Link, useSubmit } from "react-router";
import type { ReviewFilters } from "../reviewsQuery";
import styles from "./ReviewFiltersBar.module.css";

/**
 * Filters as a GET form, so they live in the URL. Star chips and the
 * "Waiting for a reply" switch apply at once; search and build apply on Enter
 * or Apply. The loader cleans every value before it reaches the server.
 */
export function ReviewFiltersBar({ filters }: { filters: ReviewFilters }) {
  const submit = useSubmit();
  const any =
    filters.stars.length > 0 || filters.unreplied || filters.versionCode !== "" || filters.q !== "";
  return (
    <Form
      method="get"
      className={styles.bar}
      // Remount on a new URL so the inputs show what is actually applied.
      key={JSON.stringify(filters)}
      onChange={(e) => {
        const t = e.target;
        if (t instanceof HTMLInputElement && t.type === "checkbox") {
          submit(e.currentTarget, { preventScrollReset: true, replace: true });
        }
      }}
    >
      <input type="hidden" name="tab" value="reviews" />
      <fieldset className={styles.stars}>
        <legend className={styles.legend}>Stars</legend>
        {[5, 4, 3, 2, 1].map((s) => (
          <label key={s} className={styles.chip}>
            <input
              className={styles.check}
              type="checkbox"
              name="stars"
              value={s}
              defaultChecked={filters.stars.includes(s)}
            />
            <span className={styles.chipFace}>{s}★</span>
          </label>
        ))}
      </fieldset>
      <label className={styles.switch}>
        <input
          className={styles.check}
          type="checkbox"
          name="unreplied"
          value="1"
          defaultChecked={filters.unreplied}
        />
        <span className={styles.switchTrack} aria-hidden="true">
          <span className={styles.switchThumb} />
        </span>
        Waiting for a reply
      </label>
      <div className={styles.search}>
        <div className={styles.fieldBox}>
          <label className={styles.floatLabel} htmlFor="reviews-q">
            Search review text
          </label>
          <input
            id="reviews-q"
            className={styles.input}
            type="search"
            name="q"
            maxLength={100}
            defaultValue={filters.q}
          />
        </div>
        <div className={styles.fieldBoxShort}>
          <label className={styles.floatLabel} htmlFor="reviews-version">
            Build number
          </label>
          <input
            id="reviews-version"
            className={styles.input}
            name="version"
            inputMode="numeric"
            maxLength={9}
            defaultValue={filters.versionCode}
          />
        </div>
        <button type="submit" className={styles.apply}>
          Apply
        </button>
        {any ? (
          <Link className={styles.reset} to="?tab=reviews" preventScrollReset replace>
            Clear
          </Link>
        ) : null}
      </div>
    </Form>
  );
}
