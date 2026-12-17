import { Lock, Mail, PhoneCall, ShieldCheck } from "lucide-react";
import { LinkButton } from "../../../components/ui/LinkButton";
import { PRICING_AFTER, PRICING_CONTACTS, PRICING_LINKS } from "../pricingCopy";
import styles from "./AfterTrial.module.css";

/** The contact block for a price after the trial. Phone, email and demo all reach the team. */
export function AfterTrial() {
  return (
    <section className={styles.section} aria-labelledby="after-title">
      <div className={styles.card}>
        <p className={styles.badge}>
          <ShieldCheck aria-hidden="true" focusable="false" size={16} />
          {PRICING_AFTER.badge}
        </p>
        <h2 id="after-title" className={styles.title}>
          {PRICING_AFTER.title}
        </h2>
        <p className={styles.text}>{PRICING_AFTER.text}</p>
        <p className={styles.text}>{PRICING_AFTER.prompt}</p>
        <div className={styles.actions}>
          <LinkButton
            href={PRICING_LINKS.phone}
            variant="secondary"
            className={styles.actionButton}
          >
            <PhoneCall
              className={styles.buttonIcon}
              aria-hidden="true"
              focusable="false"
              size={18}
            />
            {PRICING_CONTACTS.phone}
          </LinkButton>
          <LinkButton
            href={PRICING_LINKS.email}
            variant="secondary"
            className={styles.actionButton}
          >
            <Mail className={styles.buttonIcon} aria-hidden="true" focusable="false" size={18} />
            {PRICING_CONTACTS.email}
          </LinkButton>
          <LinkButton to={PRICING_LINKS.bookDemo} variant="primary" className={styles.actionButton}>
            {PRICING_AFTER.demo}
          </LinkButton>
        </div>
        <p className={styles.footnote}>
          <span className={styles.footItem}>
            <Lock aria-hidden="true" focusable="false" size={14} />
            {PRICING_AFTER.footTitle}
          </span>
          <span className={styles.footItem}>
            <ShieldCheck aria-hidden="true" focusable="false" size={14} />
            {PRICING_AFTER.footNote}
          </span>
        </p>
      </div>
    </section>
  );
}
