import { StarGlyph } from "../configGlyphs";
import styles from "./Stars.module.css";

/** Five hand-drawn stars, the first `value` filled. The text label is the accessible value. */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className={styles.row} role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarGlyph key={n} size={size} className={n <= value ? styles.on : styles.off} />
      ))}
    </span>
  );
}
