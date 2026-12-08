import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { EmptyState } from "./EmptyState";

describe("Empty state block", () => {
  it("says what is missing and the line that fills it", () => {
    render(<EmptyState title="No rows yet." description="Choose a file above." />);
    expect(screen.getByRole("heading", { name: "No rows yet." })).toBeInTheDocument();
    expect(screen.getByText("Choose a file above.")).toBeInTheDocument();
  });

  it("defaults to the list scene and the h2 of a plain list card", () => {
    const { container } = render(<EmptyState title="No rows yet." description="Choose a file." />);
    expect(container.querySelector('svg[viewBox="0 0 340 300"]')).not.toBeNull();
    expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
  });

  it("draws the setup scene, under the panel's own heading, when asked", () => {
    const { container } = render(
      <EmptyState
        art="setup"
        headingLevel={3}
        title="No rows yet."
        description="Choose a file above."
      />,
    );
    expect(container.querySelector('svg[viewBox="0 40 340 260"]')).not.toBeNull();
    expect(container.querySelector('svg[viewBox="0 0 340 300"]')).toBeNull();
    expect(screen.getByRole("heading", { level: 3 })).toBeInTheDocument();
  });

  it("draws the extras scene, under the card's heading, for the payroll tab", () => {
    const { container } = render(
      <EmptyState
        art="extras"
        headingLevel={3}
        title="No extra payments."
        description="Add one above."
      />,
    );
    expect(container.querySelector('filter[id$="-sketch"]')).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3 })).toBeInTheDocument();
  });

  it("names each scene's filter per mount, so two scenes never share one", () => {
    const { container } = render(
      <>
        <EmptyState art="list" title="No rows yet." description="Choose a file." />
        <EmptyState art="extras" title="No extra payments." description="Add one above." />
      </>,
    );

    const ids = [...container.querySelectorAll("filter")].map((filter) =>
      filter.getAttribute("id"),
    );
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it("keeps the drawing out of the accessibility tree, in all three scenes", () => {
    for (const art of ["list", "setup", "extras"] as const) {
      const { container, unmount } = render(
        <EmptyState art={art} title="No rows yet." description="Choose a file." />,
      );
      const drawing = container.querySelector("svg");
      expect(drawing?.getAttribute("aria-hidden")).toBe("true");
      expect(drawing?.getAttribute("focusable")).toBe("false");
      expect(screen.queryByRole("img")).toBeNull();
      unmount();
    }
  });

  it("places one control when the step forward is passed in", () => {
    render(
      <EmptyState
        title="Attendance starts here"
        description="No employees tracked yet."
        action={<a href="/admin/company/employees">Invite your first employee</a>}
      />,
    );
    expect(screen.getByRole("link", { name: "Invite your first employee" })).toBeInTheDocument();
  });

  it("carries no action area when there is no step to offer", () => {
    const { container } = render(
      <EmptyState title="Nothing matched" description="Try changing your filters." />,
    );
    expect(container.querySelector("a, button")).toBeNull();
  });
});
