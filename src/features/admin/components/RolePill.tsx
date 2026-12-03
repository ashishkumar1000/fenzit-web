import type { ComponentType } from "react";
import { CrownIcon, UserIcon, type ConsoleIconProps } from "../../../components/ui/consoleIcons";
import { humanize } from "../status";
import styles from "./RolePill.module.css";

/**
 * One role pill for the console (28-5, D10). "Owner" is the real owner only —
 * the one admin who can never be removed, deactivated or demoted (28-2);
 * every other company admin reads "Admin". Employees and viewers keep their
 * own words. `isOwner` is optional so an older backend's member rows (and a
 * company with no owner) degrade to "Admin" instead of crashing.
 */

type Tone = "owner" | "admin" | "employee" | "viewer";

/** The word and tone for one member (28-5 D10): "Owner" only for the real
 *  owner; every other company admin is "Admin". */
function pillFor(role: string, isOwner: boolean): { tone: Tone; label: string } {
  if (role === "company_admin") {
    return isOwner ? { tone: "owner", label: "Owner" } : { tone: "admin", label: "Admin" };
  }
  if (role === "employee") return { tone: "employee", label: "Employee" };
  if (role === "viewer") return { tone: "viewer", label: "Viewer" };
  return { tone: "admin", label: humanize(role) };
}

const ICONS: Record<Tone, ComponentType<ConsoleIconProps> | null> = {
  owner: CrownIcon,
  admin: UserIcon,
  employee: UserIcon,
  viewer: null,
};

export function RolePill({
  role,
  isOwner = false,
  size = "compact",
}: {
  role: string;
  /** True only for the company owner (28-2's `isOwner`). */
  isOwner?: boolean;
  /** "heading" is the pill beside a page title; "compact" is the table row. */
  size?: "compact" | "heading";
}) {
  const { tone, label } = pillFor(role, isOwner);
  const Icon = ICONS[tone];
  return (
    <span className={styles.pill} data-tone={tone} data-size={size}>
      {Icon !== null ? <Icon size={13} strokeWidth={2} /> : null}
      {label}
    </span>
  );
}
