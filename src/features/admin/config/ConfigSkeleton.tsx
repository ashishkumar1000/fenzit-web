import { SkeletonBlock } from "../../../components/ui/Skeleton";
import type { ConfigTab } from "./configLoaders";
import styles from "./ConfigSkeleton.module.css";

/** Shaped like the tab that is loading, so nothing jumps when it arrives. */
export function ConfigSkeleton({ tab }: { tab: ConfigTab }) {
  const cards = tab === "play" ? 4 : tab === "mobile" ? 2 : 1;
  return (
    <div
      className={tab === "play" ? styles.gridPlay : styles.grid}
      role="status"
      aria-label="Loading"
    >
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className={i === 0 && tab === "play" ? styles.cardWide : styles.card}>
          <div className={styles.head}>
            <SkeletonBlock width="44px" height="44px" radius="lg" />
            <div className={styles.headText}>
              <SkeletonBlock width="40%" height="18px" />
              <SkeletonBlock width="70%" height="12px" />
            </div>
          </div>
          <SkeletonBlock height={tab === "reviews" ? "120px" : "56px"} radius="lg" />
          <SkeletonBlock height="48px" radius="md" />
          {tab === "reviews" ? <SkeletonBlock height="140px" radius="lg" /> : null}
        </div>
      ))}
    </div>
  );
}
