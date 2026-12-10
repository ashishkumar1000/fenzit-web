import { useCallback, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, Info } from "lucide-react";
import type { MemberRow } from "../../companyApi";
import dialogStyles from "../JobSettingsDialog.module.css";
import { RunsNoticeArt } from "./RunsNoticeArt";
import { MessagesArt } from "./MessagesArt";
import notice from "./RunsNotice.module.css";
import styles from "./RunsMessagesCard.module.css";

/**
 * The run's messages, as a strip and a dialog: ten sentences about missing
 * PANs and ESI numbers used to push the month's real numbers up the page.
 * The strip keeps the count and the first line in sight; the dialog holds
 * them all as a memo — the person in bold, the note beneath, room to breathe.
 * Nothing here is editable: a message is an explanation, not a record, so the
 * dialog is a read, one Close.
 */

/** "Asha V: no PAN on the employment record" → the name and the note. A
 *  sentence without that shape reads as one note, with no name to lift. */
function splitMessage(warning: string): { who: string | null; text: string } {
  const at = warning.indexOf(": ");
  if (at > 0 && at <= 60) {
    return { who: warning.slice(0, at), text: warning.slice(at + 2) };
  }
  return { who: null, text: warning };
}

/** What a note is about, from its own words: the chip's colour tells the
 *  owner whether it touches a statutory deduction, tax, or a payment detail
 *  before they read the sentence. */
type NoteTone = "warning" | "info" | "neutral";

function categoryOf(text: string): { label: string; tone: NoteTone } {
  if (/\bESI\b|esic|insurance/i.test(text)) return { label: "ESI", tone: "warning" };
  if (/\bPF\b|provident|\bUAN\b/i.test(text)) return { label: "PF", tone: "warning" };
  if (/\bPAN\b|\bTDS\b|income tax/i.test(text)) return { label: "Tax", tone: "info" };
  if (/bank|account|\bIFSC\b|salary account/i.test(text)) {
    return { label: "Payment", tone: "neutral" };
  }
  return { label: "Note", tone: "neutral" };
}

/** A message names its employee but the run gives no id. Link the name only
 *  when exactly one member carries it — a namesake gets text, never a guess. */
function memberByName(name: string, members: MemberRow[]): MemberRow | null {
  const hits = members.filter((member) => member.name === name);
  return hits.length === 1 ? hits[0] : null;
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

export function RunsMessagesCard({
  warnings,
  members,
}: {
  warnings: string[];
  members: MemberRow[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const attach = useCallback((el: HTMLDialogElement | null) => {
    if (el !== null && !el.open) el.showModal();
  }, []);
  if (warnings.length === 0) return null;
  const close = (): void => {
    dialogRef.current?.close();
    setOpen(false);
  };
  return (
    <>
      <section className={notice.strip} aria-labelledby={titleId}>
        <span className={notice.icon} aria-hidden="true">
          <Info size={18} />
        </span>
        <div className={notice.body}>
          <div className={notice.head}>
            <h3 className={notice.title} id={titleId}>
              Important messages
            </h3>
            <span className={notice.count}>{warnings.length}</span>
          </div>
          <p className={notice.preview}>{warnings[0]}</p>
        </div>
        <RunsNoticeArt kind="messages" />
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
          className={`${dialogStyles.dialog} ${styles.dialog}`}
          aria-labelledby={titleId}
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className={`${dialogStyles.dialogForm} ${styles.body}`}>
            <div className={styles.hero}>
              <div className={styles.heroText}>
                <h3 id={titleId} className={styles.title}>
                  Important messages
                  <span className={notice.count}>{warnings.length}</span>
                </h3>
                <p className={styles.hint}>
                  These notes explain why some amounts were not deducted this month. The totals
                  above already account for this.
                </p>
              </div>
              <div className={styles.heroArt} aria-hidden="true">
                <MessagesArt />
              </div>
            </div>

            <ul className={styles.list}>
              {warnings.map((warning, index) => {
                const { who, text } = splitMessage(warning);
                const member = who !== null ? memberByName(who, members) : null;
                const category = categoryOf(text);
                return (
                  <li key={`${index}-${warning}`} className={styles.note}>
                    <span className={styles.avatar} aria-hidden="true">
                      {who !== null ? initialsOf(who) : <Info size={15} />}
                    </span>
                    <p className={styles.noteText}>
                      {who !== null ? (
                        member !== null ? (
                          <Link
                            to={`/admin/company/employees/${encodeURIComponent(member.userId)}`}
                            className={styles.who}
                          >
                            {who}
                          </Link>
                        ) : (
                          <strong className={styles.who}>{who}</strong>
                        )
                      ) : null}
                      <span className={styles.tag} data-tone={category.tone}>
                        {category.label}
                      </span>
                      <span className={styles.sentence}>{text}</span>
                    </p>
                  </li>
                );
              })}
            </ul>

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
