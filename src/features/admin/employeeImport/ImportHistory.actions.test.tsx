import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../testing/fetchMock";
import type { HistoryItem, HistoryPage } from "./employeeImportApi";
import { ImportHistory } from "./ImportHistory";

// The history list's live actions: keyset Load more with its loading and
// retry states, failed-rows downloads and their failure notice, the undo
// panel's focus return and in-place reversal, and the filter strip scrolling
// the focused chip's ring into view.

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const DONE: HistoryItem = {
  batchId: "b-done",
  fileName: "team.xlsx",
  createdByName: "Ashok Rao",
  createdAt: "2026-11-29T13:14:00.000Z",
  status: "done",
  total: 2,
  created: 2,
  failed: 0,
  skipped: 0,
  undoneAt: null,
};

const ITEMS: HistoryItem[] = [
  DONE,
  {
    batchId: "b-undone",
    fileName: "field.xlsx",
    createdByName: "Priya Reddy",
    createdAt: "2026-11-28T10:30:00.000Z",
    status: "undone",
    total: 4,
    created: 3,
    failed: 0,
    skipped: 1,
    undoneAt: "2026-11-28T11:00:00.000Z",
  },
  {
    batchId: "b-running",
    fileName: "new.xlsx",
    createdByName: "Ashok Rao",
    createdAt: "2026-11-30T09:00:00.000Z",
    status: "running",
    total: 5,
    created: 1,
    failed: 0,
    skipped: 0,
    undoneAt: null,
  },
];

function mount(page: HistoryPage = { items: ITEMS, nextCursor: null }) {
  return render(
    <MemoryRouter>
      <ImportHistory token="token" initial={page} />
    </MemoryRouter>,
  );
}

function nextPageItem(batchId: string): HistoryItem {
  return {
    batchId,
    fileName: `${batchId}.xlsx`,
    createdByName: "Asha",
    createdAt: "2026-11-25T10:00:00.000Z",
    status: "done",
    total: 1,
    created: 1,
    failed: 0,
    skipped: 0,
    undoneAt: null,
  };
}

beforeAll(() => useApiBase());
afterAll(() => clearApiBase());
beforeEach(() => installFetchMock());
afterEach(() => restoreFetchMock());

describe("ImportHistory: loading and downloading", () => {
  test("Load more asks with the cursor, shows Loading while busy, and appends the next page", async () => {
    let release: (response: Response) => void = () => undefined;
    setRespond(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    mount({ items: ITEMS, nextCursor: "c-1" });
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(screen.getByRole("button", { name: "Loading…" })).toBeDisabled();
    const [call] = sentRequests();
    expect(call.method).toBe("GET");
    expect(call.url).toBe("https://api.test.example/api/v1/members/import/batches?cursor=c-1");
    expect(call.headers.get("Authorization")).toBe("Bearer token");

    release(jsonResponse({ items: [nextPageItem("b-next")], nextCursor: null }));
    expect(await screen.findByText("b-next.xlsx")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Load more/ })).toBeNull();
  });

  test("a failed Load more keeps the rows, shows a mapped alert, and retries from Try again", async () => {
    setRespond(() => jsonResponse({ error_code: "RESOURCE_NOT_FOUND", message: "gone" }, 404));
    mount({ items: ITEMS, nextCursor: "c-1" });
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "We could not find this information. It may have been removed.",
    );
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    expect(screen.getByText("team.xlsx")).toBeInTheDocument();

    setRespond(() => jsonResponse({ items: [nextPageItem("b-next")], nextCursor: null }));
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("b-next.xlsx")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("Download failed employees saves the xlsx from the batch's own endpoint", async () => {
    const blobs: Blob[] = [];
    const names: string[] = [];
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    const listener = (event: Event) => {
      event.preventDefault();
      const link = event.target;
      if (link instanceof HTMLAnchorElement && link.download) names.push(link.download);
    };
    document.addEventListener("click", listener, { capture: true });
    URL.createObjectURL = (value: Blob | MediaSource) => {
      blobs.push(value as Blob);
      return "blob:failed";
    };
    URL.revokeObjectURL = () => undefined;
    try {
      setRespond(
        () =>
          new Response(new Blob(["failed-rows"]), {
            status: 200,
            headers: { "Content-Type": XLSX },
          }),
      );
      mount();
      fireEvent.click(screen.getByRole("button", { name: "Download failed employees" }));
      await waitFor(() => expect(names).toEqual(["fenzit-employees-failed-rows.xlsx"]));
      expect(await blobs[0].text()).toBe("failed-rows");
      const [call] = sentRequests();
      expect(call.method).toBe("GET");
      expect(call.url).toBe(
        "https://api.test.example/api/v1/members/import/batches/b-undone/failed-rows.xlsx",
      );
      expect(call.headers.get("Authorization")).toBe("Bearer token");
    } finally {
      document.removeEventListener("click", listener, { capture: true });
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
    }
  });

  test("a failed failed-rows download shows a mapped alert and saves nothing", async () => {
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    let createdUrls = 0;
    let revokedUrls = 0;
    const clicked: string[] = [];
    const listener = (event: Event) => {
      const link = event.target;
      if (link instanceof HTMLAnchorElement && link.download) {
        clicked.push(link.download);
        event.preventDefault();
      }
    };
    document.addEventListener("click", listener, { capture: true });
    URL.createObjectURL = () => {
      createdUrls += 1;
      return "blob:unexpected";
    };
    URL.revokeObjectURL = () => {
      revokedUrls += 1;
    };
    try {
      setRespond(() => jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500));
      mount();
      fireEvent.click(screen.getByRole("button", { name: "Download failed employees" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Something went wrong. Please try again in a few moments.",
      );
      expect(createdUrls).toBe(0);
      expect(revokedUrls).toBe(0);
      expect(clicked).toEqual([]);
    } finally {
      document.removeEventListener("click", listener, { capture: true });
      URL.createObjectURL = realCreate;
      URL.revokeObjectURL = realRevoke;
    }
  });
});

describe("ImportHistory: undo panel and row details", () => {
  test("failed and reversed-by details are shown on the row", () => {
    mount({
      items: [
        {
          ...nextPageItem("b-undone"),
          status: "undone",
          total: 4,
          created: 1,
          skipped: 1,
          failed: 2,
          undoneAt: "2026-11-26T10:00:00.000Z",
          undoneByName: "Ravi Kumar",
        },
      ],
      nextCursor: null,
    });
    expect(screen.getByText(/1 added · 1 skipped/)).toBeInTheDocument();
    expect(screen.getByText("· 2 failed")).toBeInTheDocument();
    expect(screen.getByText("Reversed by Ravi Kumar")).toBeInTheDocument();
  });

  test("Keep employees closes the undo panel and puts focus back on its trigger", () => {
    mount();
    const trigger = screen.getByRole("button", { name: "Undo import" });
    fireEvent.click(trigger);
    expect(screen.getByRole("group", { name: "Confirm removal" })).toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: "Keep employees" }));
    expect(screen.queryByRole("group", { name: "Confirm removal" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(sentRequests()).toHaveLength(0);
  });

  test("a successful undo updates the row to Reversed in place", async () => {
    setRespond(() => jsonResponse({ batchId: "b-done", removed: 2 }));
    mount({ items: [nextPageItem("b-done")], nextCursor: null });
    fireEvent.click(screen.getByRole("button", { name: "Undo import" }));
    const panel = screen.getByRole("group", { name: "Confirm removal" });
    fireEvent.click(within(panel).getByRole("button", { name: "Undo import" }));
    await waitFor(() => expect(screen.getByText("Reversed")).toBeInTheDocument());
    expect(screen.queryByRole("group", { name: "Confirm removal" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Undo import" })).toBeNull();
    const [call] = sentRequests();
    expect(call.method).toBe("POST");
    expect(call.url).toBe("https://api.test.example/api/v1/members/import/batches/b-done/undo");
  });

  test("focusing a chip near either edge scrolls the filter strip to reveal its ring", () => {
    mount();
    const group = screen.getByRole("group", { name: "Filter import history" });
    const completed = within(group).getByRole("button", { name: /Completed 1/ });
    const all = within(group).getByRole("button", { name: /All 3/ });
    const rect = (left: number, right: number): DOMRect => ({
      left,
      right,
      top: 0,
      bottom: 24,
      width: right - left,
      height: 24,
      x: left,
      y: 0,
      toJSON: () => ({}),
    });
    Object.defineProperty(group, "scrollLeft", { value: 0, writable: true, configurable: true });
    Object.defineProperty(group, "getBoundingClientRect", {
      value: () => rect(0, 100),
      configurable: true,
    });
    Object.defineProperty(completed, "getBoundingClientRect", {
      value: () => rect(90, 110),
      configurable: true,
    });
    fireEvent.focus(completed);
    expect(group.scrollLeft).toBe(14);

    group.scrollLeft = 0;
    Object.defineProperty(all, "getBoundingClientRect", {
      value: () => rect(-10, 20),
      configurable: true,
    });
    fireEvent.focus(all);
    expect(group.scrollLeft).toBe(-14);
  });
});
