import { ExternalLink } from "lucide-react";
import startupIndiaLogo from "../../assets/brand/dpiit-startupindia.png";
import { DPIIT_RECOGNITION } from "../../config/recognition";
import styles from "./DpiitBadge.module.css";

type DpiitBadgeProps = {
  /** "chip" is one line for the footer. "card" is the larger trust card with a verify link. */
  variant?: "chip" | "card";
};

/**
 * The company's DPIIT Startup India recognition, with the official DPIIT Startup India lockup
 * and the certificate details. Owner decision 2026-12-16: show the Startup India recognition
 * and its official lockup across the public website.
 */
export function DpiitBadge({ variant = "chip" }: DpiitBadgeProps) {
  const { certificateNo, year, verifyUrl } = DPIIT_RECOGNITION;
  const detail = `Recognition No. ${certificateNo} · ${year}`;

  if (variant === "card") {
    return (
      <article className={styles.card} aria-labelledby="dpiit-card-title">
        <img
          className={styles.cardLogo}
          src={startupIndiaLogo}
          width={400}
          height={151}
          alt="DPIIT Startup India"
        />
        <div className={styles.cardBody}>
          <p id="dpiit-card-title" className={styles.cardTitle}>
            DPIIT Recognised Startup
          </p>
          <p className={styles.detail}>{detail}</p>
          <p className={styles.note}>
            Recognised as a startup by the Department for Promotion of Industry and Internal Trade
            (DPIIT), Government of India.
          </p>
          {verifyUrl && (
            <a className={styles.verify} href={verifyUrl} target="_blank" rel="noopener noreferrer">
              Verify on Startup India
              <ExternalLink className={styles.verifyIcon} aria-hidden="true" focusable="false" />
              <span className={styles.srOnly}> (opens in a new tab)</span>
            </a>
          )}
        </div>
      </article>
    );
  }

  const body = (
    <>
      {/* Decorative beside the chip text, which already names the recognition, so the link's
          accessible name is not duplicated. */}
      <img className={styles.chipLogo} src={startupIndiaLogo} width={400} height={151} alt="" />
      <span className={styles.text}>
        <span className={styles.label}>DPIIT Recognised Startup</span>
        <span className={styles.detail}>{detail}</span>
      </span>
    </>
  );

  if (verifyUrl) {
    return (
      <a
        className={`${styles.chip} ${styles.link}`}
        href={verifyUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        {body}
        <span className={styles.srOnly}> (opens in a new tab)</span>
      </a>
    );
  }

  return <div className={styles.chip}>{body}</div>;
}
