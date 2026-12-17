import { ChevronDown, CircleCheck } from "lucide-react";
import { Link } from "react-router";
import { ATTENDANCE_PAGE } from "../app/pageMeta";
import { Container } from "../components/ui/Container";
import { SectionHeading } from "../components/ui/SectionHeading";
import { StoreBadge } from "../components/ui/StoreBadge";
import { TRIAL_DAYS } from "../config/trial";
import { AttendanceArt } from "../features/attendance/components/AttendanceArt";
import { AttendanceCtaArt } from "../features/attendance/components/AttendanceCtaArt";
import { AttendancePitch } from "../features/attendance/components/AttendancePitch";
import { Footer } from "../features/landing/components/Footer";
import { Header } from "../features/landing/components/Header";
import styles from "./AttendancePage.module.css";

const HERO_POINTS = ["GPS-verified at office locations", "Works standalone or with Fenzit jobs"];

const FAQ_ITEMS = [
  {
    key: "jobs",
    question: "Can I use attendance without the jobs part?",
    answer:
      "Yes. Attendance and leave is switched on separately, so you can use it without creating any jobs.",
  },
  {
    key: "app",
    question: "Do employees need to install an app?",
    answer:
      "Yes. Everyone uses the Fenzit mobile app — Android from Google Play, iPhone from the App Store — and signs in with their phone number.",
  },
  {
    key: "office",
    question: "What if an employee is not at the office?",
    answer:
      "Fenzit checks the phone's location against the office. If an employee is too far from the office, the check-in is not accepted. They see how far away they are.",
  },
  {
    key: "offline",
    question: "Does it work offline?",
    answer: "Not yet. Employees need a mobile connection to check in and for updates.",
  },
  {
    key: "fix",
    question: "What about half days and mistakes?",
    answer:
      "Short days show on the daily dashboard, and you can correct any day's attendance — the change keeps a record.",
  },
];

export function AttendancePage() {
  return (
    <div className={styles.page}>
      <title>{ATTENDANCE_PAGE.title}</title>
      <Header />
      <main id="main" tabIndex={-1} className={styles.main}>
        <section className={styles.hero} aria-labelledby="attendance-title">
          <Container>
            <div className={styles.heroGrid}>
              <div className={styles.heroCopy}>
                <p className={styles.eyebrow}>{TRIAL_DAYS} days free · DPIIT Recognised Startup</p>
                <h1
                  id="attendance-title"
                  className={styles.title}
                  aria-label="Attendance and leave, without the register"
                >
                  Atten&shy;dance and leave, without the register
                </h1>
                <p className={styles.lead}>
                  Your team checks in from their own phones at the office. You see today live, get a
                  clean monthly report, and handle leave in a tap — on its own, or with Fenzit jobs.
                </p>
                <div className={styles.heroStores}>
                  <StoreBadge />
                </div>
                <ul className={styles.heroPoints} role="list">
                  {HERO_POINTS.map((point) => (
                    <li key={point} className={styles.heroPoint}>
                      <CircleCheck
                        className={styles.heroPointIcon}
                        size={18}
                        aria-hidden="true"
                        focusable="false"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className={styles.artCard}>
                <div className={styles.artFrame}>
                  <AttendanceArt />
                </div>
              </div>
            </div>
          </Container>
        </section>

        <AttendancePitch />

        <section id="questions" className={styles.faq} aria-labelledby="faq-title">
          <Container>
            <div className={styles.faqInner}>
              <SectionHeading
                id="faq-title"
                title="Questions"
                lead="Practical answers on setup, the employee app, and keeping attendance accurate."
              />
              <div className={styles.faqList}>
                {FAQ_ITEMS.map((item, index) => (
                  <details key={item.key} className={styles.faqItem} open={index === 0}>
                    <summary className={styles.faqSummary}>
                      <span>{item.question}</span>
                      <ChevronDown
                        className={styles.faqChevron}
                        size={20}
                        aria-hidden="true"
                        focusable="false"
                      />
                    </summary>
                    <p className={styles.faqAnswer}>{item.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </Container>
        </section>

        <section id="get-app" className={styles.cta} aria-labelledby="cta-title">
          <Container>
            <div className={styles.ctaPanel}>
              <AttendanceCtaArt />
              <div className={styles.ctaContent}>
                <h2 id="cta-title" className={styles.ctaTitle}>
                  See it working for your team
                </h2>
                <p className={styles.ctaText}>
                  Download the Fenzit app for Android or iPhone, add your team, and start with{" "}
                  {TRIAL_DAYS} days free.
                </p>
                <div className={styles.ctaStores}>
                  <StoreBadge store="play" />
                  <StoreBadge store="appStore" />
                </div>
                <p className={styles.ctaMore}>
                  <span>Want the whole picture?</span>{" "}
                  <Link className={styles.ctaLink} to="/features">
                    <span className={styles.ctaLinkText}>
                      See the full feature list<span aria-hidden="true">.</span>
                    </span>
                  </Link>
                </p>
              </div>
            </div>
          </Container>
        </section>
      </main>
      <Footer />
    </div>
  );
}
