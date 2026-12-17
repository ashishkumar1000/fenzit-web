import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routes } from "../app/routes";
import { writeSession } from "../services/session";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../testing/fetchMock";

// The staff deletion queue: a request can be resolved once, so the page asks
// before it resolves. This file pins the ask — a first press only shows the
// consequence, and only the confirm reaches the wire.

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  setRespond(respondDefault);
});

afterEach(() => {
  restoreFetchMock();
  window.localStorage.clear();
  cleanup();
});

function respondDefault(url: string): Response {
  if (url.endsWith("/users/me")) {
    return jsonResponse({
      id: "u-staff",
      role: "platform_admin",
      name: "Ravi Staff",
      platformAdmin: true,
    });
  }
  if (url.includes("/admin/account-deletion-requests?status=open")) {
    return jsonResponse([
      {
        id: "dr-1",
        name: "Asha Rao",
        phoneNumber: "9876543210",
        countryCode: "+91",
        source: "app",
        requestedAt: "2026-11-19T10:00:00+05:30",
      },
    ]);
  }
  if (url.includes("/admin/account-deletion-requests/dr-1/resolve")) {
    return jsonResponse({ requestId: "dr-1", action: "complete", resolvedAt: "2026-11-30" });
  }
  return jsonResponse({});
}

function renderQueue(): void {
  writeSession({ token: "tok-staff", name: "Ravi" });
  const router = createMemoryRouter(routes, { initialEntries: ["/admin/deletion-requests"] });
  render(<RouterProvider router={router} />);
}

describe("Deletion requests: resolving is final, so it asks first", () => {
  it("heads the page h1 then its list card at h2, never skipping a level", async () => {
    renderQueue();
    const h1 = await screen.findByRole("heading", { level: 1, name: "Delete requests" });
    expect(h1.textContent).toBe("Delete requests");
    expect(
      await screen.findByRole("heading", { level: 2, name: "Deletion requests" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading").map((h) => Number(h.tagName.slice(1)))).toEqual([1, 2]);
  });

  it("shows the consequence on the first press and posts nothing", async () => {
    renderQueue();
    const mark = await screen.findByRole("button", { name: /Mark request from Asha Rao as done/ });
    fireEvent.click(mark);
    expect(screen.getByText(/cannot be changed/)).toBeInTheDocument();
    expect(sentRequests().some((r) => r.url.includes("/resolve") && r.method === "POST")).toBe(
      false,
    );
    // The confirm carries the row's own id and the chosen action.
    fireEvent.click(screen.getByRole("button", { name: /Yes, mark it done/ }));
    await waitFor(() => {
      const posted = sentRequests().filter((r) => r.url.includes("/resolve"));
      expect(posted).toHaveLength(1);
      expect(posted[0].body).toEqual({ action: "complete" });
    });
  });

  it("keeps the request open when the confirm is declined", async () => {
    renderQueue();
    fireEvent.click(await screen.findByRole("button", { name: /Reject request from Asha Rao/ }));
    fireEvent.click(screen.getByRole("button", { name: /Keep it open/ }));
    expect(
      await screen.findByRole("button", { name: /Reject request from Asha Rao/ }),
    ).toBeTruthy();
    expect(sentRequests().some((r) => r.url.includes("/resolve"))).toBe(false);
  });
});

describe("Deletion requests: a failed read", () => {
  it("keeps its sentence and retry, and draws the section scene", async () => {
    setRespond((url) => {
      if (url.includes("/admin/account-deletion-requests?status=open")) {
        return jsonResponse({ error_code: "INTERNAL_ERROR", message: "boom" }, 500);
      }
      return respondDefault(url);
    });
    renderQueue();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The request list could not load.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();

    const card = alert.closest("section");
    if (card === null) throw new Error("the alert left its card");
    const art = card.querySelector("svg");
    expect(art).not.toBeNull();
    expect(art).toHaveAttribute("aria-hidden", "true");
    expect(art?.textContent).toBe("");
  });
});

function requestRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "dr-1",
    name: "Asha Rao",
    phoneNumber: "9876543210",
    countryCode: "+91",
    source: "app",
    requestedAt: "2026-11-19T10:00:00+05:30",
    ...overrides,
  };
}

function serveQueue(
  rows: () => Record<string, unknown>[],
  resolve?: () => Response | Promise<Response>,
): void {
  setRespond((url) => {
    if (url.endsWith("/users/me")) return respondDefault(url);
    if (url.includes("/admin/account-deletion-requests?status=open")) return jsonResponse(rows());
    if (url.includes("/resolve")) {
      return resolve ? resolve() : jsonResponse({ requestId: "dr-1", action: "complete" });
    }
    return jsonResponse({});
  });
}

function deferredResponse(): { promise: Promise<Response>; release: (r: Response) => void } {
  let release: (r: Response) => void = () => {};
  const promise = new Promise<Response>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

describe("Deletion requests: the queue's rows and boundaries", () => {
  it("an empty queue says so and hides the oldest-50 note", async () => {
    serveQueue(() => []);
    renderQueue();
    expect(
      await screen.findByText("No requests are waiting. New requests appear here."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).toBeNull();
    expect(screen.queryByText(/Showing the oldest/)).toBeNull();
  });

  it("names a nameless account by its last four digits, and says when it came from the website", async () => {
    serveQueue(() => [
      requestRow({ id: "dr-1", name: "   ", phoneNumber: "9000012345", source: "web" }),
    ]);
    renderQueue();
    expect(await screen.findByText("No name on this account")).toBeInTheDocument();
    expect(screen.getByText(/asked from the website/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Mark request from number ending 2345 as done" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Reject request from number ending 2345" }),
    ).toBeEnabled();
  });

  it("offers confirmation for reject and posts the reject action", async () => {
    serveQueue(() => [requestRow()]);
    renderQueue();
    fireEvent.click(await screen.findByRole("button", { name: /Reject request from Asha Rao/ }));
    expect(
      screen.getByText("Reject this request? The decision is recorded and cannot be changed."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Yes, reject it" }));
    await waitFor(() => {
      const post = sentRequests().find((r) => r.url.includes("/resolve"));
      expect(post?.method).toBe("POST");
      expect(post?.body).toEqual({ action: "reject" });
    });
  });

  it("shows Saving… and disables both decision buttons while the resolve is in flight", async () => {
    serveQueue(() => [requestRow()]);
    const pending = deferredResponse();
    renderQueue();
    fireEvent.click(
      await screen.findByRole("button", { name: /Mark request from Asha Rao as done/ }),
    );
    const group = screen.getByRole("group", { name: "Confirm the decision" });
    serveQueue(
      () => [requestRow()],
      () => pending.promise,
    );
    // Re-wire without re-rendering the already-mounted page: the form post uses
    // the responder active at request time.
    fireEvent.click(screen.getByRole("button", { name: "Yes, mark it done" }));
    await waitFor(() => {
      expect(sentRequests().some((r) => r.url.includes("/resolve"))).toBe(true);
    });
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(within(group).getByRole("button", { name: "Keep it open" })).toBeDisabled();
    pending.release(jsonResponse({ requestId: "dr-1", action: "complete" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Yes, mark it done" })).toBeEnabled(),
    );
  });

  it("shows the oldest-50 note only once the queue reaches 50 rows", async () => {
    const rows = Array.from({ length: 49 }, (_, index) =>
      requestRow({
        id: `dr-${index}`,
        name: `Person ${index}`,
        phoneNumber: `98765${String(index).padStart(5, "0")}`,
      }),
    );
    serveQueue(() => rows);
    renderQueue();
    await screen.findByText("Person 0");
    expect(screen.queryByText("Showing the oldest 50 open requests.")).toBeNull();
    cleanup();

    rows.push(requestRow({ id: "dr-49", name: "Person 49", phoneNumber: "9876599999" }));
    renderQueue();
    await screen.findByText("Person 49");
    expect(screen.getByText("Showing the oldest 50 open requests.")).toBeInTheDocument();
  });
});

describe("Deletion requests: a failed resolve", () => {
  it("shows the refusal on its row, using the error_code copy", async () => {
    serveQueue(
      () => [requestRow()],
      () =>
        jsonResponse({ error_code: "DELETION_REQUEST_ALREADY_RESOLVED", message: "taken" }, 409),
    );
    renderQueue();
    const row = (await screen.findByText("Asha Rao")).closest("li") as HTMLElement;
    fireEvent.click(
      within(row).getByRole("button", { name: /Mark request from Asha Rao as done/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Yes, mark it done" }));
    const alert = await within(row).findByRole("alert");
    expect(alert).toHaveTextContent(
      "Someone already handled this request. The list has been refreshed.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("moves the refusal to page level when the row has left the queue", async () => {
    let gets = 0;
    serveQueue(
      () => {
        gets += 1;
        return gets === 1 ? [requestRow()] : [];
      },
      () =>
        jsonResponse({ error_code: "DELETION_REQUEST_ALREADY_RESOLVED", message: "taken" }, 409),
    );
    renderQueue();
    fireEvent.click(
      await screen.findByRole("button", { name: /Mark request from Asha Rao as done/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Yes, mark it done" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Someone already handled this request. The list has been refreshed.",
    );
    expect(
      screen.getByText("No requests are waiting. New requests appear here."),
    ).toBeInTheDocument();
  });
});
