import { ChevronDown } from "lucide-react";
import { PRICING_FAQ, PRICING_SECTIONS } from "../pricingCopy";
import { PricingSectionHead } from "./PricingSectionHead";
import styles from "./PricingFaq.module.css";

/**
 * Native <details> with one shared name keeps one answer open at a time and
 * works without JavaScript. The first answer starts open.
 */
export function PricingFaq() {
  return (
    <section className={styles.section} aria-labelledby="pricing-faq-title">
      <PricingSectionHead id="pricing-faq-title" title={PRICING_SECTIONS.faq} />
      <div className={styles.list}>
        {PRICING_FAQ.map((entry, index) => (
          <details key={entry.key} name="faq" className={styles.item} open={index === 0}>
            <summary className={styles.summary}>
              <span className={styles.question}>{entry.question}</span>
              <ChevronDown className={styles.chevron} aria-hidden="true" focusable="false" />
            </summary>
            <p className={styles.answer}>{entry.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
