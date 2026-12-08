import { describe, expect, it } from "bun:test";
import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { AdminHolidaysPage } from "./AdminHolidaysPage";

// The calendar page's one dead end: the year's reads did not arrive, so the
// section stands as a single failed card. The loader's own failure mapping is
// covered with its reads; this file renders the settled failed data to pin
// what the card must still say and what it draws beside the words.

function renderFailed(): ReturnType<typeof render> {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: <AdminHolidaysPage />,
        loader: () => ({ state: "failed" as const }),
        HydrateFallback: () => <p />,
      },
    ],
    { initialEntries: ["/"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("AdminHolidaysPage: a failed read", () => {
  it("keeps its sentence, an enabled retry, and the section's way out", async () => {
    renderFailed();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The holiday calendar could not load.");
    expect(screen.getByRole("button", { name: "Try Again" })).toBeEnabled();
    // The header and the tab strip stay: the reader knows which page failed
    // and the strip is the way out of the panel.
    expect(screen.getByRole("heading", { name: "Holidays & Time-off" })).toBeInTheDocument();
    const strip = screen.getByRole("navigation", { name: "Page sections" });
    expect(within(strip).getByRole("link", { name: "Calendar" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(strip).getByRole("link", { name: "Full List" })).toHaveAttribute(
      "href",
      "/admin/company/holidays/schedule",
    );
    expect(within(strip).getByRole("link", { name: "Bulk Upload" })).toHaveAttribute(
      "href",
      "/admin/company/holidays/upload",
    );
  });
});
