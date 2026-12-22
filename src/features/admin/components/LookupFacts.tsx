import styles from "./LookupFacts.module.css";

type Kind = "jobs" | "alert" | "mail" | "clock" | "calendar" | "shield" | "company";

/** Each mark is drawn around (0, 0) and fits a 24x24 box. */
function Mark({ kind }: { kind: Kind }) {
  switch (kind) {
    case "jobs":
      return (
        <>
          <rect x={-9} y={-6} width={18} height={13} rx={2} />
          <path d="M-4 -6V-9H4V-6M-9 0H9" />
        </>
      );
    case "alert":
      return (
        <>
          <path d="M-7 4V-1A7 7 0 0 1 7 -1V4L9 6H-9Z" />
          <path d="M-2.5 9A2.5 2.5 0 0 0 2.5 9" />
        </>
      );
    case "mail":
      return (
        <>
          <rect x={-10} y={-7} width={20} height={14} rx={2} />
          <path d="M-10 -7L0 1L10 -7" />
        </>
      );
    case "clock":
      return (
        <>
          <circle r={9} />
          <path d="M0 -5V0L4 3" />
        </>
      );
    case "calendar":
      return (
        <>
          <rect x={-9} y={-7} width={18} height={16} rx={2} />
          <path d="M-9 -2H9M-4 -10V-5M4 -10V-5" />
        </>
      );
    case "company":
      return (
        <>
          <rect x={-7} y={-9} width={14} height={18} rx={1.5} />
          <path d="M-3 -5H-1M1 -5H3M-3 -1H-1M1 -1H3M-1 9V5H1V9" />
        </>
      );
    case "shield":
      return (
        <>
          <path d="M0 -10L9 -6V1C9 6 5 9 0 11C-5 9 -9 6 -9 1V-6Z" />
          <path d="M-4 0L-1 3L5 -3" />
        </>
      );
  }
}

const FACTS: { kind: Kind; label: string }[] = [
  { kind: "company", label: "Companies" },
  { kind: "jobs", label: "Jobs" },
  { kind: "clock", label: "Attendance" },
  { kind: "calendar", label: "Leave" },
  { kind: "mail", label: "Invitations" },
  { kind: "alert", label: "Notifications" },
  { kind: "shield", label: "Past changes" },
];

/** The seven kinds of record a match shows, each with its mark. Decorative icons: the words carry the meaning. */
export function LookupFacts() {
  return (
    <ul className={styles.facts} role="list">
      {FACTS.map((fact) => (
        <li key={fact.kind} className={styles.fact}>
          <svg
            className={styles.factIcon}
            viewBox="-12 -12 24 24"
            aria-hidden="true"
            focusable="false"
          >
            <g className={styles.mark}>
              <Mark kind={fact.kind} />
            </g>
          </svg>
          {fact.label}
        </li>
      ))}
    </ul>
  );
}
