import styles from "./SkipLink.module.css";

/** First stop for keyboard and screen-reader users on public pages: skips the shared
 * header and navigation, and lands on the page's main landmark. Hidden until focused. */
export function SkipLink() {
  return (
    <a className={styles.skipLink} href="#main">
      Skip to main content
    </a>
  );
}
