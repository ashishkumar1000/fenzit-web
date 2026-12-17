import { Link } from "react-router";
import { Container } from "../../../components/ui/Container";
import { StoreBadge } from "../../../components/ui/StoreBadge";
import { TRIAL_DAYS } from "../../../config/trial";
import { FeaturesCtaArt } from "./FeaturesCtaArt";
import styles from "./FeaturesCta.module.css";

const LINKS = [
  { to: "/attendance", label: "See attendance and leave in detail" },
  { to: "/field-job-tracking", label: "Track field jobs live" },
  { to: "/pricing", label: "See pricing" },
];

export function FeaturesCta() {
  return (
    <section id="get-app" className={styles.cta} aria-labelledby="cta-title">
      <Container>
        <div className={styles.panel}>
          <FeaturesCtaArt />
          <div className={styles.content}>
            <h2 id="cta-title" className={styles.title}>
              See it working for your team
            </h2>
            <p className={styles.text}>
              Download the Fenzit app for Android or iPhone, add your team, and start with{" "}
              {TRIAL_DAYS} days free.
            </p>
            <div className={styles.stores}>
              <StoreBadge store="play" />
              <StoreBadge store="appStore" />
            </div>
            <ul className={styles.links} role="list">
              {LINKS.map((link) => (
                <li key={link.to} className={styles.linkItem}>
                  <Link className={styles.link} to={link.to}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Container>
    </section>
  );
}
