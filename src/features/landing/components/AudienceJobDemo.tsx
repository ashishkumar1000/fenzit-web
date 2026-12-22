import { Briefcase, Camera, Check, FileText, MapPin, PenLine, Users, Wrench } from "lucide-react";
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
import styles from "./AudienceJobDemo.module.css";

export const JOB_STEPS = [
  { label: "Reached the site", done: "Ravi reached the site", time: "10:05", Icon: MapPin },
  {
    label: "Add a before photo",
    done: "Before photo added",
    time: "10:12",
    Icon: Camera,
    photo: "before",
  },
  { label: "Repair the AC", done: "Repair marked done", time: "10:58", Icon: Wrench },
  {
    label: "Add an after photo",
    done: "After photo added",
    time: "11:03",
    Icon: Camera,
    photo: "after",
  },
  { label: "Customer signs", done: "Customer signed", time: "11:06", Icon: PenLine, signed: true },
];

export function JobOwnerScreen({ done, fresh }: { done: number; fresh: boolean }) {
  const full = done === JOB_STEPS.length;
  return (
    <>
      <ScreenTop title="Good morning, Anita" sub="Tuesday, 22 December" />
      <Stats
        items={[
          [Briefcase, "blue", 3, "Jobs today"],
          [Check, "green", full ? 2 : 1, "Completed"],
          [Users, "amber", "2/3", "Team present"],
        ]}
      />
      <div className={demo.cols}>
        <div className={demo.col}>
          <Card>
            <div className={styles.job}>
              <span
                className={full ? `${styles.ring} ${styles.ringDone}` : styles.ring}
                style={
                  { "--progress": `${(done / JOB_STEPS.length) * 100}%` } as React.CSSProperties
                }
              >
                <b>
                  {done}/{JOB_STEPS.length}
                </b>
              </span>
              <div>
                <p className={demo.cardTitle}>AC repair, Mehta residence</p>
                <p className={demo.sub}>Skill: AC repair</p>
                <div className={styles.faces}>
                  <Avatar initials="RK" />
                  <Avatar initials="IS" tone="green" />
                  <Pill tone={full ? "green" : "blue"}>{full ? "Completed" : "In progress"}</Pill>
                </div>
              </div>
            </div>
          </Card>
          <Card title="Activity">
            <ul className={styles.feed}>
              {JOB_STEPS.slice(0, done)
                .map((step, i) => (
                  <li key={step.done} className={fresh && i === done - 1 ? styles.new : undefined}>
                    <span>{step.done}</span>
                    <time>{step.time}</time>
                  </li>
                ))
                .reverse()}
            </ul>
          </Card>
        </div>
        <div className={demo.col}>
          <Card>
            <SiteMap full={full} />
            <div className={demo.line}>
              <b>Mehta residence</b>
              <Pill tone={full ? "green" : "blue"}>{full ? "Job done" : "Ravi on site"}</Pill>
            </div>
          </Card>
          <Card>
            <div className={demo.line}>
              <span>CCTV install, Gupta Stores</span>
              <Pill tone="amber">Assigned</Pill>
            </div>
            <div className={demo.line}>
              <span>Purifier service, Khan home</span>
              <Pill tone="green">Completed</Pill>
            </div>
          </Card>
          {full ? (
            <div className={styles.report}>
              <FileText aria-hidden="true" />
              <p>
                <b>PDF report ready</b>
                <span>With photos and signature</span>
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

export function JobPhoneScreen({
  done,
  onStep,
  act,
}: {
  done: number;
  onStep: () => void;
  act: Act;
}) {
  const full = done === JOB_STEPS.length;
  return (
    <>
      <PhoneHero title="Mehta residence" sub="AC repair · today, 10:00">
        <div className={styles.meter} aria-hidden="true">
          <i style={{ width: `${(done / JOB_STEPS.length) * 100}%` }} />
        </div>
      </PhoneHero>
      <div className={demo.body}>
        {JOB_STEPS.map((step, i) => {
          const ok = i < done;
          const next = i === done;
          const Icon = ok ? Check : step.Icon;
          return (
            <button
              key={step.label}
              type="button"
              className={`${styles.step} ${ok ? styles.ok : ""} ${next ? styles.next : ""}`}
              disabled={!next}
              data-next={next || undefined}
              onClick={(event) =>
                act(
                  onStep,
                  {
                    title: step.done,
                    sub:
                      i === JOB_STEPS.length - 1
                        ? "Job completed, report ready"
                        : "Mehta residence",
                    Icon: step.Icon,
                  },
                  event.currentTarget,
                )
              }
            >
              <span className={`${demo.tile} ${ok ? demo.green : demo.blue}`}>
                <Icon aria-hidden="true" />
              </span>
              <span>{step.label}</span>
              {ok ? <span className={styles.hidden}>Done</span> : null}
              <span className={styles.end}>
                {next ? <span className={styles.tap}>Tap</span> : null}
                {ok && step.photo ? <Photo after={step.photo === "after"} /> : null}
                {ok && step.signed ? <Signature /> : null}
              </span>
            </button>
          );
        })}
        <p className={styles.hint}>
          {full ? "Job done. The owner already has it." : "Tap the highlighted step"}
        </p>
      </div>
    </>
  );
}

function SiteMap({ full }: { full: boolean }) {
  const pin = full ? `${styles.pin} ${styles.pinDone}` : styles.pin;
  return (
    <svg
      className={styles.map}
      viewBox="0 0 320 172"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="Map from main branch to job site"
    >
      <rect className={styles.land} width="320" height="172" />
      <path className={styles.water} d="M0 132C70 110 120 170 200 142S290 112 320 122V172H0Z" />
      <rect className={styles.park} x="200" y="14" width="86" height="52" rx="14" />
      <path
        className={styles.road}
        d="M0 40H190L232 96H320M70 0V140M150 0L140 172M0 96H150M258 0V172"
      />
      <path className={styles.route} d="M70 96H146L150 40H190L232 96" />
      <circle className={styles.office} cx="70" cy="96" r="8" />
      <circle className={`${pin} ${styles.halo}`} cx="232" cy="96" r="14" />
      <circle className={pin} cx="232" cy="96" r="14" />
      <text className={styles.pinText} x="232" y="100" textAnchor="middle">
        RK
      </text>
    </svg>
  );
}

function Photo({ after }: { after: boolean }) {
  return (
    <svg
      className={styles.photo}
      viewBox="0 0 54 36"
      role="img"
      aria-label={after ? "after photo" : "before photo"}
    >
      <rect className={after ? styles.photoAfter : styles.photoBefore} width="54" height="36" />
      <rect className={styles.unit} x="7" y="7" width="40" height="13" rx="4" />
      <path
        className={styles.unitLines}
        d={
          after
            ? "M12 16h30M15 24q3 4 0 8M27 24q3 4 0 8M39 24q3 4 0 8"
            : "M12 16h30M17 23v5M36 23v8"
        }
      />
    </svg>
  );
}

function Signature() {
  return (
    <svg className={styles.signature} viewBox="0 0 70 26" role="img" aria-label="signature">
      <path d="M3 19C10 3 15 2 14 14s5 9 11 0 7-4 6 3 7 4 12-4 5 0 4 4 8 1 17-5" />
    </svg>
  );
}
