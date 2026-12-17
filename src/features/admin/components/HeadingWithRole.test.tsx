import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import { HeadingWithRole } from "./HeadingWithRole";

afterEach(() => {
  cleanup();
});

describe("HeadingWithRole", () => {
  it("keeps the role pill beside the h1, out of its accessible name and text", () => {
    render(
      <HeadingWithRole headingClassName="heading-test" isOwner>
        Hello, Beta Yela
      </HeadingWithRole>,
    );

    const heading = screen.getByRole("heading", { level: 1, name: "Hello, Beta Yela" });
    expect(heading.textContent).toBe("Hello, Beta Yela");
    const pill = screen.getByText("Owner");
    expect(heading.contains(pill)).toBe(false);
    expect(heading.parentElement?.contains(pill)).toBe(true);
    expect(within(heading).queryByText("Owner")).toBeNull();
  });

  it("uses the page's own heading class so typography stays unchanged", () => {
    render(<HeadingWithRole headingClassName="page-heading">Salary</HeadingWithRole>);

    const heading = screen.getByRole("heading", { level: 1, name: "Salary" });
    expect(heading.className).toBe("page-heading");
    expect(screen.queryByText("Owner")).toBeNull();
    expect(screen.getByText("Admin")).toBeInTheDocument();
  });
});
