import type { ComponentType } from "react";
import { ExchangeIcon, HeadsetIcon, NoCardIcon, ShieldIcon } from "../PerkIcons";
import { PRICING_HERO, PRICING_PERKS, type PerkKey } from "../pricingCopy";
import styles from "./PricingHero.module.css";

const PERK_ICONS: Record<PerkKey, ComponentType<{ className?: string }>> = {
  card: NoCardIcon,
  trial: ShieldIcon,
  data: ExchangeIcon,
  support: HeadsetIcon,
};

/** The page title, the trial promise, and the four perks under it. */
export function PricingHero() {
  return (
    <section className={styles.hero} aria-labelledby="pricing-title">
      <h1 id="pricing-title" className={styles.title}>
        {PRICING_HERO.title}
      </h1>
      <p className={styles.lead}>{PRICING_HERO.lead}</p>
      <p className={styles.sub}>{PRICING_HERO.priceNote}</p>
      <ul className={styles.perks} role="list">
        {PRICING_PERKS.map((perk) => {
          const Icon = PERK_ICONS[perk.key];
          return (
            <li key={perk.key} className={styles.perk}>
              <Icon className={styles.perkIcon} />
              <span className={styles.perkText}>
                <span className={styles.perkTitle}>{perk.title}</span>
                <span className={styles.perkDetail}>{perk.detail}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
