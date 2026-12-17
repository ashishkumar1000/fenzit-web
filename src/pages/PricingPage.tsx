import { PRICING_PAGE } from "../app/pageMeta";
import { Container } from "../components/ui/Container";
import { AfterTrial } from "../features/pricing/components/AfterTrial";
import { PlanCards } from "../features/pricing/components/PlanCards";
import { PricingFaq } from "../features/pricing/components/PricingFaq";
import { PricingHero } from "../features/pricing/components/PricingHero";
import { SavingsCalculator } from "../features/pricing/components/SavingsCalculator";
import { TrialOverview } from "../features/pricing/components/TrialOverview";
import { TrialSteps } from "../features/pricing/components/TrialSteps";
import { Footer } from "../features/landing/components/Footer";
import { Header } from "../features/landing/components/Header";
import styles from "./PricingPage.module.css";

/** The public pricing page: the old pricing layout, filled with approved truthful copy. */
export function PricingPage() {
  return (
    <div className={styles.page}>
      <title>{PRICING_PAGE.title}</title>
      <Header />
      <main id="main" tabIndex={-1} className={styles.main}>
        <Container>
          <PricingHero />
          <TrialOverview />
          <TrialSteps />
          <SavingsCalculator />
          <PlanCards />
          <AfterTrial />
          <PricingFaq />
        </Container>
      </main>
      <Footer />
    </div>
  );
}
