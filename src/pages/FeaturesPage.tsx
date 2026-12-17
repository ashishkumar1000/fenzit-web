import { FEATURES_PAGE } from "../app/pageMeta";
import { Container } from "../components/ui/Container";
import { StoreBadge } from "../components/ui/StoreBadge";
import { TRIAL_DAYS } from "../config/trial";
import { FeaturesCta } from "../features/features-page/components/FeaturesCta";
import { FeaturesEmployees } from "../features/features-page/components/FeaturesEmployees";
import {
  FeaturesHeroArt,
  FeaturesHeroBackdrop,
} from "../features/features-page/components/FeaturesHeroArt";
import { FeaturesOwners } from "../features/features-page/components/FeaturesOwners";
import { FeaturesPlatform } from "../features/features-page/components/FeaturesPlatform";
import { Footer } from "../features/landing/components/Footer";
import { Header } from "../features/landing/components/Header";
import styles from "./FeaturesPage.module.css";

export function FeaturesPage() {
  return (
    <div className={styles.page}>
      <title>{FEATURES_PAGE.title}</title>
      <Header />
      <main id="main" tabIndex={-1} className={styles.main}>
        <section className={styles.hero} aria-labelledby="features-page-title">
          <div className={styles.backdrop} aria-hidden="true">
            <FeaturesHeroBackdrop />
          </div>
          <div className={styles.heroInner}>
            <Container>
              <div className={styles.heroGrid}>
                <div className={styles.heroCopy}>
                  <p className={styles.eyebrow}>
                    {TRIAL_DAYS} days free · DPIIT Recognised Startup
                  </p>
                  <h1 id="features-page-title" className={styles.title}>
                    Everything Fenzit does <span className={styles.titleAccent}>today</span>
                  </h1>
                  <p className={styles.lead}>
                    Jobs, attendance and leave. Use any one of them on its own, or several together.
                  </p>
                  <div className={styles.heroStores}>
                    <StoreBadge />
                  </div>
                </div>
                <div className={styles.artCard}>
                  <div className={styles.artFrame}>
                    <FeaturesHeroArt />
                  </div>
                </div>
              </div>
            </Container>
          </div>
        </section>
        <FeaturesOwners />
        <FeaturesEmployees />
        <FeaturesPlatform />
        <FeaturesCta />
      </main>
      <Footer />
    </div>
  );
}
