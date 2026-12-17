import { useRef, useState } from "react";
import { Check, ChevronDown, Copy, Mail, Phone } from "lucide-react";
import { LinkButton } from "../components/ui/LinkButton";
import { SectionCard } from "../features/admin/components/SectionCard";
import { COPY_FEEDBACK_MS } from "../features/admin/components/CopyPhoneButton";
import { CONTACT_EMAIL, SALES_PHONE_DISPLAY, SALES_PHONE_HREF } from "../config/contact";
import { BlueBanner } from "../features/admin/components/BlueBanner";
import { HelpCardArt } from "../features/admin/components/CardArt";
import { HelpArt } from "../features/admin/components/BannerArt";
import styles from "./AdminHelpPage.module.css";

/**
 * The console's Help & Support page (design 2026-11-27): the two ways to
 * reach the Fenzit team, the questions support answers most, and one last
 * way out. Every question describes a screen that exists today, including
 * the live Settings page.
 */

const FAQS: Array<{ question: string; answer: string }> = [
  {
    question: "How do I add someone to my team?",
    answer:
      "Open Employees and choose Add Employee. They sign in with their phone number and a one-time code.",
  },
  {
    question: "How do I assign a job?",
    answer:
      "Open Jobs and create a job, or choose Assign Job on an employee's profile to pick them in advance.",
  },
  {
    question: "Why can a salary not be set?",
    answer:
      "A salary structure comes first. Open the employee's Salary tab and choose Manage salary, then add the components — the monthly total is calculated for you.",
  },
  {
    question: "How do attendance and leave work?",
    answer:
      "Employees mark attendance in the Fenzit app. Leave requests appear under Leave for the owner or manager to approve.",
  },
  {
    question: "Can I change company settings?",
    answer:
      "Open Settings. Under Profile, you can change your own details, and an owner can change the company logo and company details such as name, address, UPI ID and GSTIN. Owners can also choose what employees can use in the Fenzit app. If you need a change you cannot make there, write to us and we will help.",
  },
  {
    question: "Where can I see payslips?",
    answer: "Each employee's Salary tab lists the payslips generated for them.",
  },
];

type CopyStatus = "idle" | "copied" | "error";

/** The contact card's copy control — a sibling of the mailto/tel link (never
 *  nested inside it: a click must copy, not navigate). The icon swaps to a
 *  check while a polite live region announces the outcome; a refused or
 *  unavailable clipboard leaves the value in a visible manual-copy message.
 *  The accessible name stays stable so the control never loses its purpose. */
function CopyContactButton({
  value,
  label,
  copiedMessage,
}: {
  value: string;
  label: string;
  copiedMessage: string;
}) {
  const [status, setStatus] = useState<CopyStatus>("idle");
  // A second click inside the reset window must not inherit the first
  // click's timer — the "Copied" state would flip off while it is still
  // fresh (BMAD review 2026-11-28).
  const timerRef = useRef<number | undefined>(undefined);
  const showStatus = (next: CopyStatus) => {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    setStatus(next);
    if (next === "copied") {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = undefined;
        setStatus("idle");
      }, COPY_FEEDBACK_MS);
    }
  };
  const copy = async () => {
    try {
      const clipboard = navigator.clipboard;
      if (!clipboard?.writeText) throw new Error("Clipboard unavailable");
      await clipboard.writeText(value);
      showStatus("copied");
    } catch {
      showStatus("error");
    }
  };
  return (
    <>
      <button
        type="button"
        className={styles.copyButton}
        data-status={status}
        onClick={() => void copy()}
        aria-label={label}
        title={label}
      >
        {status === "copied" ? (
          <Check size={15} strokeWidth={2} aria-hidden="true" />
        ) : (
          <Copy size={15} strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
      <span
        className={status === "error" ? styles.copyError : styles.srOnly}
        role="status"
        aria-live="polite"
      >
        {status === "copied"
          ? copiedMessage
          : status === "error"
            ? `Could not copy — copy it manually: ${value}`
            : ""}
      </span>
    </>
  );
}

export function AdminHelpPage() {
  return (
    <BlueBanner
      breadcrumb
      title="Help &amp; Support"
      subtitle="Answers and a direct line to the Fenzit team."
      art={<HelpArt />}
    >
      <div className={styles.page}>
        {/* The contact cards are the page's primary action; the heading is
          visually hidden so heading navigation reaches them without changing
          the design. */}
        <h2 className={styles.srOnly}>Contact us</h2>
        <div className={styles.contacts}>
          <div className={styles.contact}>
            <a className={styles.contactLink} href={`mailto:${CONTACT_EMAIL}`}>
              <span className={styles.contactIcon} aria-hidden="true">
                <Mail size={18} strokeWidth={1.75} />
              </span>
              <span className={styles.contactText}>
                <span className={styles.contactLabel}>Email us</span>
                <span className={styles.contactValue}>{CONTACT_EMAIL}</span>
                <span className={styles.contactHint}>We reply within one working day.</span>
              </span>
            </a>
            <CopyContactButton
              value={CONTACT_EMAIL}
              label={`Copy email address ${CONTACT_EMAIL}`}
              copiedMessage="Email address copied"
            />
          </div>
          <div className={styles.contact}>
            <a className={styles.contactLink} href={SALES_PHONE_HREF}>
              <span className={styles.contactIcon} aria-hidden="true">
                <Phone size={18} strokeWidth={1.75} />
              </span>
              <span className={styles.contactText}>
                <span className={styles.contactLabel}>Call us</span>
                <span className={styles.contactValue}>{SALES_PHONE_DISPLAY}</span>
                <span className={styles.contactHint}>Mon to Sat, 10am to 7pm IST.</span>
              </span>
            </a>
            <CopyContactButton
              value={SALES_PHONE_DISPLAY}
              label={`Copy phone number ${SALES_PHONE_DISPLAY}`}
              copiedMessage="Phone number copied"
            />
          </div>
        </div>

        <SectionCard
          title="Common questions"
          subtitle="Quick guides on common workflows and system functions."
          headingLevel={2}
          meta={
            <span className={styles.topicCount}>
              {FAQS.length} {FAQS.length === 1 ? "topic" : "topics"}
            </span>
          }
        >
          <div className={styles.faq}>
            {FAQS.map((faq, index) => (
              <details key={faq.question} className={styles.faqItem} open={index === 0}>
                <summary className={styles.faqQuestion}>
                  <span>{faq.question}</span>
                  <ChevronDown className={styles.chevron} size={16} aria-hidden="true" />
                </summary>
                <p className={styles.faqAnswer}>{faq.answer}</p>
              </details>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          title="Still need help?"
          subtitle="Write to us and a person will get back to you."
          headingLevel={2}
        >
          <span className={styles.helpArt} aria-hidden="true">
            <HelpCardArt />
          </span>
          <p className={styles.tipsLead}>What to include</p>
          <ul className={styles.tips}>
            <li>The employee&rsquo;s name and employee code, if the question is about someone.</li>
            <li>The screen you were on, and what you expected to happen.</li>
            <li>A screenshot, if something looked wrong.</li>
          </ul>
          <div className={styles.actions}>
            <LinkButton href={`mailto:${CONTACT_EMAIL}`} variant="primary">
              <Mail size={16} aria-hidden="true" />
              Email support
            </LinkButton>
          </div>
        </SectionCard>
      </div>
    </BlueBanner>
  );
}
