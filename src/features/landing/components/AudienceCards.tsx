import { Briefcase, Calendar, Camera, Clock, FileText, MapPin } from "lucide-react";
import { EmployeeArt, OwnerArt } from "./AudienceArt";
import styles from "./AudienceCards.module.css";

const GROUPS = [
  {
    title: "For owners",
    Art: OwnerArt,
    points: [
      [Briefcase, "Create jobs and assign the right skill and team."],
      [MapPin, "Turn on attendance, set office locations and approve leave."],
      [FileText, "See live job status, and get PDF reports."],
    ],
  },
  {
    title: "For employees",
    Art: EmployeeArt,
    points: [
      [Clock, "Check in and out, and see your own month."],
      [Calendar, "Apply for leave from your phone."],
      [
        Camera,
        "See today's jobs, and mark each step done with photos and the customer's signature.",
      ],
    ],
  },
] as const;

/** One joined panel: the two roles face each other, each with its own drawing. */
export function AudienceCards() {
  return (
    <div className={styles.panel}>
      {GROUPS.map((group) => (
        <article key={group.title} className={styles.role}>
          <group.Art />
          <div>
            <h3 className={styles.title}>{group.title}</h3>
            <ul className={styles.list}>
              {group.points.map(([Icon, point]) => (
                <li key={point}>
                  <Icon aria-hidden="true" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </article>
      ))}
    </div>
  );
}
