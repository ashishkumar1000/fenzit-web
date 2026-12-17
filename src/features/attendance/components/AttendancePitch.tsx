import { BookOpen, CalendarCheck, CircleCheck, History, MessageCircle } from "lucide-react";
import { Container } from "../../../components/ui/Container";
import { SectionHeading } from "../../../components/ui/SectionHeading";
import { AttendanceLeaveArt } from "./AttendanceLeaveArt";
import { AttendanceProblemArt } from "./AttendanceProblemArt";
import { AttendanceSteps } from "./AttendanceSteps";
import styles from "./AttendancePitch.module.css";

const PROBLEMS = [
  {
    key: "register",
    icon: BookOpen,
    title: "Field teams never reach the register",
    text: "The paper register sits at the shop, so field employees never mark their day in it.",
  },
  {
    key: "chat",
    icon: MessageCircle,
    title: "Leave requests disappear in chat",
    text: "Leave requests arrive as WhatsApp messages and get lost in the chat.",
  },
  {
    key: "memory",
    icon: History,
    title: "Month-end is rebuilt from memory",
    text: "At month-end you rebuild who came on which day — from memory.",
  },
];

const LEAVE_POINTS = [
  "Employees apply for leave from the phone and see their own history.",
  "You approve or revoke in a tap — even on someone's behalf.",
  "Leave sits beside attendance, so one view answers both questions.",
];

export function AttendancePitch() {
  return (
    <>
      <section className={styles.problemBand} aria-labelledby="problem-title">
        <Container>
          <div className={styles.problemGrid}>
            <div className={styles.problemContent}>
              <SectionHeading
                id="problem-title"
                title="The register lives at the office. Your team doesn't."
              />
              <ul className={styles.problemList} role="list">
                {PROBLEMS.map((problem) => (
                  <li key={problem.key} className={styles.problemCard}>
                    <span className={styles.problemIcon}>
                      <problem.icon size={20} aria-hidden="true" focusable="false" />
                    </span>
                    <div className={styles.problemBody}>
                      <h3 className={styles.problemTitle}>{problem.title}</h3>
                      <p className={styles.problemText}>{problem.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className={styles.problemArtCard}>
              <div className={styles.problemArtFrame}>
                <AttendanceProblemArt />
              </div>
            </div>
          </div>
        </Container>
      </section>

      <AttendanceSteps />

      <section id="leave" className={styles.leaveBand} aria-labelledby="leave-title">
        <Container>
          <div className={styles.leaveGrid}>
            <div className={styles.leaveInner}>
              <SectionHeading id="leave-title" title="Leave, in the same place" />
              <ul className={styles.leavePoints} role="list">
                {LEAVE_POINTS.map((point) => (
                  <li key={point} className={styles.leavePoint}>
                    <CircleCheck
                      className={styles.leaveCheck}
                      size={20}
                      aria-hidden="true"
                      focusable="false"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <div className={styles.leaveNote}>
                <CalendarCheck
                  className={styles.leaveNoteIcon}
                  size={20}
                  aria-hidden="true"
                  focusable="false"
                />
                <p className={styles.leaveNoteText}>
                  Attendance and leave ship together, but each can be switched on separately.
                </p>
              </div>
            </div>
            <div className={styles.leaveArtCard}>
              <div className={styles.leaveArtFrame}>
                <AttendanceLeaveArt />
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
