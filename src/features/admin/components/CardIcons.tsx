// Hand-drawn card-header icons, one per dossier dataset. Each was made by its
// own research agent from a "soul" brief. Stroke line art on currentColor; the
// accent is a light blue because the tile behind it is solid blue.
import type { ReactNode } from "react";
import styles from "./CardIcons.module.css";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      className={styles.icon}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function CompaniesIcon() {
  return (
    <Icon>
      <path d="M5 20.4C5.1 15.2 4.8 10.8 5.2 8.8C5.9 5.8 9.4 4.3 12.2 4.5C15.1 4.7 17.7 6 18.3 8.9C18.7 11.2 18.8 16 18.7 20.3" />
      <path d="M2.8 20.6L21.3 20.3" />
      <path d="M9.3 20.4C9 17.6 9 14.6 9.5 13.2C10 11.8 11.2 11.2 12.3 11.3C13.6 11.4 14.7 12.1 15 13.4C15.3 14.8 15.2 17.8 15.1 20.3" />
      <path d="M12.2 15.6L12.3 17" stroke="#bfdbfe" />
      <path d="M20.6 20.4C20.7 18.6 20.6 16.8 21 15.6" />
    </Icon>
  );
}

export function JobsIcon() {
  return (
    <Icon>
      <path d="M12.1 6.4C13.6 7.4 16.2 8.3 17.3 9.5C17.6 12.6 17.2 16.9 17.5 19.6C14.4 20.2 10.3 19.9 6.7 20.2C6.5 16.8 6.9 12.9 6.6 9.6C8.2 8.4 10.7 7.6 12.1 6.4Z" />
      <path d="M12 9.6C11.4 9.5 11.3 8.4 12.1 8.3C12.8 8.3 12.9 9.4 12 9.6Z" />
      <path d="M11.8 8.2C10.7 5.9 9.2 4.6 7.2 4.4C5.7 4.3 4.9 5.6 5.9 6.3C6.8 6.8 8.3 5.9 9.6 3.6" />
      <path stroke="#bfdbfe" d="M9.5 15.1L11.5 17.1L14.9 12.6" />
    </Icon>
  );
}

export function AttendanceIcon() {
  return (
    <Icon>
      <path d="M2.6 19.3C6 18.7 9 19.4 12 19C15.2 18.6 18.4 19.2 21.4 18.7" />
      <path d="M6.2 18.6C5.9 14.6 8.8 11.9 12.1 11.8C15.3 11.8 18.1 14.5 17.8 18.5" />
      <path d="M4.4 12.1L6 13.3M19.7 11.9L18.1 13.2M7.3 7.9L8.4 9.4M16.9 7.7L15.8 9.3" />
      <path d="M12.1 21.2C12.2 17.5 11.9 12.5 12.1 8.4" />
      <path
        stroke="#bfdbfe"
        d="M12.2 4.6C13.1 4.5 13.8 5.2 13.7 6.1C13.6 6.9 12.9 7.5 12.1 7.4C11.3 7.3 10.8 6.6 10.9 5.8C11 5.1 11.5 4.7 12.2 4.6Z"
      />
    </Icon>
  );
}

export function LeaveIcon() {
  return (
    <Icon>
      <path d="M3.4 20.7C8 20.4 15 20.8 20.6 20.5" />
      <path d="M6.1 20.4L5.9 4.3C5.9 3.7 6.3 3.4 6.8 3.4L17.2 3.2C17.7 3.2 18 3.6 18 4.1L18.1 11" />
      <path d="M6.1 4.4L12.3 6.2L12.5 18.9L6.2 20.4" />
      <path d="M10.2 12.6h.01" />
      <path d="M14.2 19.8C17.3 17.8 13.4 15.9 15.9 13.4" stroke="#bfdbfe" />
    </Icon>
  );
}

export function OfficesIcon() {
  return (
    <Icon>
      <path
        d="M3 17.6C2.8 15.8 5.8 14.6 8 15.2C10.2 14.6 14 15 16.2 14.9C19 14.6 21.4 16 20.8 18.2C21.2 20.1 18 21.3 15.5 20.8C13 21.5 9 21.3 6.8 20.9C4.2 21.1 2.6 19.6 3 17.6Z"
        strokeDasharray="0.1 3.3"
      />
      <path d="M10.8 18.2L11.3 3.6" />
      <path
        d="M11.5 4.2C13.6 3.4 15.6 5.3 18.4 4.5L17.5 8.4C15.2 9.3 13.3 7.5 11.2 8.3"
        stroke="#bfdbfe"
      />
    </Icon>
  );
}

export function SkillsIcon() {
  return (
    <Icon>
      <path d="M8.6 21.2L8.9 10.5L14.9 10.2L14.5 21.1L8.6 21.2Z" />
      <path d="M8.9 13.6H11.3M8.8 16.4H10.4M8.7 19H11.1" />
      <path d="M11.8 10.3C11.7 8.2 11.9 6.6 12 5.2" />
      <path d="M12 6.4C9.9 6.5 7.3 5.7 6.3 3.3C9.1 3.1 11.7 4 12 6.4Z" />
      <path d="M12 5.1C12.3 3.1 14.4 2.2 16.7 2.6C16.4 4.7 14.4 5.7 12 5.1Z" stroke="#bfdbfe" />
    </Icon>
  );
}

export function InvitesIcon() {
  return (
    <Icon>
      <path d="M3 20.6C4.4 15.2 9.6 18.2 11.4 13C12.7 9.4 14 7.6 17 6.4" />
      <path d="M17 6.4C20.1 5.2 21.8 8.2 19.7 10.3C17.7 12.3 14.5 10.7 14.8 7.7C15 5.3 16.9 3.3 19.4 3.5" />
      <path d="M21.6 13.4L22.6 14.8" stroke="#bfdbfe" />
    </Icon>
  );
}

export function NotificationsIcon() {
  return (
    <Icon>
      <path
        d="M6.2 16.3c1 -.2 1.6.6 1.4 1.5c-.2 1 -1.2 1.4 -2 1c-.9 -.5 -.9 -1.9 .6 -2.5z"
        stroke="#bfdbfe"
      />
      <path d="M6.4 11.6c2.7 .1 5.3 1.9 6 5.2" />
      <path d="M6.8 6.2c5.1 -.2 9.6 3.3 10.6 8.9" />
    </Icon>
  );
}

export function HistoryIcon() {
  return (
    <Icon>
      <path d="M3.6 19.7c.1-.9.9-1.5 1.7-1.4.9.1 1.4.8 1.3 1.6-.1.9-.8 1.4-1.7 1.3-.8-.1-1.4-.7-1.3-1.5z" />
      <path d="M6.8 14.4c.2-1.2 1.2-2 2.3-1.8 1.2.2 1.8 1.2 1.6 2.3-.2 1.1-1.2 1.8-2.3 1.7-1.1-.2-1.8-1.1-1.6-2.2z" />
      <path d="M11.2 9.9c.3-1.4 1.6-2.3 3-2 1.3.3 2.1 1.6 1.8 2.9-.3 1.4-1.6 2.2-2.9 2-1.4-.3-2.1-1.6-1.9-2.9z" />
      <path d="M15.4 3.2c1.6-.5 3.5.1 4.2 1.7.8 1.7.2 3.6-1.3 4.4-1.6.8-3.6.2-4.4-1.3-.8-1.6-.3-4 1.5-4.8z" />
      <path stroke="#bfdbfe" d="M16.4 6.5l1.2 1.2 2-2.4" />
    </Icon>
  );
}

export function ReportsIcon() {
  return (
    <Icon>
      <path d="M5 5.2C8 4.7 11 5.4 13.6 5M19 8.2L19.2 15.1C16.6 15.5 14.6 17.2 14.3 20.4C11 20.8 8 20.2 5.3 20.6C5 15.5 5.4 10 5 5.2Z" />
      <path d="M19.2 15.1C17 14.7 14.7 17.2 14.3 20.4" />
      <path d="M15.8 9.4L15.6 2.4" />
      <path d="M15.7 2.6L20.4 4L15.7 5.8" stroke="#bfdbfe" />
    </Icon>
  );
}
