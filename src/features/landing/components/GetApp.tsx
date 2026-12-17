import { LinkButton } from "../../../components/ui/LinkButton";
import { StoreBadge } from "../../../components/ui/StoreBadge";
import { Container } from "../../../components/ui/Container";
import { SectionHeading } from "../../../components/ui/SectionHeading";
import downloadQrCode from "../../../assets/brand/download-qr.svg";
import styles from "./GetApp.module.css";

// Only facts true in the product today.
const PERKS: string[] = [
  "Built for owners and employees.",
  "Phone-number sign-in — no usernames.",
  "Every team gets 180 days free.",
];

/** The home-page download panel, where the early-access form used to be. */
export function GetApp() {
  return (
    <section id="get-app" className={styles.section} aria-labelledby="get-app-title">
      <Container>
        <div className={styles.panel}>
          <div className={styles.body}>
            <SectionHeading
              id="get-app-title"
              title="Get the Fenzit app"
              lead="Live on Google Play and the App Store. Every team gets 180 days free."
            />
            <div className={styles.actions}>
              <StoreBadge />
              <LinkButton to="/book-demo" variant="secondary" className={styles.demoCta}>
                Prefer a walkthrough? Book a demo
              </LinkButton>
            </div>
          </div>
          <div className={styles.side}>
            <ul className={styles.perks}>
              {PERKS.map((perk) => (
                <li key={perk} className={styles.perk}>
                  <span className={styles.dot} aria-hidden="true" />
                  {perk}
                </li>
              ))}
            </ul>
            <div className={styles.scan}>
              <img
                className={styles.qr}
                src={downloadQrCode}
                width={37}
                height={37}
                alt="QR code that opens the Fenzit app download page"
                loading="lazy"
              />
              <p className={styles.scanNote}>Scan to install on your phone.</p>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
