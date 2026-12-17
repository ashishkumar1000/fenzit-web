import {
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  Clock,
  FileText,
  LayoutDashboard,
  List,
  ListPlus,
  MapPin,
  Navigation,
  UserPlus,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Container } from "../../../components/ui/Container";
import { SectionHeading } from "../../../components/ui/SectionHeading";
import { OwnerMotif } from "./FeaturesOwnerMotifs";
import styles from "./FeaturesOwners.module.css";

type OwnerFeature = {
  text: string;
  icon: LucideIcon;
};

const ITEMS: OwnerFeature[] = [
  { text: "Create a job from a skill, a customer and one or more employees.", icon: ListPlus },
  { text: "See the job list and each job's details, with live status.", icon: List },
  { text: "Save customers, with address search and a map pin.", icon: MapPin },
  { text: "Open directions to a customer's address in one tap.", icon: Navigation },
  { text: "Invite employees and see their skills.", icon: UserPlus },
  { text: "Get live notifications, with a link to the job.", icon: Bell },
  { text: "Get PDF reports for jobs and attendance.", icon: FileText },
  {
    text: "Turn on attendance, with office locations, working hours, weekly offs and holidays.",
    icon: Clock,
  },
  { text: "See who is in today on a live daily dashboard.", icon: LayoutDashboard },
  { text: "See a monthly attendance report for each person.", icon: CalendarDays },
  { text: "Correct a day's attendance, with a record of the change.", icon: CalendarClock },
  {
    text: "Approve, revoke or apply for leave, including on someone's behalf.",
    icon: CalendarCheck,
  },
];

export function FeaturesOwners() {
  return (
    <section id="owners" className={styles.section} aria-labelledby="owners-title">
      <Container>
        <SectionHeading
          id="owners-title"
          title="For owners"
          lead="Create jobs, save customers, and run attendance and leave."
        />
        <ul className={styles.grid} role="list">
          {ITEMS.map((item, index) => (
            <li key={item.text} className={styles.card}>
              <div className={styles.stageWrap} aria-hidden="true">
                <div className={styles.stage}>
                  <OwnerMotif index={index} />
                </div>
                <span className={styles.tile}>
                  <item.icon size={20} aria-hidden="true" focusable="false" />
                </span>
              </div>
              <p className={styles.text}>{item.text}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
