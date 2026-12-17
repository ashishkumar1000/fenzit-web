import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { classTokens } from "../../../testing/cssSource";
import { Features } from "./Features";
import styles from "./Features.module.css";

afterEach(cleanup);

describe("Features", () => {
  it("links the .more row to the detail pages", () => {
    render(
      <MemoryRouter>
        <Features />
      </MemoryRouter>,
    );

    const attendance = screen.getByRole("link", { name: "See attendance and leave in detail" });
    expect(attendance).toHaveAttribute("href", "/attendance");
    const jobs = screen.getByRole("link", { name: "Track field jobs live" });
    expect(jobs).toHaveAttribute("href", "/field-job-tracking");
    const full = screen.getByRole("link", { name: "See the full feature list" });
    expect(full).toHaveAttribute("href", "/features");
    for (const link of [attendance, jobs, full]) {
      expect(classTokens(link)).toContain(styles.more);
    }
  });
});
