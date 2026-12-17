import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { AnomalyRow, IssueRow, ListingPayload } from "../playApi";
import { AnomalyBanner } from "./AnomalyBanner";
import { IssuesBody } from "./IssuesBody";
import { ListingBody } from "./ListingBody";
import { StatusPill } from "./StatusPill";

afterEach(cleanup);

function issue(overrides: Partial<IssueRow> = {}): IssueRow {
  return {
    type: "CRASH",
    cause: "NullPointerException",
    location: "com.fenzit.MainActivity.onCreate",
    users: 100,
    reports: 140,
    lastSeen: null,
    firstVersionCode: null,
    lastVersionCode: null,
    link: null,
    ...overrides,
  };
}

describe("IssuesBody — top crashes and freezes", () => {
  it("says the week is clear when there are no clusters", () => {
    render(<IssuesBody issues={[]} />);

    expect(screen.getByText("No crash or freeze clusters in the last 7 days.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("labels crash, freeze and other issue types and falls back for a missing cause", () => {
    const { container } = render(
      <IssuesBody
        issues={[
          issue({ type: "CRASH", cause: "Boom" }),
          issue({ type: "ANR", cause: "Frozen" }),
          issue({ type: null, cause: null, location: null }),
        ]}
      />,
    );

    expect(screen.getByText("Crash")).toBeInTheDocument();
    expect(screen.getByText("Freeze")).toBeInTheDocument();
    expect(screen.getByText("Other issue")).toBeInTheDocument();
    expect(screen.getByText("Boom")).toBeInTheDocument();
    expect(screen.getByText("Frozen")).toBeInTheDocument();
    expect(screen.getByText("Unknown cause")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    const bars = [...container.querySelectorAll('[aria-hidden="true"]')];
    expect(bars).toHaveLength(3);
  });

  it("shows user and report counts, build range, last seen and a safe Play Console link", () => {
    const recent = new Date(Date.now() - 20_000).toISOString();
    render(
      <IssuesBody
        issues={[
          issue({
            users: 1234,
            reports: 1500,
            firstVersionCode: "150",
            lastVersionCode: "151",
            lastSeen: recent,
            link: "https://play.google.com/console/app/1/quality",
          }),
        ]}
      />,
    );

    const item = screen.getByRole("listitem");
    expect(item.textContent).toContain("1,234 users · 1,500 reports");
    expect(item.textContent).toContain("builds 150–151");
    expect(item.textContent).toContain("last seen just now");
    const link = within(item).getByRole("link", { name: "Open in Play Console" });
    expect(link).toHaveAttribute("href", "https://play.google.com/console/app/1/quality");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("shows an open build range, omits missing optional parts and rejects an unsafe link", () => {
    const { container } = render(
      <IssuesBody
        issues={[
          issue({
            firstVersionCode: "150",
            lastVersionCode: null,
            lastSeen: null,
            link: "http://play.google.com/console",
          }),
        ]}
      />,
    );

    const item = screen.getByRole("listitem");
    expect(item.textContent).toContain("builds 150–?");
    expect(item.textContent).not.toContain("last seen");
    expect(within(item).queryByRole("link")).toBeNull();
    expect(screen.queryByText("Open in Play Console")).toBeNull();
    expect(container.textContent).not.toContain("NaN");
  });
});

describe("ListingBody — the store window", () => {
  const listing = (overrides: Partial<ListingPayload> = {}): ListingPayload => ({
    defaultLanguage: "en-IN",
    contactEmail: "help@fenzit.com",
    contactWebsite: "https://fenzit.com/app",
    listings: [
      { language: "hi-IN", title: "Fenzit Hindi", shortDescription: "Hindi short" },
      { language: "en-IN", title: "Fenzit", shortDescription: "Hiring made simple" },
    ],
    countries: 12,
    ...overrides,
  });

  it("previews the default listing and lists facts with a safe website link", () => {
    render(<ListingBody listing={listing()} />);

    expect(screen.getByText("Fenzit")).toBeInTheDocument();
    expect(screen.getByText("Hiring made simple")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "fenzit.com/app" });
    expect(link).toHaveAttribute("href", "https://fenzit.com/app");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");

    const valueOf = (label: string) => screen.getByText(label).nextElementSibling?.textContent;
    expect(valueOf("Countries")).toBe("12");
    expect(valueOf("Languages")).toBe("2");
    expect(valueOf("Default language")).toBe("en-IN");
    expect(valueOf("Contact email")).toBe("help@fenzit.com");
    expect(valueOf("Website")).toBe("fenzit.com/app");
  });

  it("falls back to the first listing when the default language has no row", () => {
    render(
      <ListingBody
        listing={listing({
          defaultLanguage: "fr-FR",
          listings: [{ language: "hi-IN", title: "Hindi app", shortDescription: "Short" }],
        })}
      />,
    );

    expect(screen.getByText("Hindi app")).toBeInTheDocument();
    expect(screen.getByText("Short")).toBeInTheDocument();
  });

  it("shows dashes for missing facts and no preview when the store has no listings", () => {
    render(
      <ListingBody
        listing={listing({
          defaultLanguage: null,
          contactEmail: null,
          contactWebsite: null,
          countries: null,
          listings: [],
        })}
      />,
    );

    const valueOf = (label: string) => screen.getByText(label).nextElementSibling?.textContent;
    expect(valueOf("Countries")).toBe("—");
    expect(valueOf("Languages")).toBe("0");
    expect(valueOf("Default language")).toBe("—");
    expect(valueOf("Contact email")).toBe("—");
    expect(valueOf("Website")).toBe("—");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("renders a non-https website as plain text rather than a link", () => {
    render(<ListingBody listing={listing({ contactWebsite: "http://fenzit.com" })} />);

    expect(screen.getByText("http://fenzit.com")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("AnomalyBanner — Google Play spikes", () => {
  const anomaly = (overrides: Partial<AnomalyRow> = {}): AnomalyRow => ({
    metricSet: "crashRateMetricSet",
    metric: "crashRate",
    value: 0.02,
    startDate: "2026-12-01T00:00:00.000Z",
    ...overrides,
  });

  it("renders nothing when there are no anomalies", () => {
    const { container } = render(<AnomalyBanner anomalies={[]} />);

    expect(container.firstChild).toBeNull();
  });

  it("announces a single spike and its start date", () => {
    render(<AnomalyBanner anomalies={[anomaly()]} />);

    const banner = screen.getByRole("status", { name: "Spikes Google Play detected" });
    expect(within(banner).getByText("Google Play spotted a spike")).toBeInTheDocument();
    expect(within(banner).getByText("Crash rate jumped from 1 Dec 2026.")).toBeInTheDocument();
  });

  it("maps known metric sets, counts spikes and falls back for unknown sets", () => {
    const anomalies = [
      anomaly({ metricSet: "crashRateMetricSet" }),
      anomaly({ metricSet: "anrRateMetricSet", startDate: null }),
      anomaly({ metricSet: "slowStartRateMetricSet" }),
      anomaly({ metricSet: "slowRenderingRateMetricSet" }),
      anomaly({ metricSet: "excessiveWakeupRateMetricSet" }),
      anomaly({ metricSet: "stuckBackgroundWakelockRateMetricSet" }),
      anomaly({ metricSet: "customMetric" }),
      anomaly({ metricSet: null }),
    ];
    const { container } = render(<AnomalyBanner anomalies={anomalies} />);

    expect(screen.getByText("Google Play spotted 8 spikes")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(items[0]).toBe("Crash rate jumped from 1 Dec 2026.");
    expect(items[1]).toBe("ANR rate jumped.");
    expect(items[2]).toBe("Slow starts jumped from 1 Dec 2026.");
    expect(items[3]).toBe("Slow frames jumped from 1 Dec 2026.");
    expect(items[4]).toBe("Wake-ups jumped from 1 Dec 2026.");
    expect(items[5]).toBe("Stuck wake locks jumped from 1 Dec 2026.");
    expect(items[6]).toBe("customMetric jumped from 1 Dec 2026.");
    expect(items[7]).toBe("A metric jumped from 1 Dec 2026.");
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("StatusPill", () => {
  it("shows the given label for every tone", () => {
    for (const [tone, label] of [
      ["good", "Live for everyone"],
      ["progress", "Rolling out 20%"],
      ["warn", "In review"],
      ["bad", "Halted at 10%"],
      ["neutral", "Draft"],
    ] as const) {
      render(<StatusPill tone={tone} label={label} />);
      expect(screen.getByText(label)).toBeInTheDocument();
      cleanup();
    }
  });
});
