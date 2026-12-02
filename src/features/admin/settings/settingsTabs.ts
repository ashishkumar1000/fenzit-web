import type { ConsoleRole } from "../adminLoader";

/** The Settings page's tabs. Profile is the person's; Employee app is the owner's. */
export type SettingsTab = "employee-app" | "profile";

export interface SettingsTabLink {
  value: SettingsTab;
  label: string;
}

/**
 * A role's tabs, in the strip's order. The first tab is the param-less
 * address (the `Tabs` component's rule): an owner keeps landing on Employee
 * app exactly as today, everyone else lands on Profile.
 */
export function settingsTabsFor(role: ConsoleRole): SettingsTabLink[] {
  if (role === "owner") {
    return [
      { value: "employee-app", label: "Employee app" },
      { value: "profile", label: "Profile" },
    ];
  }
  return [{ value: "profile", label: "Profile" }];
}

/** Whether the role may open a tab at all — a hand-typed URL is not access. */
export function roleHasSettingsTab(role: ConsoleRole, tab: string): boolean {
  return settingsTabsFor(role).some((link) => link.value === tab);
}
