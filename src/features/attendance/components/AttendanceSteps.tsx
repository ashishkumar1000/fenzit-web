import { FileText, LayoutDashboard, MapPin, Smartphone } from "lucide-react";
import { Container } from "../../../components/ui/Container";
import { SectionHeading } from "../../../components/ui/SectionHeading";
import styles from "./AttendanceSteps.module.css";

const STEPS = [
  {
    key: "rules",
    label: "Step 01",
    icon: MapPin,
    title: "Set the rules once",
    text: "Office locations, working hours, weekly offs and holidays — attendance runs on your rules, not on memory.",
  },
  {
    key: "checkin",
    label: "Step 02",
    icon: Smartphone,
    title: "Check in from their own phone",
    text: "Employees check in and out in the Fenzit app. The button works inside their office location, so a check-in is GPS-verified.",
  },
  {
    key: "today",
    label: "Step 03",
    icon: LayoutDashboard,
    title: "See today, live",
    text: "A daily dashboard shows who is in, who is on leave and who had a short day — while the day is still on.",
  },
  {
    key: "month",
    label: "Step 04",
    icon: FileText,
    title: "Month-end, already done",
    text: "A monthly attendance report for each person. Need to fix a day? Correct it — the change keeps a record.",
  },
];

/** Four-step walkthrough of how attendance runs in Fenzit (section #how-it-works). */
export function AttendanceSteps() {
  return (
    <section id="how-it-works" className={styles.section} aria-labelledby="how-title">
      <Container>
        <SectionHeading
          id="how-title"
          title="How attendance works in Fenzit"
          lead="Four simple steps from setting your office locations to a clean month-end report."
        />
        <ol className={styles.steps} role="list">
          {STEPS.map((step) => (
            <li key={step.key} className={styles.stepCard}>
              <div className={styles.stepTop}>
                <span className={styles.stepIcon}>
                  <step.icon size={22} aria-hidden="true" focusable="false" />
                </span>
                <span className={styles.stepLabel}>{step.label}</span>
              </div>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepText}>{step.text}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
