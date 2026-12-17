import { afterEach, describe, expect, it } from "bun:test";
import { createMemoryRouter, RouterProvider } from "react-router";
import { render, waitFor } from "@testing-library/react";
import { routes } from "./routes";
import { writeSession } from "../services/session";

// Route-level wiring not covered by the page tests: the retired approvals
// address redirects into the Jobs approval tab keeping its query, the lazy
// holiday routes resolve their real page component/loader/action, and the
// profile route's revalidation predicate fires on pathname, tab or month.

type RouteNode = (typeof routes)[number];

type LazyResult = {
  Component?: unknown;
  loader?: unknown;
  action?: unknown;
};

afterEach(() => {
  window.localStorage.clear();
});

function allRoutes(list: RouteNode[] = routes): RouteNode[] {
  return list.flatMap((route) => [
    route,
    ...(route.children ? allRoutes(route.children as RouteNode[]) : []),
  ]);
}

describe("route wiring: retargeted addresses and lazy routes", () => {
  it("sends the retired approvals path to the Jobs approval tab with its query intact", async () => {
    writeSession({ token: "tok-1", name: "Ravi" });
    const router = createMemoryRouter(routes, {
      initialEntries: ["/admin/company/approvals?status=pending&page=2"],
    });
    render(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/admin/company/jobs");
    });
    const params = new URLSearchParams(router.state.location.search);
    expect(params.get("tab")).toBe("approval");
    expect(params.get("status")).toBe("pending");
    expect(params.get("page")).toBe("2");
  });

  it("resolves the lazy holiday routes to their real component, loader and action", async () => {
    const holidays = allRoutes().find((route) => route.path === "company/holidays");
    const schedule = allRoutes().find((route) => route.path === "company/holidays/schedule");
    expect(typeof holidays?.lazy).toBe("function");
    expect(typeof schedule?.lazy).toBe("function");

    const lazyHolidays = holidays!.lazy as unknown as () => Promise<LazyResult>;
    const loaded = await lazyHolidays();
    expect(typeof loaded.Component).toBe("function");
    expect(typeof loaded.loader).toBe("function");
    expect(typeof loaded.action).toBe("function");

    const lazySchedule = schedule!.lazy as unknown as () => Promise<LazyResult>;
    const scheduleLoaded = await lazySchedule();
    expect(typeof scheduleLoaded.Component).toBe("function");
    expect(typeof scheduleLoaded.loader).toBe("function");
    expect(typeof scheduleLoaded.action).toBe("function");
    expect(scheduleLoaded.Component).not.toBe(loaded.Component);
    expect(scheduleLoaded.loader).not.toBe(loaded.loader);
  });

  it("keeps the profile route when pathname changes and revalidates on tab or month moves", async () => {
    const employeeRoute = allRoutes().find((route) => route.path === "company/employees/:userId");
    expect(typeof employeeRoute?.shouldRevalidate).toBe("function");
    const shouldRevalidate = employeeRoute!.shouldRevalidate!;
    const baseUrl = new URL("https://fenzit.test/admin/company/employees/u-a?tab=master");
    const call = (current: URL, next: URL, formMethod?: string) =>
      shouldRevalidate({
        currentUrl: current,
        nextUrl: next,
        formMethod,
      } as unknown as Parameters<typeof shouldRevalidate>[0]);

    expect(call(baseUrl, baseUrl)).toBe(true);
    expect(call(baseUrl, new URL("https://fenzit.test/admin/company/employees/u-a?tab=jobs"))).toBe(
      true,
    );
    expect(
      call(baseUrl, new URL("https://fenzit.test/admin/company/employees/u-a?tab=attendance")),
    ).toBe(true);
    expect(
      call(
        baseUrl,
        new URL("https://fenzit.test/admin/company/employees/u-a?tab=master&month=2026-10"),
      ),
    ).toBe(true);
    expect(
      call(baseUrl, new URL("https://fenzit.test/admin/company/employees/u-b?tab=master")),
    ).toBe(true);
    expect(
      call(baseUrl, new URL("https://fenzit.test/admin/company/employees/u-a?tab=master"), "POST"),
    ).toBe(true);
  });
});
