import styles from "./ReviewRow.module.css";

/**
 * Column widths and the pinned edges, shared by the header and the body so
 * they cannot drift. Kept out of the component file, which also keeps the
 * fast-refresh rule happy.
 */
export const COLUMN_CLASS: Partial<Record<string, string>> = {
  fullName: styles.colName,
  mobile: styles.colMobile,
  role: styles.colRole,
  office: styles.colOffice,
  reportsTo: styles.colReports,
  skills: styles.colSkills,
  dateOfJoining: styles.colJoining,
};

export const ROW_CLASS = styles.colRow;
export const MARK_CLASS = styles.colMark;
export const STATUS_CLASS = styles.colStatus;
export const REMOVE_CLASS = styles.colRemove;
