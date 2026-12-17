import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import type { CountryCode } from "../../../services/countryCodes";
import { clearSession, writeSession } from "../../../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import { BulkImportPanel } from "./BulkImportPanel";

// The staff bulk-import panel's less happy states: a sheet with no address,
// a check still in flight, a sample workbook that cannot be built, and a
// commit the server refused.

const COMPANY = "11111111-2222-4333-8444-555555555555";
const COUNTRIES: CountryCode[] = [
  { dialCode: "+91", countryName: "India", iso2: "IN" },
  { dialCode: "+1", countryName: "United States", iso2: "US" },
];

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function validateAnswer(statuses: Array<"valid" | "invalid">) {
  return {
    rows: statuses.map((status, rowIndex) => ({
      rowIndex,
      status,
      normalised: null,
      reasons: [],
      flags: [],
      existingCustomerId: null,
    })),
    summary: { total: statuses.length, valid: 0, invalid: 0, willUpdateExisting: 0, noMapPin: 0 },
  };
}

function serve(validate: () => Response | Promise<Response>, commit?: () => Response) {
  setRespond((url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/validate")) return validate();
    if (path.endsWith("/commit")) {
      return (
        commit?.() ??
        jsonResponse({
          batchId: "b1",
          rows: [],
          summary: { total: 0, created: 0, updated: 0, failed: 0 },
        })
      );
    }
    return jsonResponse({}, 404);
  });
}

function renderPanel(): void {
  const router = createMemoryRouter(
    [{ path: "/", element: <BulkImportPanel companyId={COMPANY} countries={COUNTRIES} /> }],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
}

function chooseCsv(text: string): void {
  const input = screen.getByLabelText("Choose a .xlsx or .csv file") as HTMLInputElement;
  Object.defineProperty(input, "files", {
    value: [new File([text], "sheet.csv", { type: "text/csv" })],
    configurable: true,
  });
  fireEvent.change(input);
}

const TWO_ROWS = "name,address,phone\nAsha,1 Park St,9876543210\nRavi,2 Lake Rd,9123456780";

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => {
  installFetchMock();
  writeSession({ token: "staff-token", name: null });
});
afterEach(() => {
  cleanup();
  restoreFetchMock();
  clearSession();
  window.localStorage.clear();
});

describe("BulkImportPanel: location lookup readiness", () => {
  it("disables Fetch locations and asks for an address when no row has one", async () => {
    serve(() => jsonResponse(validateAnswer(["valid"])));
    renderPanel();
    chooseCsv("name,address,phone\nAsha,,9876543210");
    await screen.findByText("1 ready, 0 need fixing.");
    expect(screen.getByRole("button", { name: "Fetch locations for 0 rows" })).toBeDisabled();
    expect(screen.getByText("Add an address to a row first.")).toBeInTheDocument();
  });

  it("says a check is in flight, counts the waiting rows, and enables the lookup after it lands", async () => {
    const answer = deferred<Response>();
    serve(() => answer.promise);
    renderPanel();
    chooseCsv(TWO_ROWS);
    expect(await screen.findByText("Checking the rows…")).toBeInTheDocument();
    expect(
      screen.getByText("Wait for the check to finish before fetching locations."),
    ).toBeInTheDocument();
    expect(screen.getByText("0 ready, 0 need fixing, 2 waiting for a check.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fetch locations for 0 rows" })).toBeDisabled();

    answer.resolve(jsonResponse(validateAnswer(["valid", "valid"])));
    expect(await screen.findByText("2 ready, 0 need fixing.")).toBeInTheDocument();
    expect(screen.queryByText("Checking the rows…")).toBeNull();
    expect(screen.getByRole("button", { name: "Fetch locations for 2 rows" })).toBeEnabled();
  });

  it("says the run is paused by the server limit and resumes when the window passes", async () => {
    const realSetTimeout = globalThis.setTimeout;
    const waits: Array<() => void> = [];
    globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
      const [handler, ms, ...rest] = args;
      if (ms === 60_000 && typeof handler === "function") {
        waits.push(() => (handler as (...value: unknown[]) => void)(...rest));
        return realSetTimeout(() => undefined, 0);
      }
      return realSetTimeout(handler, ms, ...rest);
    }) as unknown as typeof setTimeout;
    try {
      let geo = 0;
      setRespond((url) => {
        const path = new URL(url).pathname;
        if (path.endsWith("/validate")) return jsonResponse(validateAnswer(["valid"]));
        if (path.endsWith("/geocode")) {
          geo += 1;
          return geo === 1
            ? jsonResponse({ error_code: "RATE_LIMITED", message: "slow down" }, 429)
            : jsonResponse({ formattedAddress: "1 Park St", latitude: 12.9, longitude: 77.5 });
        }
        return jsonResponse({}, 404);
      });
      renderPanel();
      chooseCsv("name,address,phone\nAsha,1 Park St,9876543210");
      await screen.findByText("1 ready, 0 need fixing.");
      fireEvent.click(screen.getByRole("button", { name: "Fetch locations for 1 row" }));

      expect(
        await screen.findByRole("button", { name: "Paused by the server limit: 0 of 1 done" }),
      ).toBeDisabled();
      expect(waits).toHaveLength(1);
      await act(async () => {
        waits.shift()?.();
      });
      expect(await screen.findByText("Location found.")).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Fetch locations for 0 rows" })).toBeDisabled(),
      );
      expect(geo).toBe(2);
    } finally {
      globalThis.setTimeout = realSetTimeout;
    }
  });
});

describe("BulkImportPanel: sample and commit failures", () => {
  it("an xlsx sample that cannot be built shows a plain alert and points to the csv sample", async () => {
    const realCreate = URL.createObjectURL;
    URL.createObjectURL = () => {
      throw new Error("blob unavailable");
    };
    try {
      renderPanel();
      fireEvent.click(screen.getByRole("button", { name: "Download sample .xlsx" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Could not build the sample file. Try the .csv sample instead.",
      );
    } finally {
      URL.createObjectURL = realCreate;
    }
    expect(screen.getByRole("button", { name: "Download sample .csv" })).toBeEnabled();
  });

  it("a refused commit keeps the sheet and says the button retries it", async () => {
    serve(
      () => jsonResponse(validateAnswer(["valid", "valid"])),
      () => jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500),
    );
    renderPanel();
    chooseCsv(TWO_ROWS);
    await screen.findByText("2 ready, 0 need fixing.");
    fireEvent.click(screen.getByRole("button", { name: "Import 2 customers" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again in a few moments. Press the import button again to retry.",
    );
    expect(screen.getByRole("button", { name: "Import 2 customers" })).toBeEnabled();
    expect(screen.getByLabelText("name, row 1")).toHaveValue("Asha");
    expect(sentRequests().filter((request) => request.url.endsWith("/commit"))).toHaveLength(1);
  });
});
