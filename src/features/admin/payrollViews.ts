/**
 * The payroll config surfaces' response types, exactly as the backend's
 * services map their DB rows onto the wire (camelCase throughout; money is
 * 2dp text like "20000.00"). One source for the API clients, the loaders and
 * the panels — nothing here invents a field the BE does not send.
 */

/** One library component (23-3). `isBasic` marks THE basic component the
 *  structures must include; `active: false` hides it from new structure
 *  lines while keeping the name on old revisions. */
export interface SalaryComponentView {
  id: string;
  name: string;
  isBasic: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** A formula AST node exactly as src/payroll/formula.ts validates it. The
 *  console's builder only emits `percent-of` (optionally wrapped in a `+`/`-`
 *  `binary` with a const), but revisions saved elsewhere may carry any node. */
export type FormulaNode =
  | { kind: "component"; componentId: string }
  | { kind: "const"; value: number }
  | { kind: "percent-of"; percent: number; of: FormulaNode }
  | { kind: "binary"; op: "+" | "-" | "*" | "/"; left: FormulaNode; right: FormulaNode };

/** One structure line as the read resolves it: the component's current name
 *  and — for amount lines — the stored amount, for formula lines the AST,
 *  and `computedAmount` when the structure still evaluates. */
export interface SalaryStructureLineView {
  componentId: string;
  componentName: string;
  amount?: string | null;
  formula?: FormulaNode | null;
  computedAmount?: string;
}

/** One effective-dated revision of an employee's salary structure, oldest
 *  first in the GET's answer. */
export interface SalaryStructureView {
  effectiveFrom: string;
  lines: SalaryStructureLineView[];
  createdAt: string;
  updatedAt: string;
}

/** One draft line's contribution to the monthly gross, as the BE's own
 *  evaluator prices it — the figure the editor shows before saving. */
export interface SalaryStructurePreviewLineView {
  componentId: string;
  componentName: string;
  /** The amount this line adds to the monthly gross, 2dp text. */
  computedAmount: string;
}

/** A draft structure's monthly gross and per-line amounts. A calculation over
 *  what the save would carry: nothing is written, and no date is involved. */
export interface SalaryStructurePreviewView {
  monthlyGross: string;
  lines: SalaryStructurePreviewLineView[];
}

/** One row of the company-wide revision report: a revision that starts in
 *  the chosen month, the pay it brings, and the revision it replaces. */
export interface SalaryRevisionReportRow {
  userId: string;
  employeeName: string;
  employeeCode: string | null;
  effectiveFrom: string;
  /** Null when the stored lines no longer add up — never a guessed number. */
  monthlyGross: string | null;
  previousFrom: string | null;
  previousGross: string | null;
}

export interface SalaryRevisionReportView {
  month: string;
  rows: SalaryRevisionReportRow[];
}

/** The company's PF exclusions on file (membership ids; an absent id means
 *  deducted) and the active roster split by which numbers are missing, so the
 *  console can say exactly what each locked employee lacks. */
export interface PayrollPfExclusionsView {
  membershipIds: string[];
  /** Members carrying both a PF account number and a UAN: PF may be stopped. */
  configuredMembershipIds: string[];
  /** Members with a UAN but no PF account number. Never deducted. */
  missingPfAccountMembershipIds: string[];
  /** Members with a PF account number but no UAN. Never deducted. */
  missingUanMembershipIds: string[];
  /** Members with neither number. Never deducted. */
  missingBothMembershipIds: string[];
}

/** How a day's pay is worked out — the company's one divisor setting (28-3).
 *  `calendar` means the real days in the month. */
export type DivisorConvention = "fixed-26" | "fixed-30" | "calendar";

/** The company's payroll settings (28-3): the divisor the next run uses and
 *  the first salary month (null until the first run). */
export interface PayrollSettingsView {
  divisorConvention: DivisorConvention;
  firstSalaryMonth: string | null;
  updatedAt: string | null;
}

/** The salary-month reminder (28-3): before the 8th of the following month,
 *  then overdue. Null before the salary month has ended. */
export type ReminderPhase = "due" | "awaitingLock" | "overdue";

/** What one payroll month looks like (28-3, 28-4): the salary month the
 *  company is on, whether this month can be run and locked today and why not,
 *  the salary month's reminder, its loose ends, the divisors and the owner.
 *  The old calendar fields (cutoffDay, payDate, effectiveFrom,
 *  firstPayrollMonth, notRunnableReason) are gone from the web's view; the BE
 *  still sends the first three as null for older consoles. */
export interface PayrollMonthStatusView {
  month: string;
  /** The salary month the company is on — the page's month, always set. */
  runnableMonth: string;
  canRun: boolean;
  runBlockedReason: string | null;
  /** About the salary month, whichever month was asked for. */
  reminderPhase: ReminderPhase | null;
  /** Leave requests with a pending day in the salary month. */
  pendingLeaveRequests: number;
  /** Past days in the salary month with a check-in and no check-out. */
  missingCheckouts: number;
  divisorConvention: DivisorConvention;
  /** The divisor this month's latest completed run used; null when none. */
  lastRunDivisor: DivisorConvention | null;
  locked: boolean;
  /** Only the company owner can lock, once the month has ended with a
   *  completed run on the current divisor. */
  canLock: boolean;
  lockBlockedReason: string | null;
  /** The owner's sign-off on the month's latest run (28-19); lock needs it.
   *  Optional: an older BE sends none, which shows no approval strip. */
  approval?: {
    state: "none" | "pending" | "approved";
    approvedAt: string | null;
    approvedByName: string | null;
    canApprove: boolean;
  };
  /** The company owner's name, the only person who can lock; null when the
   *  company has no owner. */
  ownerName: string | null;
  /** Extra payments still Staged in this month (28-11). `notInLastRun`
   *  counts those added after the month's last completed run. Optional: an
   *  older BE sends none, which shows no notice. */
  stagedExtras?: { count: number; notInLastRun: number };
}

/** One effective-dated deduction head (23-5). `basis` exists on percent
 *  heads only; flat heads carry null. */
export interface DeductionHeadView {
  id: string;
  name: string;
  kind: "flat" | "percent";
  amount: string;
  basis: "basic" | "gross" | null;
  effectiveFrom: string;
  active: boolean;
  updatedAt: string;
}

/** One effective-dated PF-covered switch row. An empty list means PF is off:
 *  nobody is deducted, whatever their numbers. */
export interface PayrollPfConfigView {
  effectiveFrom: string;
  covered: boolean;
  updatedAt: string;
}

/** How ESI rounds each share to rupees. */
export type EsiRounding = "up" | "nearest" | "none";

/** Which wage the ESI rules read: total pay, or basic salary only. */
export type EsiWageBase = "gross" | "basic";

/** One dated ESI revision — the switch and every rule together (the BE's
 *  PUT writes the whole row, so a saved revision never leans on an earlier
 *  one). Money is 2dp text and rates are percent text, like the wire. */
export interface PayrollEsiConfigView {
  effectiveFrom: string;
  covered: boolean;
  employeeRate: string;
  employerRate: string;
  wageCeiling: string;
  dailyWageExemption: string;
  wageBase: EsiWageBase;
  rounding: EsiRounding;
  updatedAt: string;
}

/** The government figures the owner starts from (a BE code constant). */
export interface PayrollEsiDefaultsView {
  employeeRate: string;
  employerRate: string;
  wageCeiling: string;
  dailyWageExemption: string;
  wageBase: EsiWageBase;
  rounding: EsiRounding;
}

/** GET /payroll/esi-config: dated revisions, oldest first, plus the defaults.
 *  No rows means ESI is off for everyone. */
export interface PayrollEsiConfigListView {
  rows: PayrollEsiConfigView[];
  defaults: PayrollEsiDefaultsView;
}

/** One employee's ESI exclusion; the epoch timestamp means "no row exists". */
export interface PayrollEsiExclusionView {
  excluded: boolean;
  updatedAt: string;
}

/** The company's ESI exclusions (membership ids) and the active roster split
 *  by whether an ESI number is on file. Only a member with a number can be
 *  stopped; everyone else is never deducted. */
export interface PayrollEsiExclusionsView {
  membershipIds: string[];
  configuredMembershipIds: string[];
  missingEsiNumberMembershipIds: string[];
}

/** The whole dated ESI revision a PUT writes. */
export interface PayrollEsiConfigInput {
  effectiveFrom: string;
  covered: boolean;
  employeeRate: string;
  employerRate: string;
  wageCeiling: string;
  dailyWageExemption: string;
  wageBase: EsiWageBase;
  rounding: EsiRounding;
}

/** One employee's PF exclusion state; `updatedAt` is the epoch sentinel
 *  while no row has been saved for them. */
export interface PayrollPfExclusionView {
  excluded: boolean;
  updatedAt: string;
}

/** The FY 2026-27 TDS constants, read-only — statute, not config. */
export interface TdsConfigView {
  taxYear: string;
  regime: string;
  standardDeduction: string;
  slabs: Array<{ upto: number | null; ratePercent: number }>;
  rebate: {
    section: string;
    threshold: number;
    residentOnly: boolean;
    description: string;
  };
  cessRatePercent: number;
}

/** One member's employment data (23-1) — served to the company admin only,
 *  never on lists. Every field except userId/employeeCode is null until set. */
export interface EmploymentView {
  userId: string;
  employeeCode: string;
  joinDate: string | null;
  exitDate: string | null;
  pan: string | null;
  dateOfBirth: string | null;
  fatherName: string | null;
  motherName: string | null;
  spouseName: string | null;
  pfAccountNumber: string | null;
  uanNumber: string | null;
  /** ESIC insurance (IP) number, 10 digits; ESI is deducted only when set. */
  esiNumber: string | null;
  designation: string | null;
  department: string | null;
  bankAccountNumber: string | null;
  ifscCode: string | null;
  bankName: string | null;
}
