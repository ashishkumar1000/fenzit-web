import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { PlayVitals } from "../playApi";
import { Gauge } from "./Gauge";
import { VitalsBody } from "./VitalsBody";

afterEach(cleanup);

type VitalsData = NonNullable<PlayVitals["vitals"]["data"]>;
type VitalsDay = VitalsData["crash"]["daily"][number];

function day(date: string, overrides: Partial<VitalsDay> = {}): VitalsDay {
  return {
    date,
    rate: 0.01,
    rawRate: 0.01,
    rate28d: 0.01,
    users: 100,
    ...overrides,
  };
}

function vitalsData(overrides: Partial<VitalsData> = {}): VitalsData {
  return {
    crash: {
      daily: [day("2026-12-01"), day("2026-12-02", { rate28d: 0.012, users: 1234567 })],
      byVersion: [{ versionCode: "150", rate: 0.01, users: 1234 }],
    },
    anr: {
      daily: [day("2026-12-01", { rate28d: 0.004 }), day("2026-12-02", { rate28d: 0.004 })],
      byVersion: [{ versionCode: "150", rate: 0.02, users: 1234 }],
    },
    slowStart: 0.023,
    slowRendering: 0.005,
    ...overrides,
  };
}

function playVitals(overrides: Partial<PlayVitals> = {}): PlayVitals {
  return {
    vitals: {
      data: vitalsData(),
      fetchedAt: "2026-12-17T10:00:00.000Z",
      stale: false,
      error: null,
    },
    issues: { data: [], fetchedAt: null, stale: false, error: null },
    thresholds: { crash: 0.0109, anr: 0.0047 },
    ...overrides,
  };
}

describe("Gauge", () => {
  it("reports a reading under or on the threshold as healthy with the Play line", () => {
    render(
      <Gauge label="Crash rate" hint="Users who saw a crash" value={0.005} threshold={0.0109} />,
    );
    expect(screen.getByText("0.50%")).toBeInTheDocument();
    expect(screen.getByText("Healthy")).toBeInTheDocument();
    expect(
      screen.getByText("Users who saw a crash. Play flags apps above 1.09%."),
    ).toBeInTheDocument();

    cleanup();
    render(
      <Gauge label="Crash rate" hint="Users who saw a crash" value={0.0109} threshold={0.0109} />,
    );
    expect(screen.getByText("Healthy")).toBeInTheDocument();
    expect(screen.queryByText("Over threshold")).toBeNull();
  });

  it("marks a reading above the threshold as over it", () => {
    render(
      <Gauge
        label="ANR rate"
        hint="Users who saw the app freeze"
        value={0.02}
        threshold={0.0109}
      />,
    );

    expect(screen.getByText("Over threshold")).toBeInTheDocument();
    expect(screen.getByText("2.00%")).toBeInTheDocument();
  });

  it("shows No data and a dash for a missing reading", () => {
    render(<Gauge label="ANR rate" hint="Freeze" value={null} threshold={0.0047} />);

    expect(screen.getByText("No data")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText("Healthy")).toBeNull();
  });

  it("keeps the dial decorative so the text reading is the accessible value", () => {
    const { container } = render(
      <Gauge label="ANR rate" hint="Freeze" value={0.001} threshold={0.0047} />,
    );
    const svg = container.querySelector("svg");

    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
    expect(screen.queryByRole("img")).toBeNull();
  });
});

describe("VitalsBody — no snapshot", () => {
  it("renders nothing beyond the wrapper when the vitals envelope has no data", () => {
    const { container } = render(
      <VitalsBody vitals={playVitals({ vitals: { ...playVitals().vitals, data: null } })} />,
    );

    expect(container.querySelector("table")).toBeNull();
    expect(container.querySelector("figure")).toBeNull();
    expect(screen.queryByText("Crash rate")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });
});

describe("VitalsBody — snapshot with health data", () => {
  it("shows both gauges, the sampled users and the slow start/frame readings", () => {
    render(<VitalsBody vitals={playVitals()} />);

    expect(
      screen.getByText("Users who saw a crash, 28 days. Play flags apps above 1.09%."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Users who saw the app freeze, 28 days. Play flags apps above 0.47%."),
    ).toBeInTheDocument();
    expect(screen.getByText("Over threshold")).toBeInTheDocument();
    expect(screen.getByText("Healthy")).toBeInTheDocument();
    expect(screen.getByText("1.20%")).toBeInTheDocument();
    expect(screen.getByText("0.40%")).toBeInTheDocument();
    expect(screen.getByText("Users sampled")).toBeInTheDocument();
    expect(screen.getByText("12,34,567")).toBeInTheDocument();
    expect(screen.getByText("On the latest day Google reported")).toBeInTheDocument();
    expect(screen.getByText("Slow starts")).toBeInTheDocument();
    expect(screen.getByText("2.30%")).toBeInTheDocument();
    expect(screen.getByText("Slow frames 0.50%")).toBeInTheDocument();
  });

  it("draws the trend only once at least two days exist, with a legend and both dates", () => {
    render(<VitalsBody vitals={playVitals()} />);

    const caption = screen.getByText("Crash threshold 1.09%").closest("figcaption");
    expect(caption).not.toBeNull();
    expect(within(caption as HTMLElement).getByText("Crash rate")).toBeInTheDocument();
    expect(within(caption as HTMLElement).getByText("ANR rate")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Crash and ANR rate over the last 2 days, in percent" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("2 Dec 2026")).toBeInTheDocument();
  });

  it("omits the chart for a single day but keeps the gauges and table", () => {
    const data = vitalsData({
      crash: {
        daily: [day("2026-12-01")],
        byVersion: [{ versionCode: "150", rate: 0.01, users: 1234 }],
      },
    });
    render(<VitalsBody vitals={playVitals({ vitals: { ...playVitals().vitals, data } })} />);

    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByText("Crash threshold 1.09%")).toBeNull();
    expect(screen.getByText("Crash rate")).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("shows the by-build table with a dash for a build missing an ANR row or user count", () => {
    const data = vitalsData({
      crash: {
        daily: [day("2026-12-01"), day("2026-12-02")],
        byVersion: [
          { versionCode: "150", rate: 0.01, users: 1234 },
          { versionCode: "151", rate: 0.025, users: null },
        ],
      },
      anr: {
        daily: [day("2026-12-01"), day("2026-12-02")],
        byVersion: [{ versionCode: "150", rate: 0.02, users: 1234 }],
      },
    });
    render(<VitalsBody vitals={playVitals({ vitals: { ...playVitals().vitals, data } })} />);

    const table = screen.getByRole("table");
    expect(within(table).getByText("By build, last 7 days")).toBeInTheDocument();
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1].textContent).toBe("1501.00%2.00%1,234");
    expect(rows[2].textContent).toBe("1512.50%——");
    expect(screen.getByText("By build, last 7 days")).toBeInTheDocument();
  });

  it("omits the by-build table when the crash series has no version rows", () => {
    const data = vitalsData({
      anr: {
        daily: [day("2026-12-01"), day("2026-12-02")],
        byVersion: [{ versionCode: "150", rate: 0.02, users: 1234 }],
      },
      crash: {
        daily: [day("2026-12-01"), day("2026-12-02")],
        byVersion: [],
      },
    });
    render(<VitalsBody vitals={playVitals({ vitals: { ...playVitals().vitals, data } })} />);

    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("img")).toBeInTheDocument();
  });
});
