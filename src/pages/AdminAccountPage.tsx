import { useLoaderData, useNavigation, useRevalidator } from "react-router";
import type { adminAccountLoader } from "../features/admin/adminAccountLoader";
import { DossierView } from "../features/admin/DossierView";
import { AccountHeroArt } from "../features/admin/components/HeroArt";
import { FlagControls } from "../features/admin/components/FlagControls";
import { LookupFailedNotice } from "../features/admin/components/LookupFailedNotice";
import { SearchForm } from "../features/admin/components/SearchForm";
import { SectionCard } from "../features/admin/components/SectionCard";
import { TableSkeleton } from "../features/admin/components/Table";
import { SkeletonSlot } from "../components/ui/Skeleton";
import frame from "../features/admin/components/BlueBanner.module.css";
import { StaffBand } from "../features/admin/components/StaffBand";
import styles from "./AdminAccountPage.module.css";

const PERSON = "M60 52a14 14 0 1 0 0-28 14 14 0 0 0 0 28ZM34 92a26 24 0 0 1 52 0Z";
const BODY = "M40 52h40a8 8 0 0 1 8 8v28a8 8 0 0 1-8 8H40a8 8 0 0 1-8-8V60a8 8 0 0 1 8-8Z";

/** What the page can change, shown before a search. */
const ACTIONS = [
  {
    title: "Promote to staff",
    detail: "They can open this console and look up any user.",
    tone: styles.blue,
    figure: PERSON,
    badge: "M86 36v16M78 44h16",
  },
  {
    title: "Disable sign-in",
    detail: "They cannot sign in anywhere. Their history is kept.",
    tone: styles.red,
    figure: `${BODY}M44 52V40a16 16 0 0 1 32 0v12h-8V40a8 8 0 0 0-16 0v12Z`,
    badge: "M81 39l10 10M91 39l-10 10",
  },
  {
    title: "Enable sign-in",
    detail: "Turns sign-in back on for a stopped account.",
    tone: styles.green,
    figure: `${BODY}M44 52V34a16 16 0 0 1 32 0h-8a8 8 0 0 0-16 0v18Z`,
    badge: "M79 44l5 5 9-10",
  },
  {
    title: "Demote from staff",
    detail: "They lose access to this console.",
    tone: styles.amber,
    figure: PERSON,
    badge: "M78 44h16",
  },
];

/** The Account section: find a person, then flip their flags — with confirms.
 *  A lookup in flight stands its searching card in after the 300ms delay and
 *  holds it at least 500ms — loading is shown, never faked with old data. */
export function AdminAccountPage() {
  const data = useLoaderData<typeof adminAccountLoader>();
  const revalidator = useRevalidator();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle" || revalidator.state !== "idle";
  const hasQuery = data.state !== "idle";
  const phone = data.state === "found" || data.state === "not-found" ? data.phone : "";

  return (
    <div className={frame.frame}>
      <div className={styles.stack}>
        <StaffBand
          title="Account details"
          subtitle="Manage who is staff and who can sign in."
          art={data.state === "idle" ? <AccountHeroArt /> : undefined}
        >
          <SearchForm
            key={phone === "" ? "idle" : phone}
            action="/admin/account"
            countries={data.countries}
            defaultValue={phone}
            busy={busy}
          />
        </StaffBand>
        <SkeletonSlot
          show={busy && hasQuery}
          className={styles.stack}
          skeleton={
            <SectionCard title="Searching…" headingLevel={2}>
              <TableSkeleton rows={4} />
            </SectionCard>
          }
        >
          <>
            {data.state === "idle" ? (
              <section className={styles.idle} aria-labelledby="account-idle-title">
                <h2 id="account-idle-title" className={styles.idleTitle}>
                  Change what a person can do
                </h2>
                <p className={styles.idleCopy}>
                  Search for a phone number to see that person's access. Every change asks you to
                  confirm first. A staff account can only be demoted here, never disabled.
                </p>
                <ul className={styles.actions} role="list">
                  {ACTIONS.map((action) => (
                    <li key={action.title} className={`${styles.action} ${action.tone}`}>
                      <svg
                        className={styles.picture}
                        viewBox="0 0 120 120"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <circle className={styles.disc} cx={60} cy={60} r={56} />
                        <path className={styles.figure} d={action.figure} />
                        <circle className={styles.badge} cx={86} cy={44} r={18} />
                        <path className={styles.mark} d={action.badge} />
                      </svg>
                      {action.title}
                      <span className={styles.detail}>{action.detail}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {data.state === "not-found" ? (
              <div className={styles.notice} role="status">
                <p className={styles.noticeTitle}>No one has this number</p>
                <p className={styles.noticeCopy}>No one has the number {data.phone}.</p>
              </div>
            ) : null}
            {data.state === "invalid" ? (
              <div className={styles.notice} role="status">
                <p className={styles.noticeTitle}>That number does not look right</p>
                <p className={styles.noticeCopy}>
                  Check the country code and the number, then try again.
                </p>
              </div>
            ) : null}
            {data.state === "error" ? <LookupFailedNotice /> : null}
            {data.state === "found" ? (
              <>
                <FlagControls
                  user={data.dossier.user}
                  isSelf={data.dossier.user.id === data.meUserId}
                  phone={data.phone}
                />
                <DossierView d={data.dossier} />
              </>
            ) : null}
          </>
        </SkeletonSlot>
      </div>
    </div>
  );
}
