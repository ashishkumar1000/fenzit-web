/** Team-page dropdown and column words, shared by the filter bar, the pager and the CSV. */
export const ROLE_WORDS: Record<string, string> = {
  all: "All",
  // Story 28-5 (D10): every company admin the console lists reads "Admin";
  // only the real owner is "Owner" (the pill takes `isOwner`).
  company_admin: "Admin",
  employee: "Employee",
  viewer: "Viewer",
};

export const JOB_WORDS: Record<string, string> = {
  all: "All",
  off: "Off",
  create_only: "Can Create Jobs",
  approval: "Can Create Jobs with Approval",
};

export const SORT_WORDS: Record<string, string> = {
  joined_new: "Recently Joined",
  joined_old: "First Joined",
  name_az: "Name (A to Z)",
  name_za: "Name (Z to A)",
  code_az: "Code (A to Z)",
  code_za: "Code (Z to A)",
};
