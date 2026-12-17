import { Check, Phone } from "lucide-react";
import { BOOK_DEMO_PAGE } from "../app/pageMeta";
import { Container } from "../components/ui/Container";
import { LinkButton } from "../components/ui/LinkButton";
import { DPIIT_RECOGNITION } from "../config/recognition";
import { SALES_PHONE_DISPLAY, SALES_PHONE_HREF } from "../config/contact";
import { DemoRequestForm } from "../features/landing/components/ContactForms";
import { Footer } from "../features/landing/components/Footer";
import { Header } from "../features/landing/components/Header";
import { DemoRouteIllustration } from "./DemoRouteIllustration";
import styles from "./BookDemoPage.module.css";

/** What the demo covers. Each line is a screen the app has today. */
const AGENDA = [
  "Jobs, dispatch and proof of work",
  "Attendance check-ins with location",
  "Leave requests and approvals",
  "Reports your office actually uses",
];

/** The trial terms shown under the page, as approved in the design. */
const FACTS = [
  "No credit card needed",
  "Your data stays in your account",
  "Cancel or export any time",
];

/**
 * The demo request page: the short agenda on the left, the form in a card on the right.
 * On a phone the card follows the agenda, as it does in the design.
 */
export function BookDemoPage() {
  return (
    <div className={styles.page}>
      <title>{BOOK_DEMO_PAGE.title}</title>
      <Header />
      <main id="main" tabIndex={-1} className={styles.main}>
        <section className={styles.section} aria-labelledby="demo-title">
          <Container>
            <div className={styles.shell}>
              <div className={styles.layout}>
                <div className={styles.intro}>
                  <div className={styles.head}>
                    <h1 id="demo-title" className={styles.title}>
                      Book a demo
                    </h1>
                    <p className={styles.lead}>
                      Tell us about your team. We will reach out to set up a time to show you
                      Fenzit.
                    </p>
                  </div>

                  <div className={styles.agenda}>
                    <h2 className={styles.agendaTitle}>In 30 minutes, we will show you</h2>
                    <ul className={styles.agendaList}>
                      {AGENDA.map((item) => (
                        <li key={item} className={styles.agendaItem}>
                          <span className={styles.tick} aria-hidden="true">
                            <Check className={styles.tickIcon} focusable="false" />
                          </span>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className={styles.illustration}>
                    <DemoRouteIllustration />
                  </div>

                  <div className={styles.callPanel} role="group" aria-labelledby="demo-call-title">
                    <p id="demo-call-title" className={styles.callTitle}>
                      Prefer to talk now?
                    </p>
                    <div className={styles.callRow}>
                      <LinkButton href={SALES_PHONE_HREF} variant="secondary">
                        <Phone className={styles.callIcon} aria-hidden="true" focusable="false" />
                        {SALES_PHONE_DISPLAY}
                      </LinkButton>
                      <span className={styles.callHours}>Mon to Sat, 10am to 7pm IST</span>
                    </div>
                  </div>

                  <p className={styles.recognition}>
                    <span className={styles.recognitionPill}>DPIIT Recognised Startup</span>
                    <span className={styles.recognitionDetail}>
                      Recognition No. {DPIIT_RECOGNITION.certificateNo}
                    </span>
                  </p>
                </div>

                <div className={styles.formBlock}>
                  <section className={styles.card} aria-labelledby="demo-form-title">
                    <div className={styles.cardHead}>
                      <h2 id="demo-form-title" className={styles.cardTitle}>
                        Your details
                      </h2>
                      <p className={styles.cardNote}>We reply within one working day.</p>
                    </div>
                    <DemoRequestForm />
                  </section>
                </div>
              </div>

              <ul className={styles.facts}>
                {FACTS.map((fact) => (
                  <li key={fact} className={styles.fact}>
                    <Check className={styles.factIcon} aria-hidden="true" focusable="false" />
                    {fact}
                  </li>
                ))}
              </ul>
            </div>
          </Container>
        </section>
      </main>
      <Footer />
    </div>
  );
}
