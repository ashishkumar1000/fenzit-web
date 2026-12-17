import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { fmtIstDay } from "../admin/format";
import { TrialRenewalReminder } from "./TrialRenewalReminder";

afterEach(cleanup);

// The final-week reminder: the count, the exact end date, and the two exits —
// renew at /pricing or put the card away for this load.

const ENDS_AT = "2026-12-05T00:00:00.000Z";

function LocationProbe() {
  return <p data-testid="location">{useLocation().pathname}</p>;
}

function renderReminder({
  daysLeft = 3,
  endsAt = ENDS_AT,
  onDismiss = mock(() => {}),
}: {
  daysLeft?: number;
  endsAt?: string;
  onDismiss?: () => void;
} = {}) {
  render(
    <MemoryRouter initialEntries={["/admin"]}>
      <TrialRenewalReminder daysLeft={daysLeft} endsAt={endsAt} onDismiss={onDismiss} />
      <LocationProbe />
    </MemoryRouter>,
  );
  return { onDismiss };
}

describe("TrialRenewalReminder: days left and the end date", () => {
  it("counts the days left and names the plan's last day", () => {
    renderReminder({ daysLeft: 3 });

    expect(screen.getByText("Plan ending soon")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your plan ends in 3 days." })).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("DAYS LEFT")).toBeInTheDocument();
    expect(screen.getByText("Plan ends")).toBeInTheDocument();
    expect(screen.getByText(fmtIstDay(ENDS_AT))).toBeInTheDocument();
  });

  it("says tomorrow and one day on the last day", () => {
    renderReminder({ daysLeft: 1 });

    expect(screen.getByRole("heading", { name: "Your plan ends tomorrow." })).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("DAY LEFT")).toBeInTheDocument();
  });
});

describe("TrialRenewalReminder: the owner's exits", () => {
  it("opens the pricing page on Renew now", async () => {
    renderReminder();

    fireEvent.click(screen.getByRole("button", { name: /Renew now/ }));

    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/pricing"));
  });

  it("dismisses on Remind me later", () => {
    const { onDismiss } = renderReminder();

    fireEvent.click(screen.getByRole("button", { name: "Remind me later" }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("location")).toHaveTextContent("/admin");
  });

  it("turns Escape into a dismiss instead of a raw dialog close", () => {
    const { onDismiss } = renderReminder();
    const dialog = screen.getByRole("dialog", { name: "Your plan ends in 3 days." });

    const notPrevented = dialog.dispatchEvent(new Event("cancel", { cancelable: true }));

    expect(notPrevented).toBe(false);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
