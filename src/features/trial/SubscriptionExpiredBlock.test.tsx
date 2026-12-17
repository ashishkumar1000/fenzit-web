import { afterEach, describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { SALES_PHONE_DISPLAY, SALES_PHONE_HREF } from "../../config/contact";
import { fmtIstDay, istShifted } from "../admin/format";
import { SubscriptionExpiredBlock } from "./SubscriptionExpiredBlock";

afterEach(cleanup);

// The blocking console for an owner whose plan has ended. Its promise is
// narrow and must stay honest: the owner's own work is paused, the team's
// attendance and job updates are not, and nothing has been deleted.

function renderBlock({
  endedOn = "2026-11-28T00:00:00.000Z",
  checking = false,
  onCheckAgain = mock(() => {}),
  onLogOut = mock(() => {}),
}: {
  endedOn?: string | null;
  checking?: boolean;
  onCheckAgain?: () => void;
  onLogOut?: () => void;
} = {}) {
  render(
    <MemoryRouter>
      <SubscriptionExpiredBlock
        endedOn={endedOn}
        checking={checking}
        onCheckAgain={onCheckAgain}
        onLogOut={onLogOut}
      />
    </MemoryRouter>,
  );
  return { onCheckAgain, onLogOut };
}

describe("SubscriptionExpiredBlock: what the owner sees", () => {
  it("names the end date in the headline, the supporting line and the stats", () => {
    const endedOn = "2026-11-28T00:00:00.000Z";
    const day = fmtIstDay(endedOn);
    renderBlock({ endedOn });

    expect(
      screen.getByRole("heading", { name: "Your plan has ended. Renew to continue." }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`Your plan ended on ${day}. Renew to manage your company on Fenzit.`),
    ).toBeInTheDocument();
    // "Plan ended" is both the pill and the stat label; the date is the stat value.
    expect(screen.getAllByText("Plan ended")).toHaveLength(2);
    expect(screen.getByText("Days since plan ended")).toBeInTheDocument();
    expect(screen.getByText(day)).toBeInTheDocument();
  });

  it("says one day when the plan ended today, never zero days", () => {
    const today = istShifted(0);
    renderBlock({ endedOn: today });

    expect(screen.getByText("Days since plan ended")).toBeInTheDocument();
    expect(screen.getByText("1 day")).toBeInTheDocument();
    expect(screen.queryByText("0 days")).toBeNull();
  });

  it("pluralises the idle count after three days", () => {
    renderBlock({ endedOn: istShifted(-3) });

    expect(screen.getByText("3 days")).toBeInTheDocument();
    expect(screen.queryByText("3 day")).toBeNull();
  });

  it("lists exactly the three blocked areas with what each stops", () => {
    renderBlock();

    expect(screen.getByText("What you cannot do right now")).toBeInTheDocument();
    expect(screen.getByText("3 features paused")).toBeInTheDocument();
    expect(screen.getByText("New jobs")).toBeInTheDocument();
    expect(screen.getByText("You cannot assign, send or close jobs.")).toBeInTheDocument();
    expect(screen.getByText("Team and customer changes")).toBeInTheDocument();
    expect(
      screen.getByText("You cannot add or update customers, employees or rates."),
    ).toBeInTheDocument();
    expect(screen.getByText("Reports and payroll")).toBeInTheDocument();
    expect(screen.getByText("Salary slips, reports and downloads are paused.")).toBeInTheDocument();
  });

  it("keeps the team's work out of the blocked list and says it is still saved", () => {
    renderBlock();

    const blocked = screen.getByRole("list");
    expect(blocked).toHaveTextContent("New jobs");
    expect(blocked).toHaveTextContent("Team and customer changes");
    expect(blocked).toHaveTextContent("Reports and payroll");
    // Attendance is not paused, so the blocked list must not claim it is.
    expect(blocked.textContent).not.toMatch(/attendance/i);

    const reassurance = screen.getByText(
      "Your team can still work. Attendance and job updates are saved.",
    );
    expect(reassurance).toBeInTheDocument();
    expect(reassurance.textContent).toMatch(/attendance/i);
    expect(screen.getByText("Nothing has been deleted.")).toBeInTheDocument();
  });

  it("renews at /pricing and offers a call on the sales number", () => {
    renderBlock();

    expect(screen.getByRole("link", { name: /Renew now/ })).toHaveAttribute("href", "/pricing");
    expect(screen.getByRole("link", { name: /Talk to us/ })).toHaveAttribute(
      "href",
      SALES_PHONE_HREF,
    );
    const help = screen.getByRole("link", {
      name: `Need help? Call ${SALES_PHONE_DISPLAY}`,
    });
    expect(help).toHaveAttribute("href", SALES_PHONE_HREF);
  });
});

describe("SubscriptionExpiredBlock: checking a renewal and leaving", () => {
  it("checks again on request", () => {
    const { onCheckAgain } = renderBlock();

    fireEvent.click(screen.getByRole("button", { name: "Already renewed? Check now" }));

    expect(onCheckAgain).toHaveBeenCalledTimes(1);
  });

  it("shows Checking… and disables the button while the check runs", () => {
    const { onCheckAgain } = renderBlock({ checking: true });

    const button = screen.getByRole("button", { name: "Checking…" });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(onCheckAgain).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Already renewed? Check now" })).toBeNull();
  });

  it("signs out from the footer", () => {
    const { onLogOut } = renderBlock();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(onLogOut).toHaveBeenCalledTimes(1);
  });
});

describe("SubscriptionExpiredBlock: an unknown end date", () => {
  it("drops the dated line and the stats instead of showing a blank date", () => {
    renderBlock({ endedOn: null });

    expect(
      screen.getByText("Your plan has ended. Renew to manage your company on Fenzit."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Your plan ended on/)).toBeNull();
    expect(screen.queryByText("Days since plan ended")).toBeNull();
    expect(screen.queryByText("1 day")).toBeNull();
    // The rest of the block still works, so the owner is never stranded.
    expect(screen.getByRole("link", { name: /Renew now/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  it("uses generic copy and hides all stats for an unparseable date", () => {
    renderBlock({ endedOn: "not-a-date" });

    expect(
      screen.getByText("Your plan has ended. Renew to manage your company on Fenzit."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Your plan ended on/)).toBeNull();
    // "Plan ended" remains only the pill, never a dated stat.
    expect(screen.getAllByText("Plan ended")).toHaveLength(1);
    expect(screen.queryByText("Days since plan ended")).toBeNull();
    expect(screen.queryByText("1 day")).toBeNull();
    expect(screen.getByRole("link", { name: /Renew now/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });
});
