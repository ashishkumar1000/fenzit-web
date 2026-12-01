import type { AppModuleKey, AppModuleSettingRow } from "./settingsApi";

/**
 * The Settings page's shared copy and addresses. Every user-facing string for
 * the employee-app tab is built here so the row, the summary and the sheet
 * cannot drift apart.
 */

/** "No one has a separate setting" / "One person has a separate setting". */
export function overrideCountLabel(count: number): string {
  if (count === 0) return "No one has a separate setting";
  if (count === 1) return "One person has a separate setting";
  return `${count} people have a separate setting`;
}

/**
 * The Your-team caution: who loses the team screen if this is off. It names the
 * first affected manager and counts the rest; approvals still arrive through
 * the notification, which is what keeps the warning a note rather than a block.
 */
export function yourTeamWarning(
  row: AppModuleSettingRow,
  managers: Array<{ name: string | null; directReports: number }>,
): string | null {
  if (row.key !== "your_team" || row.companyEnabled || managers.length === 0) return null;
  return managerLossNote(managers);
}

/** Where a component's exception sheet lives. */
export function componentSheetHref(key: AppModuleKey): string {
  return `/admin/settings?tab=employee-app&component=${key}`;
}

/**
 * What each component does to the employee's app, in the direction the owner
 * is about to apply. The confirmation dialog shows the sentence for the flow
 * the owner actually chose, so "turn off" never shows the "appears again" copy.
 * The wording is the row's own consequence, written as an effect rather than
 * an instruction ("the button disappears", not "hide the button").
 */
const MODULE_EFFECT: Record<AppModuleKey, { off: string; on: string }> = {
  apply_leave: {
    off: "The Apply for leave option will disappear. Employees cannot send new leave requests, but they can still cancel requests they have already sent.",
    on: "The Apply for leave option will appear again. Employees can send leave requests.",
  },
  shift_location_policy: {
    off: "The shift and location policy card and the rules shown in the leave form will disappear. Check-in and late-arrival rules will still apply.",
    on: "The shift and location policy card and the rules in the leave form will appear again.",
  },
  my_month: {
    off: "The My month calendar will disappear and employees will not be able to open it.",
    on: "The My month calendar will appear again.",
  },
  leave_history: {
    off: "Employees will no longer see their past leave requests in the Attendance tab.",
    on: "Employees will be able to see their past leave requests in the Attendance tab again.",
  },
  payslips: {
    off: "The Payslips option will disappear. Employees will not be able to view or download payslips.",
    on: "The Payslips option will appear again. Employees can view and download payslips.",
  },
  your_team: {
    off: "The team page will disappear. Leave and job approval requests will still open from notifications.",
    on: "The team page will appear again, including the people the manager looks after.",
  },
  create_jobs: {
    off: "The Add job button will disappear. Employees will not be able to create jobs, but they can still see jobs already assigned to them.",
    on: "The Add job button will appear again. Employees can create jobs.",
  },
};

/** A change the owner asked for, before it is saved. */
export interface ModuleChangeRequest {
  moduleKey: AppModuleKey;
  label: string;
  /** Company-wide switch, or one person's own setting. */
  scope: "company" | "person";
  /** The value being applied. `null` (person only) means "follow the company". */
  next: boolean | null;
  personName?: string | null;
  companyEnabled: boolean;
  overrideCount: number;
  managers: Array<{ name: string | null; directReports: number }>;
}

export interface ModuleChangeCopy {
  title: string;
  body: string;
  note: string | null;
  confirmLabel: string;
  /** What the dialog is about to do. The icon reads THIS, never the label's
   *  wording, so a copy edit can never flip the eye. */
  direction: "on" | "off" | "company";
}

/**
 * The confirmation the owner reads before a switch moves. The title names the
 * scope, the body is the consequence they are choosing, and the note carries
 * the one thing that would surprise them — the people with their own setting,
 * or the manager who loses the team screen.
 */
export function moduleChangeCopy(change: ModuleChangeRequest): ModuleChangeCopy {
  const { moduleKey, label, scope, next, companyEnabled, overrideCount, managers } = change;
  const name = change.personName?.trim();
  const person = name !== undefined && name !== "" ? name : "This person";

  if (scope === "person") {
    if (next === null) {
      return {
        title: `Use the company setting for ${label}?`,
        body: `${person} will now follow the company setting. It is currently ${
          companyEnabled ? "on" : "off"
        }.`,
        note: "Their separate setting will be removed. You can set a different choice for them again at any time.",
        confirmLabel: "Use company setting",
        direction: "company",
      };
    }
    return {
      title: `${next ? "Turn on" : "Turn off"} ${label} for ${person}?`,
      body: MODULE_EFFECT[moduleKey][next ? "on" : "off"],
      note: `This change is only for ${person}. Everyone else will follow the company setting, which is ${
        companyEnabled ? "on" : "off"
      }.`,
      confirmLabel: next ? `Turn on ${label}` : `Turn off ${label}`,
      direction: next ? "on" : "off",
    };
  }

  const noteLines: string[] = [];
  if (!next && overrideCount > 0) {
    noteLines.push(`${overrideCountLabel(overrideCount)}, so they can keep their own setting.`);
  }
  if (!next && moduleKey === "your_team" && managers.length > 0) {
    noteLines.push(managerLossNote(managers));
  }

  return {
    title: `${next ? "Turn on" : "Turn off"} ${label} for everyone?`,
    body: MODULE_EFFECT[moduleKey][next ? "on" : "off"],
    note:
      noteLines.length > 0
        ? noteLines.join(" ")
        : next
          ? "You can turn this off again at any time."
          : "You can turn this on again at any time.",
    confirmLabel: next ? `Turn on ${label}` : `Turn off ${label}`,
    direction: next ? "on" : "off",
  };
}

/** The manager sentence the Your-team confirmation and row share. */
export function managerLossNote(
  managers: Array<{ name: string | null; directReports: number }>,
): string {
  const first = managers[0];
  const name = first.name ?? "A manager";
  const people = first.directReports === 1 ? "1 person" : `${first.directReports} people`;
  const more =
    managers.length > 1
      ? ` ${managers.length - 1} more manager${
          managers.length > 2 ? "s" : ""
        } will also be affected.`
      : "";
  return `${name} approves leave and jobs for ${people}. If you turn this off, they will no longer see the team page. They will still be able to open approval requests from notifications.${more}`;
}
