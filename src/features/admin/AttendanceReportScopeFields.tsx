import type { ReportOfficeOption, RosterPerson } from "./jobExportApi";
import { ScopeMultiSelect } from "./components/ScopeMultiSelect";
import type { Slice } from "./slice";
import styles from "./AttendanceReportScopeFields.module.css";

/** Backend caps: 50 offices and 200 employees per attendance report. */
export const MAX_ATTENDANCE_OFFICES = 50;
export const MAX_ATTENDANCE_EMPLOYEES = 200;

/** The attendance report card's office × enrolled-employee scope pickers.
 *  A failed slice degrades to its "all" default with a retry line. */
export function AttendanceReportScopeFields({
  offices,
  attendanceEmployees,
  selectedOfficeIds,
  selectedAttendanceEmployeeIds,
  onOfficesChange,
  onEmployeesChange,
  onRetryHistory,
}: {
  offices?: Slice<ReportOfficeOption[]>;
  attendanceEmployees?: Slice<RosterPerson[]>;
  selectedOfficeIds: string[];
  selectedAttendanceEmployeeIds: string[];
  onOfficesChange: (next: string[]) => void;
  onEmployeesChange: (next: string[]) => void;
  onRetryHistory: () => void;
}) {
  return (
    <>
      {offices !== undefined ? (
        offices.ok ? (
          <ScopeMultiSelect
            label="Offices"
            allLabel="All offices"
            unit="offices"
            options={offices.data.map((office) => ({
              value: office.id,
              label: office.name,
              ...(office.archived ? { meta: "Archived" } : {}),
            }))}
            selected={selectedOfficeIds}
            onChange={onOfficesChange}
            searchPlaceholder="Search offices…"
            emptyText="No offices available."
            maxSelected={MAX_ATTENDANCE_OFFICES}
          />
        ) : (
          <p className={styles.alert} role="alert">
            We could not load the office list. The report will include all offices.{" "}
            <button type="button" className={styles.retry} onClick={onRetryHistory}>
              Try Again
            </button>
          </p>
        )
      ) : null}
      {attendanceEmployees !== undefined ? (
        attendanceEmployees.ok ? (
          <ScopeMultiSelect
            label="Employees"
            allLabel="All employees"
            unit="employees"
            options={attendanceEmployees.data.map((person) => ({
              value: person.id,
              label: person.name,
              meta: [person.phone, person.employeeCode].filter((part) => part !== "").join(" · "),
            }))}
            selected={selectedAttendanceEmployeeIds}
            onChange={onEmployeesChange}
            searchPlaceholder="Search employees…"
            emptyText="No employees enrolled for attendance yet."
            maxSelected={MAX_ATTENDANCE_EMPLOYEES}
          />
        ) : (
          <p className={styles.alert} role="alert">
            We could not load the employee list. The report will include all employees.{" "}
            <button type="button" className={styles.retry} onClick={onRetryHistory}>
              Try Again
            </button>
          </p>
        )
      ) : null}
    </>
  );
}
