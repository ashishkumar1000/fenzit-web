import { Calendar, Check, Clock, Users } from "lucide-react";
import {
  Avatar,
  Card,
  demo,
  PhoneHero,
  Pill,
  ScreenTop,
  Stats,
  type Act,
} from "./AudienceDemoParts";
import styles from "./AudienceDayDemo.module.css";

export type Leave = "none" | "sent" | "ok";

// The five working days up to Tuesday the 22nd; Sunday is off, as in the calendar below.
const PRESENT = [
  ["Thu", 3],
  ["Fri", 2],
  ["Sat", 3],
  ["Mon", 3],
  ["Tue", 2],
] as const;

export function DayOwnerScreen({
  out,
  leave,
  onApprove,
  act,
}: {
  out: boolean;
  leave: Leave;
  onApprove: () => void;
  act: Act;
}) {
  const pending = leave === "sent";
  return (
    <>
      <ScreenTop title="Attendance" sub="Attendance is on · Office: Main branch" />
      <Stats
        items={[
          [Users, "green", out ? 1 : 2, "In right now"],
          [Calendar, "amber", 1, "On leave today"],
          [Clock, "blue", pending ? 1 : 0, "Leave to approve"],
        ]}
      />
      <div className={demo.cols}>
        <div className={demo.col}>
          <Card title="Today">
            <div className={demo.line}>
              <span className={demo.who}>
                <Avatar initials="RK" />
                Ravi
              </span>
              <Pill tone="green">{out ? "Out at 18:02" : "In since 09:28"}</Pill>
            </div>
            <div className={demo.line}>
              <span className={demo.who}>
                <Avatar initials="IS" tone="green" />
                Imran
              </span>
              <Pill tone="green">In since 09:14</Pill>
            </div>
            <div className={demo.line}>
              <span className={demo.who}>
                <Avatar initials="SP" tone="amber" />
                Sana
              </span>
              <Pill tone="amber">On leave</Pill>
            </div>
          </Card>
          <Card title={leave === "none" ? "Leave requests" : "Leave request"}>
            {leave === "none" ? (
              <p className={demo.sub}>Nothing waiting for you.</p>
            ) : (
              <div className={demo.line}>
                <span className={demo.who}>
                  <Avatar initials="RK" />
                  <span>
                    <b>Ravi · 28 Dec</b>
                    <br />
                    Family function
                  </span>
                </span>
                {pending ? (
                  <button
                    type="button"
                    className={styles.approve}
                    onClick={(event) =>
                      act(
                        onApprove,
                        { title: "Leave approved", sub: "Sent to the employee app", Icon: Check },
                        event.currentTarget,
                      )
                    }
                  >
                    Approve
                  </button>
                ) : (
                  <Pill tone="green">Approved</Pill>
                )}
              </div>
            )}
          </Card>
        </div>
        <Card title="Team present, last 5 days" fill>
          <div className={styles.bars}>
            {PRESENT.map(([day, count]) => (
              <div key={day}>
                <i style={{ height: `${count * 32}px` }} />
                {day} · {count}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

export function DayPhoneScreen({
  out,
  leave,
  onCheckOut,
  onApply,
  act,
}: {
  out: boolean;
  leave: Leave;
  onCheckOut: () => void;
  onApply: () => void;
  act: Act;
}) {
  return (
    <>
      <PhoneHero
        title="Hi Ravi"
        sub={out ? "Day done. See you tomorrow." : "Checked in at Main branch, 09:28"}
      />
      <div className={demo.body}>
        <button
          type="button"
          className={styles.punch}
          disabled={out}
          data-next={!out || undefined}
          onClick={(event) =>
            act(
              onCheckOut,
              { title: "Ravi checked out", sub: "18:02 · Main branch", Icon: Clock },
              event.currentTarget,
            )
          }
        >
          {out ? "Checked out" : "Check out"}
        </button>
        <MonthCalendar approved={leave === "ok"} />
        <button
          type="button"
          className={leave === "ok" ? `${styles.apply} ${styles.approved}` : styles.apply}
          disabled={leave !== "none"}
          data-next={leave === "none" || undefined}
          onClick={(event) =>
            act(
              onApply,
              { title: "Ravi applied for leave", sub: "28 Dec · family function", Icon: Calendar },
              event.currentTarget,
            )
          }
        >
          {leave === "none"
            ? "Apply leave for 28 Dec"
            : leave === "sent"
              ? "Waiting for approval"
              : "Leave approved for 28 Dec"}
        </button>
        {leave === "sent" ? (
          <p className={styles.hint}>Now press Approve on the owner's screen.</p>
        ) : null}
      </div>
    </>
  );
}

// A fixed example month (December 2026), so the prerendered page and the browser agree.
function MonthCalendar({ approved }: { approved: boolean }) {
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  return (
    <div
      className={styles.calendar}
      role="img"
      aria-label={`December: today is 22, leave on 11${approved ? " and 28" : ""}, present on the other working days so far`}
    >
      {["M", "T", "W", "T", "F", "S", "S"].map((letter, i) => (
        <b key={i}>{letter}</b>
      ))}
      {/* 1 December is a Tuesday. */}
      <span />
      {days.map((day) => {
        const sunday = new Date(2026, 11, day).getDay() === 0;
        let tone = day <= 22 && !sunday ? styles.present : "";
        if (day === 11 || (day === 28 && approved)) tone = styles.leave;
        if (day === 22) tone = styles.today;
        return (
          <span key={day} className={tone}>
            {day}
          </span>
        );
      })}
    </div>
  );
}
