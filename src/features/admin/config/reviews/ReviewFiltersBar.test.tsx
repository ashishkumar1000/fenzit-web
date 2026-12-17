import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, NavigationType, RouterProvider, useLoaderData } from "react-router";
import { filtersFromUrl, type ReviewFilters } from "../reviewsQuery";
import { ReviewFiltersBar } from "./ReviewFiltersBar";

afterEach(cleanup);

function filters(overrides: Partial<ReviewFilters> = {}): ReviewFilters {
  return { stars: [], unreplied: false, versionCode: "", q: "", limit: 25, ...overrides };
}

function renderBar(applied: ReviewFilters = filters(), initialEntry = "/admin/config?tab=reviews") {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/config",
        element: <ReviewFiltersBar filters={applied} />,
      },
    ],
    { initialEntries: [initialEntry] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

function checkbox(name: string): HTMLInputElement {
  return screen.getByRole("checkbox", { name }) as HTMLInputElement;
}

function searchParams(router: ReturnType<typeof renderBar>): URLSearchParams {
  return new URLSearchParams(router.state.location.search);
}

function AppliedBar() {
  const applied = useLoaderData() as ReviewFilters;
  return <ReviewFiltersBar filters={applied} />;
}

function renderAppliedBar(initialEntry = "/admin/config?tab=reviews") {
  const router = createMemoryRouter(
    [
      {
        path: "/admin/config",
        element: <AppliedBar />,
        loader: ({ request }) => filtersFromUrl(new URL(request.url).searchParams),
        HydrateFallback: () => null,
      },
    ],
    { initialEntries: [initialEntry] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("ReviewFiltersBar — reflects the applied filters", () => {
  it("shows every star chip unchecked and no Clear link for the default filters", () => {
    renderBar();
    for (const star of [5, 4, 3, 2, 1]) {
      expect(checkbox(`${star}★`).checked).toBe(false);
    }
    expect(checkbox("Waiting for a reply").checked).toBe(false);
    expect(screen.getByLabelText("Search review text")).toHaveValue("");
    expect(screen.getByLabelText("Build number")).toHaveValue("");
    expect(screen.getByLabelText("Search review text")).toHaveAttribute("maxLength", "100");
    expect(screen.getByLabelText("Build number")).toHaveAttribute("maxLength", "9");
    expect(screen.queryByRole("link", { name: "Clear" })).toBeNull();
  });

  it("prefills every control from the applied filters and links Clear to the reviews tab", () => {
    renderBar(filters({ stars: [1, 4], unreplied: true, q: "crash", versionCode: "42" }));

    expect(checkbox("4★").checked).toBe(true);
    expect(checkbox("1★").checked).toBe(true);
    expect(checkbox("5★").checked).toBe(false);
    expect(checkbox("Waiting for a reply").checked).toBe(true);
    expect(screen.getByLabelText("Search review text")).toHaveValue("crash");
    expect(screen.getByLabelText("Build number")).toHaveValue("42");
    expect(screen.getByRole("link", { name: "Clear" })).toHaveAttribute(
      "href",
      "/admin/config?tab=reviews",
    );
  });

  const active: Array<[string, Partial<ReviewFilters>]> = [
    ["stars", { stars: [3] }],
    ["unreplied", { unreplied: true }],
    ["versionCode", { versionCode: "9" }],
    ["q", { q: "slow" }],
  ];
  it.each(active)("shows Clear when only %s is active", (_name, overrides) => {
    renderBar(filters(overrides));
    expect(screen.getByRole("link", { name: "Clear" })).toBeInTheDocument();
  });
});

describe("ReviewFiltersBar — filters live in the URL", () => {
  it("submits a star chip change at once as a replacing GET to the reviews tab", async () => {
    const router = renderBar();

    fireEvent.click(checkbox("4★"));

    await waitFor(() => expect(router.state.location.search).not.toBe("?tab=reviews"));
    const params = searchParams(router);
    expect(params.get("tab")).toBe("reviews");
    expect(params.getAll("stars")).toEqual(["4"]);
    expect(params.get("unreplied")).toBeNull();
    expect(router.state.historyAction).toBe(NavigationType.Replace);
  });

  it("submits the waiting-for-a-reply switch change at once", async () => {
    const router = renderBar();

    fireEvent.click(checkbox("Waiting for a reply"));

    await waitFor(() => expect(searchParams(router).get("unreplied")).toBe("1"));
    expect(searchParams(router).get("tab")).toBe("reviews");
    expect(searchParams(router).get("stars")).toBeNull();
  });

  it("holds typed search and build values until Apply, then sends them in the query", async () => {
    const router = renderBar();
    const search = screen.getByLabelText("Search review text");
    const build = screen.getByLabelText("Build number");

    fireEvent.change(search, { target: { value: "great app" } });
    fireEvent.change(build, { target: { value: "42" } });
    expect(router.state.location.search).toBe("?tab=reviews");
    expect(router.state.navigation.state).toBe("idle");

    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => expect(searchParams(router).get("q")).toBe("great app"));
    expect(searchParams(router).get("version")).toBe("42");
    expect(searchParams(router).get("tab")).toBe("reviews");
  });

  it("navigates back to the plain reviews tab when Clear is clicked", async () => {
    const router = renderBar(
      filters({ stars: [4], q: "crash" }),
      "/admin/config?tab=reviews&stars=4&q=crash",
    );

    fireEvent.click(screen.getByRole("link", { name: "Clear" }));

    await waitFor(() => expect(router.state.location.search).toBe("?tab=reviews"));
  });

  it("remounts the controls from the applied URL after applying and clearing filters", async () => {
    const router = renderAppliedBar();
    await screen.findByLabelText("Search review text");

    fireEvent.click(checkbox("4★"));
    await waitFor(() => expect(searchParams(router).getAll("stars")).toEqual(["4"]));
    await screen.findByRole("link", { name: "Clear" });
    expect(checkbox("4★").checked).toBe(true);

    fireEvent.change(screen.getByLabelText("Search review text"), {
      target: { value: "crash" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(searchParams(router).get("q")).toBe("crash"));
    await waitFor(() => expect(screen.getByLabelText("Search review text")).toHaveValue("crash"));
    expect(checkbox("4★").checked).toBe(true);

    fireEvent.click(screen.getByRole("link", { name: "Clear" }));
    await waitFor(() => expect(router.state.location.search).toBe("?tab=reviews"));
    await waitFor(() => expect(checkbox("4★").checked).toBe(false));
    expect(screen.getByLabelText("Search review text")).toHaveValue("");
    expect(screen.queryByRole("link", { name: "Clear" })).toBeNull();
  });
});
