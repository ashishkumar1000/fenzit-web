import styles from "./LookupFailedNotice.module.css";
import { LookupFailedArt } from "./LookupFailedArt";

/**
 * The one "lookup failed" notice, shared by Inspect and Account so the two
 * search screens cannot drift apart. The sentence is the information: the
 * drawing beside it is decorative and hidden from screen readers. Neither page
 * retries on its own — the search form above is the recovery — so the notice
 * carries no button.
 */
export function LookupFailedNotice() {
  return (
    <div className={styles.notice} role="alert">
      <div className={styles.artFrame}>
        <LookupFailedArt />
      </div>
      <div className={styles.body}>
        <p className={styles.title}>The lookup failed</p>
        <p className={styles.copy}>The lookup did not go through. Search again.</p>
      </div>
    </div>
  );
}
