import type { ListingPayload } from "../playApi";
import { safeHttpsLink } from "../playFormat";
import styles from "./ListingBody.module.css";

/** The store window: title, short description, contact, reach. Read-only. */
export function ListingBody({ listing }: { listing: ListingPayload }) {
  const main =
    listing.listings.find((l) => l.language === listing.defaultLanguage) ?? listing.listings[0];
  const site = safeHttpsLink(listing.contactWebsite);
  return (
    <div className={styles.wrap}>
      {main ? (
        <div className={styles.preview}>
          <p className={styles.appTitle}>{main.title}</p>
          <p className={styles.short}>{main.shortDescription}</p>
        </div>
      ) : null}
      <dl className={styles.facts}>
        <Fact
          label="Countries"
          value={listing.countries === null ? "—" : String(listing.countries)}
        />
        <Fact label="Languages" value={String(listing.listings.length)} />
        <Fact label="Default language" value={listing.defaultLanguage ?? "—"} />
        <Fact label="Contact email" value={listing.contactEmail ?? "—"} />
        <div className={styles.fact}>
          <dt className={styles.factLabel}>Website</dt>
          <dd className={styles.factValue}>
            {site ? (
              <a className={styles.link} href={site} target="_blank" rel="noopener noreferrer">
                {site.replace(/^https:\/\//, "")}
              </a>
            ) : (
              (listing.contactWebsite ?? "—")
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.fact}>
      <dt className={styles.factLabel}>{label}</dt>
      <dd className={styles.factValue}>{value}</dd>
    </div>
  );
}
