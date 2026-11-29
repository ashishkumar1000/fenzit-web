import { IssuesGlyph, ListingGlyph, VitalsGlyph } from "../configGlyphs";
import type { Part } from "../configLoaders";
import type { PlayOverview, PlayVitals } from "../playApi";
import { AnomalyBanner } from "./AnomalyBanner";
import { IssuesBody } from "./IssuesBody";
import { ListingBody } from "./ListingBody";
import { PlayCard } from "./PlayCard";
import { ReleasesCard } from "./ReleasesCard";
import { VitalsBody } from "./VitalsBody";
import styles from "./PlayTab.module.css";

/** Play Console tab: synced Google Play data; each endpoint fails only its own cards. */
export function PlayTab({
  overview,
  vitals,
}: {
  overview: Part<PlayOverview>;
  vitals: Part<PlayVitals>;
}) {
  const o = overview.ok ? overview.value : null;
  const v = vitals.ok ? vitals.value : null;
  return (
    <div className={styles.grid}>
      {o?.anomalies.data && o.anomalies.data.length > 0 ? (
        <div className={styles.full}>
          <AnomalyBanner anomalies={o.anomalies.data} />
        </div>
      ) : null}
      <ReleasesCard tracks={o?.tracks ?? null} index={0} />
      <PlayCard
        title="App health"
        subtitle="Android vitals from Google Play, user-perceived"
        glyph={<VitalsGlyph />}
        envelope={v?.vitals ?? null}
        kinds={["vitals", "issues"]}
        index={1}
        wide
      >
        {v ? <VitalsBody vitals={v} /> : null}
      </PlayCard>
      <PlayCard
        title="Top issues"
        subtitle="Crashes and freezes hitting the most users, last 7 days"
        glyph={<IssuesGlyph />}
        envelope={v?.issues ?? null}
        kinds={["vitals", "issues"]}
        index={2}
      >
        {v?.issues.data ? <IssuesBody issues={v.issues.data} /> : null}
      </PlayCard>
      <PlayCard
        title="Store listing"
        subtitle="What people see on the Play Store"
        glyph={<ListingGlyph />}
        envelope={o?.listing ?? null}
        kinds={["tracks", "listing", "anomalies"]}
        index={3}
      >
        {o?.listing.data ? <ListingBody listing={o.listing.data} /> : null}
      </PlayCard>
    </div>
  );
}
