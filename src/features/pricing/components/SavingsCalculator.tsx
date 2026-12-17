import { useId, useState } from "react";
import { PRICING_CALCULATOR, SLIDER } from "../pricingCopy";
import styles from "./SavingsCalculator.module.css";

/** A truthful trial preview: move the slider to set team size and see what every team gets. */
export function SavingsCalculator() {
  const [members, setMembers] = useState<number>(SLIDER.initial);
  const sliderId = useId();
  const hintId = useId();
  const memberLabel = `${members} ${PRICING_CALCULATOR.memberUnit}`;

  return (
    <section className={styles.section} aria-labelledby="savings-title">
      <div className={styles.layout}>
        <div className={styles.intro}>
          <p className={styles.eyebrow}>{PRICING_CALCULATOR.eyebrow}</p>
          <h2 id="savings-title" className={styles.title}>
            {PRICING_CALCULATOR.title}
          </h2>
          <p id={hintId} className={styles.text}>
            {PRICING_CALCULATOR.text}
          </p>
          <div className={styles.sliderHead}>
            <label htmlFor={sliderId} className={styles.sliderLabel}>
              {PRICING_CALCULATOR.sliderLabel}
            </label>
            <span className={styles.sliderValue}>{memberLabel}</span>
          </div>
          <input
            id={sliderId}
            className={styles.slider}
            type="range"
            min={SLIDER.min}
            max={SLIDER.max}
            step={1}
            value={members}
            aria-valuetext={memberLabel}
            aria-describedby={hintId}
            onChange={(event) => setMembers(Number(event.target.value))}
          />
          <div className={styles.ticks} aria-hidden="true">
            {PRICING_CALCULATOR.ticks.map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>
        </div>

        <dl className={styles.stats}>
          {PRICING_CALCULATOR.stats.map((stat) => (
            <div key={stat.key} className={styles.stat}>
              <dt className={styles.statLabel}>{stat.label}</dt>
              <dd className={styles.statValue}>{stat.value}</dd>
              <dd className={styles.statNote}>{stat.note}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
