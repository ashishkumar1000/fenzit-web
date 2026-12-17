import { CalendarClock, ListChecks, LocateFixed, PenLine, UserCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Container } from "../../../components/ui/Container";
import { SectionHeading } from "../../../components/ui/SectionHeading";
import { FeaturesTeamArt, FeaturesTeamBackdrop } from "./FeaturesTeamArt";
import styles from "./FeaturesEmployees.module.css";

type EmployeeFeature = {
  text: string;
  icon: LucideIcon;
};

const ITEMS: EmployeeFeature[] = [
  { text: "See today's jobs and the steps for each one.", icon: ListChecks },
  { text: "Record location at the steps that need it.", icon: LocateFixed },
  { text: "Add photos and the customer's signature.", icon: PenLine },
  { text: "Check in and out, and see your own month.", icon: UserCheck },
  { text: "Apply for leave, and see your leave history.", icon: CalendarClock },
];

export function FeaturesEmployees() {
  return (
    <section id="employees" className={styles.band} aria-labelledby="employees-title">
      <div className={styles.backdrop} aria-hidden="true">
        <FeaturesTeamBackdrop />
      </div>
      <div className={styles.inner}>
        <Container>
          <SectionHeading
            id="employees-title"
            title="For employees"
            lead="Today's jobs, proof of work, attendance and leave from the Fenzit app."
          />
          <div className={styles.grid}>
            <ul className={styles.list} role="list">
              {ITEMS.map((item) => (
                <li key={item.text} className={styles.card}>
                  <span className={styles.tile} aria-hidden="true">
                    <item.icon size={20} aria-hidden="true" focusable="false" />
                  </span>
                  <p className={styles.text}>{item.text}</p>
                  <span className={styles.notch} aria-hidden="true" />
                </li>
              ))}
            </ul>
            <div className={styles.artCard}>
              <div className={styles.artFrame}>
                <FeaturesTeamArt />
              </div>
            </div>
          </div>
        </Container>
      </div>
    </section>
  );
}
