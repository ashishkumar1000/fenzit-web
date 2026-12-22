// Both effects are DOM work (focus, a toast timer), not data loading.
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { useEffect, useRef, useState } from "react";
import { Briefcase, Calendar, Check, FileText, House, User, Users } from "lucide-react";
import { Container } from "../../../components/ui/Container";
import { SectionHeading } from "../../../components/ui/SectionHeading";
import { JourneyArt } from "./AudienceArt";
import { AudienceCards } from "./AudienceCards";
import { DayOwnerScreen, DayPhoneScreen, type Leave } from "./AudienceDayDemo";
import { demo, type Act, type DemoToast } from "./AudienceDemoParts";
import { JOB_STEPS, JobOwnerScreen, JobPhoneScreen } from "./AudienceJobDemo";
import styles from "./Audience.module.css";

const START = { done: 2, out: false, leave: "none" as Leave };

/** The owners/employees split: a tappable employee phone that updates the owner's screen. */
export function Audience() {
  const [scene, setScene] = useState<"job" | "day">("job");
  const [data, setData] = useState(START);
  const [toast, setToast] = useState<DemoToast | null>(null);
  const focusRoot = useRef<HTMLElement | null>(null);

  // The tapped button disables or disappears, so keep focus on the same side of the demo.
  useEffect(() => {
    const root = focusRoot.current;
    focusRoot.current = null;
    if (!root) return;
    (root.querySelector<HTMLElement>("[data-next]") ?? root).focus({ preventScroll: true });
  }, [data]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  const act: Act = (change, message, source) => {
    focusRoot.current = source.closest<HTMLElement>("[data-focus-root]");
    change();
    setToast(message);
  };

  const pick = (next: "job" | "day") => {
    setScene(next);
    setToast(null);
  };

  const stories = [
    {
      key: "job",
      Icon: Briefcase,
      title: "Job",
      about: "From site visit to PDF report",
      done: data.done,
      total: JOB_STEPS.length,
    },
    {
      key: "day",
      Icon: Calendar,
      title: "Attendance & leave",
      about: "From check-out to leave approval",
      done: Number(data.out) + Number(data.leave !== "none") + Number(data.leave === "ok"),
      total: 3,
    },
  ] as const;

  return (
    <section className={styles.section} aria-labelledby="audience-title">
      <Container>
        <div className={styles.intro}>
          <SectionHeading
            id="audience-title"
            title="You set the job. Watch it get done."
            lead="Built for owners and employees. Tap the phone and see the owner's screen update."
          />
          <JourneyArt />
        </div>

        {/* Story tabs: each says what it shows and fills up as the visitor taps through it. */}
        <div className={styles.stories} role="group" aria-label="Demo">
          {stories.map(({ key, Icon, title, about, done, total }) => (
            <button key={key} type="button" aria-pressed={scene === key} onClick={() => pick(key)}>
              <Icon aria-hidden="true" />
              <span className={styles.storyText}>
                <b>{title}</b>
                <span>{about}</span>
              </span>
              <span className={styles.count}>
                {done} of {total}
              </span>
              <span className={styles.progress} aria-hidden="true">
                <i style={{ width: `${(done / total) * 100}%` }} />
              </span>
            </button>
          ))}
        </div>

        <div className={styles.stage}>
          {/* Phone first: it is what the visitor taps, and on small screens it sits on top. */}
          <div className={styles.phone} role="group" aria-label="Employee app">
            <div className={styles.screen}>
              <span className={styles.island} aria-hidden="true" />
              <div className={styles.phoneBody} data-focus-root tabIndex={-1}>
                {scene === "job" ? (
                  <JobPhoneScreen
                    done={data.done}
                    onStep={() => setData((d) => ({ ...d, done: d.done + 1 }))}
                    act={act}
                  />
                ) : (
                  <DayPhoneScreen
                    out={data.out}
                    leave={data.leave}
                    onCheckOut={() => setData((d) => ({ ...d, out: true }))}
                    onApply={() => setData((d) => ({ ...d, leave: "sent" }))}
                    act={act}
                  />
                )}
              </div>
              <div className={styles.tabs} aria-hidden="true">
                <span className={scene === "job" ? styles.on : undefined}>
                  <Briefcase />
                  Jobs
                </span>
                <span className={scene === "day" ? styles.on : undefined}>
                  <Calendar />
                  Attendance
                </span>
                <span>
                  <User />
                  Me
                </span>
              </div>
            </div>
          </div>

          <div className={styles.window} role="group" aria-label="Owner dashboard">
            <div className={styles.rail} aria-hidden="true">
              <b>
                <Check />
              </b>
              {[House, Briefcase, Users, Calendar, FileText].map((Icon, i) => (
                <span
                  key={i}
                  className={i === (scene === "job" ? 1 : 3) ? styles.current : undefined}
                >
                  <Icon />
                </span>
              ))}
            </div>
            <div className={styles.main} data-focus-root tabIndex={-1}>
              {scene === "job" ? (
                <JobOwnerScreen done={data.done} fresh={toast !== null} />
              ) : (
                <DayOwnerScreen
                  out={data.out}
                  leave={data.leave}
                  onApprove={() => setData((d) => ({ ...d, leave: "ok" }))}
                  act={act}
                />
              )}
            </div>
          </div>

          <div className={styles.toastSlot} role="status">
            {toast ? (
              <div className={styles.toast}>
                <span className={`${demo.tile} ${demo.green}`}>
                  <toast.Icon aria-hidden="true" />
                </span>
                <p>
                  <b>{toast.title}</b>
                  <span>{toast.sub}</span>
                </p>
              </div>
            ) : null}
          </div>
        </div>

        <AudienceCards />
      </Container>
    </section>
  );
}
