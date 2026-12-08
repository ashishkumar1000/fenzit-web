import { describe, expect, it } from "bun:test";
import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { ReactElement } from "react";
import type { CountryCode } from "../../../services/countryCodes";
import { BulkImportPanel } from "./BulkImportPanel";

/** The panel calls useBlocker, so it only renders inside a data router. The
 *  dial-code flag is a lazy chunk; the settle awaits it here so it never
 *  resolves inside a later test. */
async function renderPanel(element: ReactElement) {
  const router = createMemoryRouter([{ path: "/", element }], { initialEntries: ["/"] });
  render(<RouterProvider router={router} />);
  await act(async () => {});
}

const COMPANY = "11111111-2222-4333-8444-555555555555";
const COUNTRIES: CountryCode[] = [
  { dialCode: "+91", countryName: "India", iso2: "IN" },
  { dialCode: "+1", countryName: "United States", iso2: "US" },
];

describe("Bulk import panel: no file chosen yet", () => {
  it("draws the setup state where the rows will go", async () => {
    await renderPanel(<BulkImportPanel companyId={COMPANY} countries={COUNTRIES} />);
    expect(screen.getByText("No rows yet.")).toBeInTheDocument();
    expect(screen.getByText("Choose a file above to see its rows here.")).toBeInTheDocument();
  });

  it("still says, in one line, that no file is chosen", async () => {
    await renderPanel(<BulkImportPanel companyId={COMPANY} countries={COUNTRIES} />);
    expect(screen.getByText("No file chosen yet.")).toBeInTheDocument();
  });

  it("keeps the chooser as the way forward, and no row summary", async () => {
    await renderPanel(<BulkImportPanel companyId={COMPANY} countries={COUNTRIES} />);
    expect(screen.getByText("Choose a .xlsx or .csv file")).toBeInTheDocument();
    expect(screen.queryByText(/need fixing/)).toBeNull();
  });

  it("draws nothing for assistive tech", async () => {
    await renderPanel(<BulkImportPanel companyId={COMPANY} countries={COUNTRIES} />);
    const art = document.querySelector('svg[viewBox="0 40 340 260"]');
    expect(art).not.toBeNull();
    expect(art?.getAttribute("aria-hidden")).toBe("true");
  });

  it("asks for a company first, and never shows the rows setup state, when none is picked", async () => {
    await renderPanel(<BulkImportPanel companyId={null} countries={COUNTRIES} />);
    expect(
      screen.getByText("Select a company before importing its customers."),
    ).toBeInTheDocument();
    expect(screen.queryByText("No rows yet.")).toBeNull();
  });
});
