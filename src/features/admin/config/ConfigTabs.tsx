import type { ReactNode } from "react";
import { Link } from "react-router";
import { revealTab } from "../components/Tabs";
import { TabMobileGlyph, TabPlayGlyph, TabReviewsGlyph, TabSupportGlyph } from "./configGlyphs";
import type { ConfigTab } from "./configLoaders";
import styles from "./ConfigTabs.module.css";

const TABS: Array<{ value: ConfigTab; label: string; glyph: ReactNode }> = [
  { value: "mobile", label: "Mobile apps", glyph: <TabMobileGlyph size={20} /> },
  { value: "play", label: "Play Console", glyph: <TabPlayGlyph size={20} /> },
  { value: "reviews", label: "Reviews", glyph: <TabReviewsGlyph size={20} /> },
  { value: "support", label: "Support", glyph: <TabSupportGlyph size={20} /> },
];

/**
 * The page's tab strip as real links (`?tab=`), like the house Tabs, with a
 * glyph per tab and the active one underlined. Scrolls
 * sideways inside itself on a narrow phone; the page never does.
 */
export function ConfigTabs({ current }: { current: ConfigTab }) {
  return (
    <nav className={styles.bar} aria-label="App settings sections">
      <div className={styles.rail}>
        {TABS.map((tab) => (
          <Link
            key={tab.value}
            to={tab.value === "mobile" ? "?" : `?tab=${tab.value}`}
            className={tab.value === current ? styles.tabActive : styles.tab}
            aria-current={tab.value === current ? "page" : undefined}
            ref={tab.value === current ? revealTab : undefined}
            onFocus={(event) => revealTab(event.currentTarget)}
            preventScrollReset
          >
            {tab.glyph}
            {tab.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
