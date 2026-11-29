import { RolloutGlyph } from "../configGlyphs";
import type { Envelope, TrackRow } from "../playApi";
import { headlineRelease, releaseNote, releasePill, sortTracks, trackLabel } from "../playFormat";
import { PlayCard } from "./PlayCard";
import { RolloutPanel } from "./RolloutPanel";
import { StatusPill } from "./StatusPill";
import styles from "./ReleasesCard.module.css";

/** One column per track: what is on it now, its pill, notes and priority; the rollout panel on top. */
export function ReleasesCard({
  tracks,
  index,
}: {
  tracks: Envelope<TrackRow[]> | null;
  index: number;
}) {
  const rows = tracks?.data ? sortTracks(tracks.data) : [];
  return (
    <PlayCard
      title="Releases"
      subtitle="What each Google Play track is serving right now"
      glyph={<RolloutGlyph />}
      envelope={tracks}
      kinds={["tracks", "listing", "anomalies"]}
      index={index}
      wide
    >
      {tracks ? <RolloutPanel tracks={tracks} /> : null}
      <ul className={styles.tracks} aria-label="Tracks">
        {rows.map((row) => (
          <TrackColumn key={row.track} row={row} />
        ))}
      </ul>
    </PlayCard>
  );
}

function TrackColumn({ row }: { row: TrackRow }) {
  const release = headlineRelease(row);
  const isProd = row.track === "production";
  if (release === null) {
    return (
      <li className={styles.trackEmpty}>
        <span className={styles.trackName}>{trackLabel(row.track)}</span>
        <span className={styles.nothing}>Nothing released here</span>
      </li>
    );
  }
  const pill = releasePill(release);
  const note = releaseNote(release);
  const codes = release.versionCodes.join(", ");
  return (
    <li className={isProd ? styles.trackProd : styles.track}>
      <div className={styles.trackTop}>
        <span className={styles.trackName}>{trackLabel(row.track)}</span>
        <StatusPill tone={pill.tone} label={pill.label} />
      </div>
      <p className={styles.version}>
        {release.name ?? "Unnamed release"}
        {codes ? <span className={styles.build}>Build {codes}</span> : null}
      </p>
      {note !== null ? (
        <p className={styles.note}>{note}</p>
      ) : (
        <p className={styles.noNote}>No release notes</p>
      )}
      <dl className={styles.facts}>
        <div>
          <dt className={styles.factLabel}>Update priority</dt>
          <dd className={styles.factValue}>{release.inAppUpdatePriority}</dd>
        </div>
        {row.releases.length > 1 ? (
          <div>
            <dt className={styles.factLabel}>Releases on track</dt>
            <dd className={styles.factValue}>{row.releases.length}</dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}
