// eslint-disable-next-line no-restricted-imports -- the fix queue reads each employee's live joining date when it opens; that read is the router's own fetcher loader, not ad-hoc server fetching.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { useFetcher } from "react-router";
import { ArrowRight, CalendarX2, Check, CircleCheck, Wallet } from "lucide-react";
import type { MemberRow } from "../../companyApi";
import { EMPLOYMENT_RESOURCE_PATH } from "../../employmentResource";
import type { EmploymentResource, payrollEmploymentAction } from "../../payrollLoaders";
import { fmtDay } from "../../format";
import type { PayrollRunView, RunSkip, RunSkipReason } from "../../payrollRunApi";
import { Spinner } from "../../../../components/ui/Spinner";
import dialogStyles from "../JobSettingsDialog.module.css";
import { SKIP_LABELS } from "./RunsSummaryCard";
import notice from "./RunsNotice.module.css";
import { RunsNoticeArt } from "./RunsNoticeArt";
import styles from "./RunsSkippedCard.module.css";

/**
 * The run's skipped employees, as a strip and a review dialog rather than a
 * wall of cards: ten missing joining dates used to make the month page a
 * scroll. The strip says how many and why; the dialog is the fix queue. A
 * missing joining date is saved right there (owner only — the employment
 * edit is owner-gated), and a missing structure links to its editor. The two
 * reasons the console cannot touch say so instead of offering a dead link:
 * attendance enrolment is done for the company by the Fenzit team (no screen
 * here creates or edits it), and an empty employment window owes nothing, so
 * that group reads as settled rather than as work left over. The stored run
 * is a snapshot, so a saved row says "run again", never "included".
 */

const GROUP_ORDER = ["missing_join_date", "not_configured", "never_enrolled", "empty_window"];

/** The reason's colour: amber needs a fix here, blue needs setup, grey is
 *  outside this screen, green means nothing was due. The strip's dots and
 *  the dialog's chips share it, so the colour means the same in both. */
type ReasonTone = "warning" | "info" | "neutral" | "done";

const REASON_TONES: Record<string, ReasonTone> = {
  missing_join_date: "warning",
  not_configured: "info",
  never_enrolled: "neutral",
  empty_window: "done",
};

function toneOf(reason: string): ReasonTone {
  return REASON_TONES[reason] ?? "neutral";
}

function groupSkips(skips: RunSkip[]): Array<{ reason: string; items: RunSkip[] }> {
  const byReason = new Map<string, RunSkip[]>();
  for (const skip of skips) {
    const list = byReason.get(skip.reason) ?? [];
    list.push(skip);
    byReason.set(skip.reason, list);
  }
  return [...byReason.entries()]
    .map(([reason, items]) => ({ reason, items }))
    .sort((a, b) => {
      const ai = GROUP_ORDER.indexOf(a.reason);
      const bi = GROUP_ORDER.indexOf(b.reason);
      return (ai === -1 ? GROUP_ORDER.length : ai) - (bi === -1 ? GROUP_ORDER.length : bi);
    });
}

/** The member behind a skip: only the BE's stable id is trusted, so an old
 *  run without one names the person but links nothing. */
function matchedMember(skip: RunSkip, members: MemberRow[]): MemberRow | null {
  if (skip.userId === undefined || skip.userId === "") return null;
  return members.find((member) => member.userId === skip.userId) ?? null;
}

function initialsOf(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) return "?";
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0];
  return letters.toUpperCase();
}

/** The employee's code, when the run's id still resolves to a member. */
function codeOf(member: MemberRow | null): string | null {
  return member !== null && member.employeeCode !== "" ? member.employeeCode : null;
}

/**
 * The two reasons with no screen behind them, said plainly: where the fix
 * happens and what the owner gets after it. Attendance enrolment is set up
 * for the company by the Fenzit team — this console only reads it — so the
 * row says who to ask instead of offering a link that cannot fix anything.
 * An empty window owes nothing, so the row says the month needs no work.
 */
function asideFor(reason: RunSkipReason, canCalculateAgain: boolean): string | null {
  if (reason === "never_enrolled") {
    return canCalculateAgain
      ? "Attendance enrolment is set up by the Fenzit team, not in this console. Ask them to enrol this employee, then calculate again — the new calculation includes them."
      : "Attendance enrolment is set up by the Fenzit team, not in this console. Ask them to enrol this employee; this month cannot be calculated again.";
  }
  if (reason === "empty_window") {
    return "That means no payslip is created and nothing needs fixing — the month falls outside this employee's employment dates.";
  }
  return null;
}

export function RunsSkippedCard({
  run,
  members,
  locked,
  readOnly,
  isOwner,
}: {
  run: PayrollRunView;
  members: MemberRow[];
  locked: boolean;
  readOnly: boolean;
  isOwner: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const attach = useCallback((el: HTMLDialogElement | null) => {
    if (el !== null && !el.open) el.showModal();
  }, []);
  const summary = run.summary;
  if (summary === null || summary.status === "no_employees" || summary.skips.length === 0) {
    return null;
  }
  const groups = groupSkips(summary.skips);
  const canFix = !locked && !readOnly;
  // Only "no salary due" rows: nobody has a record to fix, so the strip drops
  // its warning accent and says so rather than reading as an open task.
  const nothingToFix = summary.skips.every((skip) => skip.reason === "empty_window");
  const close = (): void => {
    dialogRef.current?.close();
    setOpen(false);
  };
  return (
    <>
      <section
        className={notice.strip}
        data-tone={nothingToFix ? "info" : "warning"}
        aria-labelledby="payroll-not-included"
      >
        <span className={notice.icon} aria-hidden="true">
          {nothingToFix ? <CircleCheck size={18} /> : <CalendarX2 size={18} />}
        </span>
        <div className={notice.body}>
          <div className={notice.head}>
            <h3 className={notice.title} id="payroll-not-included">
              Employees left out
            </h3>
            <span className={notice.count}>{summary.skips.length}</span>
          </div>
          <p className={styles.reasons}>
            {groups.map((group, index) => (
              <span key={group.reason} className={styles.reason}>
                {index > 0 ? (
                  <span className={styles.separator} aria-hidden="true">
                    ·
                  </span>
                ) : null}
                <span
                  className={styles.reasonDot}
                  data-tone={toneOf(group.reason)}
                  aria-hidden="true"
                />
                <span className={styles.reasonLabel}>
                  {SKIP_LABELS[group.reason] ?? group.reason}
                </span>
                <span className={styles.reasonCount}>{group.items.length}</span>
              </span>
            ))}
          </p>
          {nothingToFix ? (
            <p className={styles.calm}>Nothing to fix — no pay is owed for this month.</p>
          ) : null}
        </div>
        <RunsNoticeArt kind="skipped" />
        <button
          type="button"
          className={notice.review}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          Review
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </section>

      {open ? (
        <dialog
          ref={attach}
          className={`${dialogStyles.dialog} ${notice.dialogWide}`}
          aria-labelledby={titleId}
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className={dialogStyles.dialogForm}>
            <h3 id={titleId} className={dialogStyles.dialogTitle}>
              Employees left out
            </h3>
            <p className={dialogStyles.dialogHint}>
              {nothingToFix ? (
                <>
                  {summary.skips.length}{" "}
                  {summary.skips.length === 1 ? "employee got" : "employees got"} no payslip this
                  month because no salary was due. Nothing here needs fixing, and the saved
                  calculation stays as it is.
                </>
              ) : (
                <>
                  {summary.skips.length}{" "}
                  {summary.skips.length === 1 ? "employee did" : "employees did"} not get a payslip
                  this month. Fix a record and calculate again to include them — the saved
                  calculation stays as it is.
                </>
              )}
            </p>
            <div className={styles.list}>
              {groups.map((group) => {
                const label = SKIP_LABELS[group.reason] ?? group.reason;
                return (
                  <section key={group.reason} className={styles.group} aria-label={label}>
                    <div className={styles.groupHead}>
                      <span className={styles.groupIcon} aria-hidden="true">
                        {group.reason === "not_configured" ? (
                          <Wallet size={16} />
                        ) : group.reason === "empty_window" ? (
                          <CircleCheck size={16} />
                        ) : (
                          <CalendarX2 size={16} />
                        )}
                      </span>
                      <h4 className={styles.groupTitle} data-tone={toneOf(group.reason)}>
                        {label}
                      </h4>
                      <span className={notice.count}>{group.items.length}</span>
                    </div>
                    <ul className={styles.rows}>
                      {group.items.map((skip) => (
                        <SkippedRow
                          key={skip.userId ?? `${skip.employee}-${skip.reason}`}
                          skip={skip}
                          member={matchedMember(skip, members)}
                          canFix={canFix}
                          isOwner={isOwner}
                        />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
            <div className={dialogStyles.dialogActions}>
              <button type="button" className={dialogStyles.saveButton} onClick={close}>
                Close
              </button>
            </div>
          </div>
        </dialog>
      ) : null}
    </>
  );
}

function SkippedRow({
  skip,
  member,
  canFix,
  isOwner,
}: {
  skip: RunSkip;
  member: MemberRow | null;
  canFix: boolean;
  isOwner: boolean;
}) {
  const code = codeOf(member);
  const userId = skip.userId ?? "";
  const editable = canFix && isOwner && skip.reason === "missing_join_date" && userId !== "";
  const aside = asideFor(skip.reason, canFix);
  return (
    <li className={styles.row}>
      <span className={styles.avatar} aria-hidden="true">
        {initialsOf(skip.employee)}
      </span>
      <div className={styles.who}>
        <span className={styles.name}>
          {member !== null ? (
            <Link
              to={`/admin/company/employees/${encodeURIComponent(member.userId)}`}
              className={styles.nameLink}
            >
              {skip.employee}
            </Link>
          ) : (
            skip.employee
          )}
          {code !== null ? (
            <span className={styles.code} aria-label={`Employee code ${code}`}>
              {code}
            </span>
          ) : null}
        </span>
        {editable ? null : <p className={styles.detail}>{skip.detail}</p>}
        {editable || aside === null ? null : <p className={styles.aside}>{aside}</p>}
      </div>
      {editable ? (
        <JoinDateEditor userId={userId} employee={skip.employee} />
      ) : skip.reason === "not_configured" && canFix && member !== null ? (
        <SkipLink
          to={`/admin/company/payroll?tab=structures&employee=${encodeURIComponent(member.userId)}`}
          label={`Assign salary structure for ${skip.employee}`}
        >
          Assign salary structure
        </SkipLink>
      ) : skip.reason === "missing_join_date" && canFix && !isOwner ? (
        <span className={styles.ownerOnly}>Only the owner can change this</span>
      ) : canFix && (skip.reason === "missing_join_date" || skip.reason === "not_configured") ? (
        // No id on the stored run, or an id this roster does not hold: the
        // record cannot be opened safely, so it stays an explanation rather
        // than a link to an empty editor.
        <span className={styles.ownerOnly}>No employee record to open</span>
      ) : null}
    </li>
  );
}

/** The one fix that happens on another screen: the structure editor, opened
 *  on this employee. Router `Link`, so the console keeps its own navigation. */
function SkipLink({ to, label, children }: { to: string; label: string; children: string }) {
  return (
    <Link to={to} className={styles.link} aria-label={label}>
      {children}
      <ArrowRight size={14} aria-hidden="true" />
    </Link>
  );
}

function JoinDateEditor({ userId, employee }: { userId: string; employee: string }) {
  const save = useFetcher<typeof payrollEmploymentAction>();
  // The run is a snapshot; the record is the truth. Read it when the row
  // mounts so a date saved a moment ago (or from the profile) shows as set
  // instead of offering the edit again.
  const read = useFetcher<EmploymentResource>();
  const [date, setDate] = useState("");
  useEffect(() => {
    if (read.data === undefined && read.state === "idle") {
      void read.load(`${EMPLOYMENT_RESOURCE_PATH}?userId=${encodeURIComponent(userId)}`);
    }
  }, [read, userId]);
  const busy = save.state !== "idle";
  const error = save.data?.state === "error" ? save.data.message : null;
  // What the record holds now: the saved answer wins over the open read.
  const current =
    save.data?.state === "done"
      ? save.data.employment.joinDate
      : read.data?.state === "ok"
        ? read.data.employment.joinDate
        : undefined;
  if (current !== undefined && current !== null) {
    return (
      <p className={styles.fixed} role="status">
        <Check size={16} aria-hidden="true" />
        Joining date set to {fmtDay(current)}. Calculate again to include them.
      </p>
    );
  }
  if (read.data?.state === "not-found") {
    return (
      <span className={styles.ownerOnly}>This employee&rsquo;s record could not be found</span>
    );
  }
  if (read.data === undefined && read.state !== "idle") {
    return (
      <span className={styles.checking} role="status">
        <Spinner size={13} />
        Checking the record…
      </span>
    );
  }
  return (
    <save.Form method="post" action={EMPLOYMENT_RESOURCE_PATH} className={styles.editor}>
      <input type="hidden" name="userId" value={userId} />
      <input
        type="date"
        name="joinDate"
        className={styles.dateInput}
        aria-label={`Joining date for ${employee}`}
        value={date}
        onChange={(event) => setDate(event.target.value)}
        disabled={busy}
      />
      <button type="submit" className={styles.saveButton} disabled={busy || date === ""}>
        {busy ? <Spinner size={13} /> : null}
        {busy ? "Saving…" : "Save"}
      </button>
      {error !== null ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </save.Form>
  );
}
