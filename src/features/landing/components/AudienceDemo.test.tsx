import { afterEach, beforeEach, describe, expect, it, jest } from "bun:test";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Audience } from "./Audience";

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

const phone = () => within(screen.getByRole("group", { name: "Employee app" }));
const owner = () => within(screen.getByRole("group", { name: "Owner dashboard" }));
const tap = (name: RegExp) => fireEvent.click(phone().getByRole("button", { name }));
const toast = () => screen.getByRole("status");
const openDay = () => fireEvent.click(screen.getByRole("button", { name: /Attendance & leave/ }));
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

describe("Audience demo, job story", () => {
  it("lets only the next step be tapped, in order", () => {
    render(<Audience />);
    const enabled = () =>
      phone()
        .getAllByRole("button")
        .filter((b) => !(b as HTMLButtonElement).disabled);

    expect(enabled()).toHaveLength(1);
    expect(enabled()[0]).toHaveTextContent("Repair the AC");
    tap(/Customer signs/);
    expect(owner().queryByText("Customer signed")).toBeNull();
  });

  it("shows the job as completed, with the report, only after the last step", () => {
    render(<Audience />);
    tap(/Repair the AC/);
    tap(/Add an after photo/);
    expect(owner().queryByText("PDF report ready")).toBeNull();

    tap(/Customer signs/);
    expect(owner().getByText("PDF report ready")).toBeInTheDocument();
    expect(owner().getByText("Job done")).toBeInTheDocument();
    expect(toast()).toHaveTextContent("Job completed, report ready");
    expect(phone().queryByRole("button", { name: /Tap/ })).toBeNull();
  });

  it("moves focus to the next step, and keeps it on the phone when none is left", () => {
    render(<Audience />);
    tap(/Repair the AC/);
    expect(document.activeElement).toHaveTextContent("Add an after photo");
    tap(/Add an after photo/);
    tap(/Customer signs/);
    const phoneGroup = screen.getByRole("group", { name: "Employee app" });
    expect(phoneGroup.querySelector("[data-focus-root]")).toBe(document.activeElement as Element);
  });
});

describe("Audience demo, attendance and leave story", () => {
  it("sends the leave to the owner and returns the approval to the phone", () => {
    render(<Audience />);
    openDay();
    expect(owner().queryByRole("button", { name: "Approve" })).toBeNull();

    tap(/Apply leave/);
    expect(phone().getByText("Now press Approve on the owner's screen.")).toBeInTheDocument();
    const story = screen.getByRole("button", { name: /Attendance & leave/ });
    expect(story).toHaveTextContent("1 of 3");
    fireEvent.click(owner().getByRole("button", { name: "Approve" }));
    expect(story).toHaveTextContent("2 of 3");

    expect(owner().getByText("Approved")).toBeInTheDocument();
    expect(phone().getByRole("button", { name: /Leave approved/ })).toBeDisabled();
    expect(phone().getByRole("img").getAttribute("aria-label")).toContain("11 and 28");
    const ownerGroup = screen.getByRole("group", { name: "Owner dashboard" });
    expect(ownerGroup.contains(document.activeElement)).toBe(true);
  });

  it("checks out once and keeps each story's progress when switching", () => {
    render(<Audience />);
    openDay();
    tap(/Check out/);
    expect(owner().getByText("Out at 18:02")).toBeInTheDocument();
    expect(phone().getByRole("button", { name: "Checked out" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /From site visit/ }));
    openDay();
    expect(owner().getByText("Out at 18:02")).toBeInTheDocument();
  });
});

describe("Audience demo, message", () => {
  it("goes away after a while, and a new action gets the full time again", () => {
    render(<Audience />);
    tap(/Repair the AC/);
    wait(2000);
    tap(/Add an after photo/);
    wait(2000);
    expect(toast()).toHaveTextContent("After photo added");
    wait(800);
    expect(toast()).toBeEmptyDOMElement();
  });

  it("is cleared when the visitor switches story", () => {
    render(<Audience />);
    tap(/Repair the AC/);
    openDay();
    expect(toast()).toBeEmptyDOMElement();
  });
});
