import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LongWeekendExplainer } from "./LongWeekendExplainer";

// happy-dom has no modal dialog stack; the component only needs showModal to exist.
const originalShowModal = HTMLDialogElement.prototype.showModal;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
});

afterEach(() => {
  HTMLDialogElement.prototype.showModal = originalShowModal;
  cleanup();
});

function cssOf(): string {
  return readFileSync(join(import.meta.dir, "LongWeekendExplainer.module.css"), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
}

function block(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
}

describe("LongWeekendExplainer", () => {
  it("opens the sheet with its title, week strips and both ways to close", () => {
    let closed = 0;
    render(<LongWeekendExplainer onClose={() => (closed += 1)} />);

    const dialog = screen.getByRole("dialog", { name: "How Long Weekends Are Calculated" });
    expect(dialog).toHaveAttribute("open");
    expect(
      screen.getByRole("heading", { name: "How Long Weekends Are Calculated" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
    expect(screen.getByText("Rule 1 — Which days are counted as off?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(closed).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(closed).toBe(2);
  });

  it("closes when the backdrop is clicked but not when the sheet content is clicked", () => {
    let closed = 0;
    render(<LongWeekendExplainer onClose={() => (closed += 1)} />);
    const dialog = screen.getByRole("dialog", { name: "How Long Weekends Are Calculated" });
    const heading = screen.getByRole("heading", { name: "How Long Weekends Are Calculated" });

    fireEvent.click(heading);
    expect(closed).toBe(0);
    expect(dialog).toHaveAttribute("open");

    fireEvent.click(dialog, { target: dialog });
    expect(closed).toBe(1);
  });
});

describe("LongWeekendExplainer: narrow-screen week strips", () => {
  it("wraps each week strip and lets its explanation shrink instead of scrolling sideways", () => {
    const css = cssOf();

    const row = block(css, ".stripRow");
    expect(row).toMatch(/display:\s*flex/);
    expect(row).toMatch(/flex-wrap:\s*wrap/);

    const week = block(css, ".week");
    expect(week).toMatch(/flex-shrink:\s*0/);
    expect(week).toMatch(/max-width:\s*100%/);

    const body = block(css, ".stripBody");
    expect(body).toMatch(/min-width:\s*0/);
    expect(body).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it("fits the weekday tables inside the sheet instead of widening it", () => {
    const css = cssOf();
    const matrix = block(css, ".matrix");
    expect(matrix).toMatch(/width:\s*100%/);
    expect(matrix).toMatch(/table-layout:\s*fixed/);
    expect(matrix).toMatch(/overflow-wrap:\s*anywhere/);
    expect(block(css, ".matrix thead th:first-child")).toMatch(/width:\s*36%/);
  });
});
