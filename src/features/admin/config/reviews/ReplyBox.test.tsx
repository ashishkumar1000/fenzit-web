import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import {
  clearApiBase,
  installFetchMock,
  jsonResponse,
  restoreFetchMock,
  sentRequests,
  setRespond,
  useApiBase,
} from "../../../../testing/fetchMock";
import type { Review } from "../playApi";
import { playActions } from "../playActions";
import { ReplyBox } from "./ReplyBox";

beforeAll(() => {
  useApiBase();
});

afterAll(() => {
  clearApiBase();
});

beforeEach(() => {
  installFetchMock();
  setRespond((url) => {
    if (url.endsWith("/reply")) {
      return jsonResponse({ replyText: "Thanks", replyUpdatedAt: new Date().toISOString() });
    }
    return jsonResponse({}, 500);
  });
});

afterEach(() => {
  cleanup();
  restoreFetchMock();
});

function review(overrides: Partial<Review> = {}): Review {
  return {
    reviewId: "r-1",
    author: "Asha Rao",
    stars: 4,
    text: "Great app",
    language: "en",
    versionName: "1.4.1",
    versionCode: 100,
    device: "Pixel 8",
    androidVersion: 34,
    thumbsUp: 0,
    updatedAt: new Date().toISOString(),
    replyText: null,
    replyUpdatedAt: null,
    ...overrides,
  };
}

function renderBox(props: Omit<Partial<Parameters<typeof ReplyBox>[0]>, "onDone"> = {}) {
  const onDone = mock(() => {});
  const router = createMemoryRouter(
    [
      {
        path: "/admin/config",
        element: (
          <ReplyBox
            review={props.review ?? review()}
            startOpen={props.startOpen ?? true}
            onDone={onDone}
          />
        ),
        action: async ({ request }) => playActions("t-review", "reply", await request.formData()),
      },
    ],
    { initialEntries: ["/admin/config?tab=reviews"] },
  );
  render(<RouterProvider router={router} />);
  return { onDone };
}

function textarea(): HTMLTextAreaElement {
  return screen.getByRole("textbox") as HTMLTextAreaElement;
}

describe("ReplyBox — opening, labels and counters", () => {
  it("starts as a Reply button with a decorative glyph and opens the reply field on click", () => {
    renderBox({ startOpen: false });
    const open = screen.getByRole("button", { name: "Reply" });
    expect(open.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByRole("textbox")).toBeNull();

    fireEvent.click(open);

    expect(screen.getByLabelText("Your reply — it is public on Google Play")).toBe(textarea());
  });

  it("labels an existing reply as an edit and starts with its saved text", () => {
    renderBox({ review: review({ replyText: "Existing reply" }), startOpen: true });

    expect(screen.getByLabelText("Edit your reply — it is public on Google Play")).toBe(textarea());
    expect(textarea().value).toBe("Existing reply");
  });

  it("counts normalised characters and raises aria-live only near the limit", () => {
    renderBox();
    const field = textarea();
    const counter = document.getElementById(`${field.id}-count`);
    expect(counter?.textContent).toBe("0 / 350");
    expect(counter?.getAttribute("aria-live")).toBe("off");

    fireEvent.change(field, { target: { value: "a".repeat(310) } });
    expect(counter?.textContent).toBe("310 / 350");
    expect(counter?.getAttribute("aria-live")).toBe("off");

    fireEvent.change(field, { target: { value: "a".repeat(311) } });
    expect(counter?.textContent).toBe("311 / 350");
    expect(counter?.getAttribute("aria-live")).toBe("polite");
  });

  it("links the textarea ids and marks invalid only after a failed send", () => {
    renderBox();
    const field = textarea();
    expect(field.getAttribute("aria-invalid")).toBeNull();
    expect(field.getAttribute("aria-describedby")).toBe(`${field.id}-count ${field.id}-msg`);

    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));

    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(`${field.id}-msg`)?.textContent).toBe("Write a reply first.");
  });
});

describe("ReplyBox — client validation blocks bad replies before any request", () => {
  it("refuses an empty reply, then clears the message when text is typed", () => {
    renderBox();
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    expect(screen.getByText("Write a reply first.")).toBeTruthy();
    expect(sentRequests()).toHaveLength(0);

    fireEvent.change(textarea(), { target: { value: "Thanks for the feedback" } });

    expect(screen.queryByText("Write a reply first.")).toBeNull();
    expect(textarea().getAttribute("aria-invalid")).toBeNull();
    expect(sentRequests()).toHaveLength(0);
  });

  it("refuses an over-limit reply and a reply with a tab", () => {
    renderBox();
    const field = textarea();

    fireEvent.change(field, { target: { value: "a".repeat(351) } });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    expect(screen.getByText("Keep the reply to 350 characters or fewer.")).toBeTruthy();

    fireEvent.change(field, { target: { value: "hello\tworld" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    expect(screen.getByText("Use plain text only: no tabs or special characters.")).toBeTruthy();
    expect(sentRequests()).toHaveLength(0);
  });
});

describe("ReplyBox — sending and cancelling", () => {
  it("posts the normalised reply to the encoded review path while disabling the box", async () => {
    let resolveReply: (response: Response) => void = () => {};
    setRespond(
      () =>
        new Promise<Response>((resolve) => {
          resolveReply = resolve;
        }),
    );
    renderBox({ review: review({ reviewId: "review/42" }) });
    fireEvent.change(textarea(), { target: { value: "  Great app\r\nthanks  " } });

    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled());
    expect(textarea()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(sentRequests()).toHaveLength(1);
    const sent = sentRequests()[0];
    expect(sent.method).toBe("POST");
    expect(sent.url).toBe("https://api.test.example/api/v1/admin/play/reviews/review%2F42/reply");
    expect(sent.headers.get("Authorization")).toBe("Bearer t-review");
    expect(sent.headers.get("Content-Type")).toBe("application/json");
    expect(sent.body).toEqual({ replyText: "Great app\nthanks" });

    await act(async () => {
      resolveReply(
        jsonResponse({ replyText: "Great app\nthanks", replyUpdatedAt: new Date().toISOString() }),
      );
    });
    await waitFor(() => expect(screen.getByRole("button", { name: "Send reply" })).toBeEnabled());
    expect(sentRequests()).toHaveLength(1);
  });

  it("shows the server's mapped reply failure as an alert", async () => {
    setRespond(() => jsonResponse({ error_code: "PLAY_UPSTREAM_ERROR", message: "upstream" }, 502));
    renderBox();
    fireEvent.change(textarea(), { target: { value: "Thanks" } });

    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "Can't reach Google Play right now, or the Play account lacks permission. Try again in a minute.",
    );
    expect(sentRequests()).toHaveLength(1);
  });

  it("cancels back to the original reply text without sending anything", () => {
    const { onDone } = renderBox({
      review: review({ replyText: "Existing reply" }),
      startOpen: true,
    });
    fireEvent.change(textarea(), { target: { value: "Changed" } });

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onDone).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(sentRequests()).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Reply" }));
    expect(textarea().value).toBe("Existing reply");
  });
});
