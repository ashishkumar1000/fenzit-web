/** The Employees section's two tabs: the team list and the bulk import (plan 8, customer pattern). */
export const EMPLOYEES_PATH = "/admin/company/employees";
export const IMPORT_PATH = "/admin/company/employees/import";

export const EMPLOYEE_TABS = [
  { value: "employees", label: "All Employees", to: EMPLOYEES_PATH },
  { value: "import", label: "Bulk Import", to: IMPORT_PATH },
];
