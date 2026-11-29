import type { ReactNode } from "react";
import { EmptyLockedGlyph } from "../configGlyphs";
import type { Envelope } from "../playApi";
import { SyncStamp } from "./SyncStamp";
import type { SyncKind } from "../playApi";
import styles from "./PlayCard.module.css";

/**
 * A Play tab card: glyph tile, title, freshness stamp with Refresh, and the
 * envelope's empty / error states in place of the body. `children` renders
 * only when there is data to show.
 */
export function PlayCard({
  title,
  subtitle,
  glyph,
  envelope,
  kinds,
  index = 0,
  wide = false,
  children,
}: {
  title: string;
  subtitle?: string;
  glyph: ReactNode;
  /** null = this card's endpoint failed to load. */
  envelope: Pick<Envelope<unknown>, "data" | "fetchedAt" | "stale" | "error"> | null;
  kinds: SyncKind[];
  index?: number;
  wide?: boolean;
  children: ReactNode;
}) {
  const headingId = `play-${kinds[0]}-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <section
      className={wide ? styles.cardWide : styles.card}
      style={{ ["--i" as string]: index }}
      aria-labelledby={headingId}
    >
      <header className={styles.head}>
        <span className={styles.tile}>{glyph}</span>
        <div className={styles.headText}>
          <h3 id={headingId} className={styles.title}>
            {title}
          </h3>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        </div>
        {envelope !== null && envelope.error !== "not_configured" ? (
          <SyncStamp fetchedAt={envelope.fetchedAt} stale={envelope.stale} kinds={kinds} />
        ) : null}
      </header>
      <div className={styles.body}>{bodyFor(envelope, children)}</div>
    </section>
  );
}

function bodyFor(envelope: Parameters<typeof PlayCard>[0]["envelope"], children: ReactNode) {
  if (envelope === null) {
    return (
      <Empty title="Could not load this card">
        Check your connection, then use Refresh or reload the page.
      </Empty>
    );
  }
  if (envelope.error === "not_configured") {
    return (
      <Empty title="Google Play access is not set up" locked>
        The server has no Play service account yet. Once it is added, this fills in after the next
        sync.
      </Empty>
    );
  }
  if (envelope.data === null) {
    if (envelope.error === "permission") {
      return (
        <Empty title="The Play account can't read this" locked>
          Give the service account the right permission in Play Console, then refresh.
        </Empty>
      );
    }
    if (envelope.error === "unavailable") {
      return (
        <Empty title="Google Play did not answer">
          The last sync could not reach Google Play. Try Refresh in a minute.
        </Empty>
      );
    }
    return (
      <Empty title="Not synced yet">This syncs every night. Use Refresh to fetch it now.</Empty>
    );
  }
  return (
    <>
      {envelope.error !== null ? (
        <p className={styles.warn} role="status">
          The last sync failed, so this shows older data.
        </p>
      ) : null}
      {children}
    </>
  );
}

function Empty({
  title,
  locked = false,
  children,
}: {
  title: string;
  locked?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      {locked ? <EmptyLockedGlyph size={96} className={styles.emptyArt} /> : null}
      <p className={styles.emptyTitle}>{title}</p>
      <p className={styles.emptyText}>{children}</p>
    </div>
  );
}
