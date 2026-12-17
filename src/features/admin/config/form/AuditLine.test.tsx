import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { AuditLine } from "./AuditLine";

afterEach(cleanup);

function withNow(now: number, run: () => void): void {
  const real = Date.now;
  Date.now = () => now;
  try {
    run();
  } finally {
    Date.now = real;
  }
}

describe("AuditLine", () => {
  it("says the setting was never changed from this console when there is no audit entry", () => {
    render(<AuditLine change={null} />);

    expect(screen.getByText("Not changed from this console yet")).toBeInTheDocument();
  });

  it("shows who changed the setting and when, with a machine-readable time", () => {
    const at = "2026-12-17T10:00:00.000Z";
    const now = Date.parse(at) + 2 * 60 * 60 * 1000;

    withNow(now, () => {
      render(<AuditLine change={{ at, byName: "Asha" }} />);
    });

    expect(screen.getByText("Asha", { exact: false })).toBeInTheDocument();
    const time = screen.getByText("2 h ago");
    expect(time.tagName).toBe("TIME");
    expect(time.getAttribute("datetime")).toBe(at);
    expect(time.getAttribute("title")).toBe(new Date(at).toLocaleString("en-IN"));
  });

  it("names an unknown outsider when the server has no changer name", () => {
    const at = "2026-12-17T10:00:00.000Z";

    withNow(Date.parse(at), () => {
      render(<AuditLine change={{ at, byName: null }} />);
    });

    expect(screen.getByText("someone outside this console", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("just now")).toBeInTheDocument();
  });

  it("says the time is unknown for an unreadable timestamp instead of inventing a date", () => {
    render(<AuditLine change={{ at: "not-a-date", byName: "Asha" }} />);

    expect(screen.getByText("unknown")).toBeInTheDocument();
  });
});
