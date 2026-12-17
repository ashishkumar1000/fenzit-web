import { describe, expect, it } from "bun:test";
import {
  componentSheetHref,
  managerLossNote,
  moduleChangeCopy,
  overrideCountLabel,
  yourTeamWarning,
  type ModuleChangeRequest,
} from "./settingsCopy";
import type { AppModuleSettingRow } from "./settingsApi";

/**
 * The confirmation's copy is the contract the owner reads before a switch
 * moves: the title names the scope, the body names the consequence for the
 * direction chosen, and the note carries the surprise (exceptions, or the
 * manager who loses the team screen). These pin the wording rules, not every
 * string, so a copy edit that keeps the rules does not fail the suite.
 */

function companyChange(overrides: Partial<ModuleChangeRequest> = {}): ModuleChangeRequest {
  return {
    moduleKey: "payslips",
    label: "Payslips",
    scope: "company",
    next: false,
    companyEnabled: true,
    overrideCount: 0,
    managers: [],
    ...overrides,
  };
}

function personChange(overrides: Partial<ModuleChangeRequest> = {}): ModuleChangeRequest {
  return {
    moduleKey: "payslips",
    label: "Payslips",
    scope: "person",
    next: false,
    personName: "Meena Kulkarni",
    companyEnabled: true,
    overrideCount: 0,
    managers: [],
    ...overrides,
  };
}

describe("moduleChangeCopy — company scope", () => {
  it("names the company in the title and the loss in the body when turning off", () => {
    const copy = moduleChangeCopy(companyChange());
    expect(copy.title).toBe("Turn off Payslips for everyone?");
    expect(copy.body).toContain("Payslips option will disappear");
    expect(copy.confirmLabel).toBe("Turn off Payslips");
  });

  it("uses the turning-on sentence, never the turning-off one, when turning on", () => {
    const copy = moduleChangeCopy(companyChange({ next: true, companyEnabled: false }));
    expect(copy.title).toBe("Turn on Payslips for everyone?");
    expect(copy.body).toContain("will appear again");
    expect(copy.body).not.toContain("disappear");
    expect(copy.confirmLabel).toBe("Turn on Payslips");
  });

  it("says no one is affected when there are no overrides", () => {
    const copy = moduleChangeCopy(companyChange());
    expect(copy.note).toBe("You can turn this on again at any time.");
  });

  it("keeps the people with their own setting visible in the note", () => {
    const copy = moduleChangeCopy(companyChange({ overrideCount: 2 }));
    expect(copy.note).toBe("2 people have a separate setting, so they can keep their own setting.");
  });

  it("carries the manager warning for Your team, and only when turning it off", () => {
    const managers = [{ name: "Arjun Rao", directReports: 3 }];
    const off = moduleChangeCopy(
      companyChange({ moduleKey: "your_team", label: "Your team", next: false, managers }),
    );
    expect(off.note).toContain("Arjun Rao approves leave and jobs for 3 people.");
    expect(off.note).toContain("open approval requests from notifications");

    const on = moduleChangeCopy(
      companyChange({ moduleKey: "your_team", label: "Your team", next: true, managers }),
    );
    expect(on.note).not.toContain("Arjun Rao");
  });

  it("names the module's own consequence for each key", () => {
    const off = (moduleKey: ModuleChangeRequest["moduleKey"], label: string) =>
      moduleChangeCopy(companyChange({ moduleKey, label, next: false })).body;
    expect(off("apply_leave", "Apply for leave")).toContain("cannot send new leave requests");
    expect(off("my_month", "My month")).toContain("employees will not be able to open it");
    expect(off("create_jobs", "Create jobs")).toContain(
      "can still see jobs already assigned to them",
    );
    expect(off("shift_location_policy", "Shift and location policy")).toContain(
      "Check-in and late-arrival rules will still apply",
    );
    expect(off("leave_history", "Leave history")).toContain(
      "no longer see their past leave requests",
    );
  });
});

describe("moduleChangeCopy — one person", () => {
  it("names the person in the title and says the change is only for them", () => {
    const copy = moduleChangeCopy(personChange());
    expect(copy.title).toBe("Turn off Payslips for Meena Kulkarni?");
    expect(copy.note).toContain("only for Meena Kulkarni");
    expect(copy.note).toContain("company setting, which is on");
  });

  it("falls back to a neutral name when the person has none", () => {
    const copy = moduleChangeCopy(personChange({ personName: null }));
    expect(copy.title).toBe("Turn off Payslips for This person?");
  });

  it("describes clearing the override as following the company setting", () => {
    const copy = moduleChangeCopy(personChange({ next: null, companyEnabled: false }));
    expect(copy.title).toBe("Use the company setting for Payslips?");
    expect(copy.body).toContain("will now follow the company setting");
    expect(copy.body).toContain("currently off");
    expect(copy.note).toContain("separate setting will be removed");
    expect(copy.confirmLabel).toBe("Use company setting");
  });

  it("reports the company value the person would inherit", () => {
    const copy = moduleChangeCopy(personChange({ next: true, companyEnabled: false }));
    expect(copy.title).toBe("Turn on Payslips for Meena Kulkarni?");
    expect(copy.body).toContain("will appear again");
    expect(copy.note).toContain("company setting, which is off");
  });
});

describe("overrideCountLabel", () => {
  it("counts nobody, one person and many", () => {
    expect(overrideCountLabel(0)).toBe("No one has a separate setting");
    expect(overrideCountLabel(1)).toBe("One person has a separate setting");
    expect(overrideCountLabel(3)).toBe("3 people have a separate setting");
  });
});

describe("managerLossNote and yourTeamWarning", () => {
  const managers = [
    { name: "Arjun Rao", directReports: 3 },
    { name: "Meena K", directReports: 2 },
  ];

  it("names the first manager, pluralises the reports and counts the rest", () => {
    const one = managerLossNote([{ name: "Arjun Rao", directReports: 1 }]);
    expect(one).toContain("Arjun Rao approves leave and jobs for 1 person.");
    expect(one).not.toContain("more manager");

    const two = managerLossNote(managers);
    expect(two).toContain("Arjun Rao approves leave and jobs for 3 people.");
    expect(two).toContain("1 more manager will also be affected.");

    const three = managerLossNote([...managers, { name: "Ravi S", directReports: 4 }]);
    expect(three).toContain("2 more managers will also be affected.");
  });

  it("falls back to a neutral manager name when the first has none", () => {
    expect(managerLossNote([{ name: null, directReports: 2 }])).toContain(
      "A manager approves leave and jobs for 2 people.",
    );
  });

  it("returns the caution only for a switched-off Your team with managers", () => {
    const row = (overrides: Partial<AppModuleSettingRow> = {}): AppModuleSettingRow => ({
      key: "your_team",
      label: "Your team",
      description: "x",
      defaultEnabled: true,
      companyEnabled: false,
      overrideCount: 0,
      ...overrides,
    });

    expect(yourTeamWarning(row(), managers)).toBe(managerLossNote(managers));
    expect(yourTeamWarning(row({ key: "payslips" }), managers)).toBeNull();
    expect(yourTeamWarning(row({ companyEnabled: true }), managers)).toBeNull();
    expect(yourTeamWarning(row(), [])).toBeNull();
  });

  it("keeps both surprises in the company-off note for Your team", () => {
    const copy = moduleChangeCopy(
      companyChange({
        moduleKey: "your_team",
        label: "Your team",
        next: false,
        overrideCount: 1,
        managers,
      }),
    );
    expect(copy.note).toContain(
      "One person has a separate setting, so they can keep their own setting.",
    );
    expect(copy.note).toContain("Arjun Rao approves leave and jobs for 3 people.");
    expect(copy.direction).toBe("off");
  });
});

describe("moduleChangeCopy — direction and addresses", () => {
  it("reports on, off and company directions for the confirmation icon", () => {
    expect(moduleChangeCopy(companyChange({ next: true, companyEnabled: false })).direction).toBe(
      "on",
    );
    expect(moduleChangeCopy(companyChange({ next: false })).direction).toBe("off");
    expect(moduleChangeCopy(personChange({ next: null })).direction).toBe("company");
    expect(moduleChangeCopy(personChange({ next: true })).direction).toBe("on");
    expect(moduleChangeCopy(companyChange({ next: true, companyEnabled: false })).note).toBe(
      "You can turn this off again at any time.",
    );
  });

  it("builds the sheet addresses with the component and tab", () => {
    expect(componentSheetHref("payslips")).toBe(
      "/admin/settings?tab=employee-app&component=payslips",
    );
  });
});
