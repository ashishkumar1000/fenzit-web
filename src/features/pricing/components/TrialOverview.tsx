import { Clock, Route } from "lucide-react";
import { LinkButton } from "../../../components/ui/LinkButton";
import { CheckBadgeIcon } from "../PerkIcons";
import {
  PRICING_ACTIONS,
  PRICING_LINKS,
  PRICING_SAMPLE,
  PRICING_TRIAL,
  TRIAL_INCLUDES,
} from "../pricingCopy";
import styles from "./TrialOverview.module.css";

/** The free-trial card, with an honest sample panel beside it. */
export function TrialOverview() {
  return (
    <section className={styles.section} aria-labelledby="trial-title">
      <div className={styles.card}>
        <div className={styles.copy}>
          <p className={styles.badge}>
            <span>{PRICING_TRIAL.badge}</span>
            <span className={styles.badgeTier}>{PRICING_TRIAL.badgeNote}</span>
          </p>
          <h2 id="trial-title" className={styles.title}>
            {PRICING_TRIAL.title}
          </h2>
          <p className={styles.text}>{PRICING_TRIAL.text}</p>
          <ul className={styles.features} role="list">
            {TRIAL_INCLUDES.map((feature) => (
              <li key={feature} className={styles.feature}>
                <CheckBadgeIcon className={styles.featureIcon} />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <LinkButton
              to={PRICING_LINKS.features}
              variant="primary"
              className={styles.actionButton}
            >
              {PRICING_ACTIONS.seeFeatures}
            </LinkButton>
            <LinkButton
              to={PRICING_LINKS.bookDemo}
              variant="secondary"
              className={styles.actionButton}
            >
              {PRICING_ACTIONS.bookDemo}
            </LinkButton>
          </div>
        </div>

        <div className={styles.simulator} role="group" aria-label={PRICING_SAMPLE.caption}>
          <div className={styles.simHead}>
            <span className={styles.dots} aria-hidden="true" />
            <span className={styles.simLabel}>{PRICING_SAMPLE.label}</span>
          </div>
          <ul className={styles.rows} role="list">
            {PRICING_SAMPLE.rows.map((row) => {
              const Icon = row.key === "attendance" ? Clock : Route;
              return (
                <li key={row.key} className={styles.row}>
                  <Icon className={styles.rowIcon} aria-hidden="true" focusable="false" />
                  <div className={styles.rowText}>
                    <span className={styles.rowTitle}>{row.title}</span>
                    <span className={styles.rowDetail}>{row.detail}</span>
                  </div>
                  <span className={styles.rowStatus}>{row.status}</span>
                </li>
              );
            })}
          </ul>
          <p className={styles.note}>{PRICING_SAMPLE.note}</p>
        </div>
      </div>
    </section>
  );
}
