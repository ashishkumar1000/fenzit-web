import { LinkButton } from "../../../components/ui/LinkButton";
import { CheckBadgeIcon } from "../PerkIcons";
import { PRICING_CARDS, PRICING_SECTIONS, type PricingCard } from "../pricingCopy";
import { PricingSectionHead } from "./PricingSectionHead";
import styles from "./PlanCards.module.css";

function PlanAction({ card }: { card: PricingCard }) {
  const variant = card.highlighted ? "primary" : "secondary";
  if (card.href !== undefined) {
    return (
      <LinkButton href={card.href} variant={variant} className={styles.actionButton}>
        {card.cta}
      </LinkButton>
    );
  }
  return (
    <LinkButton to={card.to} variant={variant} className={styles.actionButton}>
      {card.cta}
    </LinkButton>
  );
}

/** Three cards that explain the free trial, the price promise and keeping your data. */
export function PlanCards() {
  return (
    <section className={styles.section} aria-labelledby="plans-title">
      <PricingSectionHead
        id="plans-title"
        title={PRICING_SECTIONS.plans}
        lead={PRICING_SECTIONS.plansLead}
      />
      <ul className={styles.grid} role="list">
        {PRICING_CARDS.map((card) => (
          <li
            key={card.key}
            className={card.highlighted ? `${styles.card} ${styles.highlight}` : styles.card}
          >
            {card.highlighted && card.badge ? (
              <span className={styles.badge}>{card.badge}</span>
            ) : null}
            <div className={styles.head}>
              <h3 className={styles.name}>{card.name}</h3>
              <span className={styles.users}>{card.tag}</span>
            </div>
            <p className={styles.summary}>{card.summary}</p>
            <div className={styles.price}>
              <span className={styles.priceValue}>{card.priceValue}</span>
              <span className={styles.priceNote}>{card.priceNote}</span>
            </div>
            <ul className={styles.features} role="list">
              {card.features.map((feature) => (
                <li key={feature} className={styles.feature}>
                  <CheckBadgeIcon className={styles.featureIcon} />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <div className={styles.action}>
              <PlanAction card={card} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
