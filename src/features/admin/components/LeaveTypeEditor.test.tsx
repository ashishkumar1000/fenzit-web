import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { LeaveTypeRow } from "../leaveApi";
import { LeaveTypeEditor } from "./LeaveTypeEditor";

const EARNED: LeaveTypeRow = {
  id: "t-earned",
  name: "Earned Leave",
  code: "earned",
  accrualMode: "monthly",
  accrualDays: 1,
  carryForward: false,
  allowOverBalance: false,
  paid: true,
  enabled: true,
  configurable: true,
};

function renderEditor(posts: Array<Record<string, string>>, type = EARNED) {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <LeaveTypeEditor type={type} />,
        action: async ({ request }) => {
          const form = await request.formData();
          posts.push(
            Object.fromEntries([...form.entries()].map(([key, value]) => [key, String(value)])),
          );
          return { kind: "save-type", state: "done" };
        },
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
}

describe("LeaveTypeEditor switches", () => {
  it("toggles each rule switch and reflects paid time off in the row copy", () => {
    renderEditor([]);

    const onOff = screen.getByRole("switch", { name: "Turn Earned Leave on or off" });
    expect(onOff).toHaveAttribute("aria-checked", "true");

    const paid = screen.getByRole("switch", { name: "Paid time off" });
    expect(paid).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Staff keep their regular pay on approved days.")).toBeInTheDocument();

    fireEvent.click(paid);
    expect(paid).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("Unpaid — approved days count as loss of pay.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Earned Leave" })).toBeEnabled();

    const carry = screen.getByRole("switch", { name: "Move unused days to next year" });
    expect(carry).toHaveAttribute("aria-checked", "false");
    fireEvent.click(carry);
    expect(carry).toHaveAttribute("aria-checked", "true");
  });

  it("sleeps the other switches while the type is off and posts the enabled change only", async () => {
    const posts: Array<Record<string, string>> = [];
    renderEditor(posts);

    fireEvent.click(screen.getByRole("switch", { name: "Paid time off" }));
    fireEvent.click(screen.getByRole("switch", { name: "Turn Earned Leave on or off" }));

    expect(screen.getByRole("switch", { name: "Turn Earned Leave on or off" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(screen.getByRole("switch", { name: "Paid time off" })).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Move unused days to next year" })).toBeDisabled();
    expect(screen.getByText(/Employees cannot see or request Earned Leave/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save Earned Leave" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      intent: "save-type",
      typeId: "t-earned",
      enabled: "false",
    });
    expect(posts[0]).not.toHaveProperty("paid");
    expect(posts[0]).not.toHaveProperty("accrualDays");
  });
});

describe("LeaveTypeEditor validation and saved state", () => {
  it("shows the rate error for an out-of-range draft and blocks Save", () => {
    renderEditor([]);
    fireEvent.change(screen.getByLabelText("Days given each month"), { target: { value: "999" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Up to 366, at most 2 decimals.");
    expect(screen.getByRole("button", { name: "Save Earned Leave" })).toBeDisabled();
  });

  it("posts allowOverBalance when its switch changed and shows Saved after done", async () => {
    const posts: Array<Record<string, string>> = [];
    renderEditor(posts);
    fireEvent.click(screen.getByRole("switch", { name: "Allow taking extra days" }));
    fireEvent.click(screen.getByRole("button", { name: "Save Earned Leave" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({ allowOverBalance: "true" });
    // Returning the draft to the saved values shows the saved confirmation.
    fireEvent.click(screen.getByRole("switch", { name: "Allow taking extra days" }));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
  });
});
