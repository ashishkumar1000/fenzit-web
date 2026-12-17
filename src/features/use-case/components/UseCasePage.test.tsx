import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { classTokens } from "../../../testing/cssSource";
import { EMPLOYEE_ATTENDANCE_CONTENT } from "../content/employeeAttendance";
import { UseCasePage } from "./UseCasePage";
import styles from "./UseCasePage.module.css";

afterEach(cleanup);

describe("UseCasePage", () => {
  it("renders the sibling links for the other use-case pages", () => {
    render(
      <MemoryRouter>
        <UseCasePage content={EMPLOYEE_ATTENDANCE_CONTENT} />
      </MemoryRouter>,
    );

    const geofencing = screen.getByRole("link", { name: "Geofencing" });
    const leave = screen.getByRole("link", { name: "Leave management" });
    expect(geofencing).toBeInTheDocument();
    expect(leave).toBeInTheDocument();
    expect(classTokens(geofencing)).toContain(styles.siblingLink);
    expect(classTokens(leave)).toContain(styles.siblingLink);
    const siblingList = screen.getByText("Fenzit also helps:").nextElementSibling;
    expect(siblingList).not.toBeNull();
    const siblingLinks = Array.from(siblingList?.querySelectorAll("a") ?? []);
    expect(siblingLinks).toHaveLength(4);
    for (const link of siblingLinks) {
      expect(classTokens(link)).toContain(styles.siblingLink);
    }
  });
});
