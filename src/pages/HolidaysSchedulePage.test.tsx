import { describe, expect, it } from "bun:test";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { HolidaysSchedulePage } from "./HolidaysSchedulePage";

// The schedule page's one dead end: the year's reads did not arrive, so the
// table stands as a single failed card. The loader's own failure mapping is
// covered with its reads; this file renders the settled failed data to pin
// what the card must still say and what it draws beside the words.

function renderFailed(): ReturnType<typeof render> {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <HolidaysSchedulePage />,
        loader: () => ({ state: "failed" as const }),
        HydrateFallback: () => <p />,
      },
    ],
    { initialEntries: ["/"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("HolidaysSchedulePage: a failed read", () => {
  it("keeps its sentence and an enabled retry", async () => {
    renderFailed();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The holiday schedule could not load.");
    expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled();
  });
});
