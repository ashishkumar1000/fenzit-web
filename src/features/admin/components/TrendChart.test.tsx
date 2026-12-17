import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { Chart } from "chart.js";
import { TrendChart, type TrendSeries } from "./TrendChart";
const originalGetContext = HTMLCanvasElement.prototype.getContext;
type FakeGradient = { stops: Array<[number, string]> };
function makeGradient(): FakeGradient {
  const gradient: FakeGradient = { stops: [] };
  return Object.assign(gradient, {
    addColorStop(offset: number, color: string) {
      gradient.stops.push([offset, color]);
    },
  });
}
function canvasProxy(canvas: HTMLCanvasElement): unknown {
  const state: Record<string, unknown> = {};
  return new Proxy(state, {
    get(target, prop) {
      if (prop === "canvas") return canvas;
      if (prop === "measureText") return () => ({ width: 10 });
      if (prop === "createLinearGradient") return () => makeGradient();
      if (prop === "getLineDash") return () => [];
      if (prop in target) return target[prop as string];
      return () => {};
    },
    set(target, prop, value) {
      target[prop as string] = value;
      return true;
    },
  });
}

function installCanvasStub(): void {
  HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement) {
    return canvasProxy(this);
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
}
beforeEach(() => installCanvasStub());
afterEach(() => {
  cleanup();
  HTMLCanvasElement.prototype.getContext = originalGetContext;
});
const SERIES: TrendSeries[] = [
  { key: "a", label: "Tracked", color: "#3b82f6", values: [0, 2, 4], area: true, dotIndexes: [2] },
  { key: "b", label: "Limit", color: "#93c5fd", values: [1, 3, 5], dashed: true },
];

interface DatasetShape {
  label: string;
  data: Array<{ x: number; y: number }>;
  borderColor: string;
  borderWidth: number;
  borderDash?: number[];
  tension: number;
  fill: boolean;
  backgroundColor: string | ((context: unknown) => string | FakeGradient);
  pointRadius: (context: { dataIndex?: number }) => number;
  pointHoverRadius: number;
  clip: boolean;
}

interface OptionsShape {
  animation: {
    x: { duration: number; delay: (ctx: unknown) => number };
    y: { duration: number; from: (ctx: unknown) => number; delay: (ctx: unknown) => number };
    onComplete: () => void;
  };
  transitions: {
    active: { animation: { duration: number } };
    presetSwap: { animation: { duration: number; easing: string } };
  };
  scales: {
    x: { min: number; max: number; display: boolean };
    y: {
      min: number;
      max: number;
      ticks: { display: boolean };
      border: { display: boolean };
      afterBuildTicks: (axis: { ticks: Array<{ value: number }> }) => void;
    };
  };
  plugins: {
    legend: { display: boolean };
    tooltip: {
      callbacks: {
        title: (items: Array<{ dataset: { label: string } }>) => string;
        label: (item: { parsed: { y: number } }) => string;
      };
    };
  };
}

function renderChart(series: TrendSeries[], ariaLabel = "Trend chart") {
  const view = render(<TrendChart series={series} ariaLabel={ariaLabel} />);
  const canvas = view.container.querySelector("canvas");
  if (canvas === null) throw new Error("TrendChart did not render a canvas");
  const chart = Chart.getChart(canvas);
  if (chart === undefined) throw new Error("TrendChart did not create a Chart");
  return {
    canvas,
    chart,
    data: chart.data.datasets as unknown as DatasetShape[],
    options: chart.options as unknown as OptionsShape,
  };
}

describe("TrendChart: accessible wrapper and datasets", () => {
  it("announces the label as an image and hides the canvas from assistive tech", () => {
    const { canvas } = renderChart(SERIES, "Daily attendance distribution");
    expect(screen.getByRole("img", { name: "Daily attendance distribution" })).toBeInTheDocument();
    expect(canvas).toHaveAttribute("aria-hidden", "true");
  });
  it("maps plain x/y points and styles area vs dashed series distinctly", () => {
    const { data } = renderChart(SERIES);
    expect(data).toHaveLength(2);
    expect(data[0]).toMatchObject({
      label: "Tracked",
      borderColor: "#3b82f6",
      borderWidth: 2.5,
      tension: 0.4,
      fill: true,
      pointHoverRadius: 5,
      clip: false,
    });
    expect(data[0].borderDash).toBeUndefined();
    expect(data[0].data).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 2 },
      { x: 2, y: 4 },
    ]);
    expect(typeof data[0].backgroundColor).toBe("function");
    expect(data[1]).toMatchObject({
      label: "Limit",
      borderColor: "#93c5fd",
      borderWidth: 1.5,
      borderDash: [4, 4],
      fill: false,
      pointHoverRadius: 0,
    });
    expect(data[1].backgroundColor).toBe("transparent");
  });
  it("marks only the listed indexes with dots, never a dashed line", () => {
    const { data } = renderChart(SERIES);
    expect(data[0].pointRadius({ dataIndex: 2 })).toBe(4.5);
    expect(data[0].pointRadius({ dataIndex: 0 })).toBe(0);
    expect(data[0].pointRadius({})).toBe(0);
    expect(data[1].pointRadius({ dataIndex: 2 })).toBe(0);
    expect(data[1].pointRadius({ dataIndex: 0 })).toBe(0);
  });
});

describe("TrendChart: scales and geometry", () => {
  it("shares one 0→max y-scale across all series and hides axis chrome", () => {
    const { options, chart } = renderChart(SERIES);
    expect(options.scales.y.min).toBe(0);
    expect(options.scales.y.max).toBe(5);
    expect(options.scales.y.ticks.display).toBe(false);
    expect(options.scales.y.border.display).toBe(false);
    expect(options.scales.x).toMatchObject({ display: false, min: 0, max: 2 });
    const yScale = (chart as unknown as { scales: { y: { ticks: Array<{ value: number }> } } })
      .scales.y;
    expect(yScale.ticks.map((tick) => tick.value)).toEqual([0, 1, 7 / 3, 11 / 3, 5]);
  });
  it("keeps an all-zero chart on the baseline and an empty chart safe", () => {
    const zero = renderChart([{ key: "z", label: "Zero", color: "#3b82f6", values: [0, 0, 0] }]);
    expect(zero.options.scales.y.max).toBe(1);
    cleanup();
    const empty = renderChart([]);
    expect(empty.options.scales.y.max).toBe(1);
    expect(empty.options.scales.x.max).toBe(1);
    expect(empty.data).toEqual([]);
  });
  it("gives a single-point series a usable x range and rebuilds four grid rows", () => {
    const { options } = renderChart([{ key: "one", label: "One", color: "#3b82f6", values: [7] }]);
    expect(options.scales.x.max).toBe(1);
    const axis = { ticks: [] as Array<{ value: number }> };
    options.scales.y.afterBuildTicks(axis);
    expect(axis.ticks.map((tick) => tick.value)).toEqual([
      0,
      (3 / 15) * 7,
      (7 / 15) * 7,
      (11 / 15) * 7,
      7,
    ]);
  });
  it("paints the baseline darker than the faint grid rows", () => {
    const { chart } = renderChart(SERIES);
    const raw = chart as unknown as {
      config: { options: { scales: { y: { grid: { color: (ctx: unknown) => string } } } } };
    };
    const color = raw.config.options.scales.y.grid.color;
    expect(color({ tick: { value: 0 } })).toBe("#e2e8f0");
    expect(color({ tick: { value: 1 } })).toBe("#f1f5f9");
  });
});

describe("TrendChart: the area wash, animation and tooltip", () => {
  function fakeWashContext(options: { chartArea?: unknown } = {}) {
    const gradients: FakeGradient[] = [];
    const chartArea =
      "chartArea" in options ? options.chartArea : { left: 1, top: 2, right: 3, bottom: 4 };
    const context = {
      chart: {
        ctx: {
          createLinearGradient: () => {
            const gradient = makeGradient();
            gradients.push(gradient);
            return gradient;
          },
        },
        chartArea,
      },
    };
    return { context, gradients };
  }
  it("fades a hex colour, caches per geometry, passes non-hex through and degrades early", () => {
    const { data } = renderChart(SERIES);
    const fill = data[0].backgroundColor as (context: unknown) => string | FakeGradient;
    const { context, gradients } = fakeWashContext();
    const first = fill(context);
    expect(fill(context)).toBe(first);
    expect(gradients).toHaveLength(1);
    expect((first as FakeGradient).stops).toEqual([
      [0, "rgba(59, 130, 246, 0.22)"],
      [1, "rgba(59, 130, 246, 0.01)"],
    ]);
    const resized = fakeWashContext({ chartArea: { left: 2, top: 2, right: 3, bottom: 4 } });
    expect(fill(resized.context)).not.toBe(first);
    expect(resized.gradients).toHaveLength(1);
    const unlaid = fakeWashContext({ chartArea: undefined });
    expect(fill(unlaid.context)).toBe("transparent");
    const named = renderChart([
      { key: "named", label: "Named", color: "tomato", values: [1, 2], area: true },
    ]);
    const namedFill = named.data[0].backgroundColor as (context: unknown) => FakeGradient;
    expect(namedFill(fakeWashContext().context).stops).toEqual([
      [0, "tomato"],
      [1, "tomato"],
    ]);
  });
  it("sweeps in with a per-point delay, then renders later updates instantly", () => {
    const { options, chart } = renderChart(SERIES);
    const raw = chart as unknown as {
      config: { _config: { options: { animation: OptionsShape["animation"] } } };
    };
    const animation = raw.config._config.options.animation;
    expect(options.animation.x.duration).toBe(500);
    expect(options.animation.y.duration).toBe(500);
    expect(options.transitions.active.animation.duration).toBe(0);
    expect(options.transitions.presetSwap.animation).toEqual({
      duration: 300,
      easing: "easeOutCubic",
    });
    const pixelY = 90;
    const fakeChart = {
      scales: { y: { getPixelForValue: () => pixelY } },
      getDatasetMeta: () => ({ data: [{ getProps: () => ({ y: 42 }) }] }),
    };
    expect(animation.y.from({ chart: fakeChart, index: 0 })).toBe(pixelY);
    expect(animation.y.from({ chart: fakeChart, index: 1 })).toBe(42);
    const missing = {
      scales: { y: { getPixelForValue: () => pixelY } },
      getDatasetMeta: () => ({ data: [] }),
    };
    expect(animation.y.from({ chart: missing, index: 1 })).toBe(pixelY);
    const ctx = {
      type: "data",
      index: 2,
      datasetIndex: 0,
      chart: fakeChart,
    } as {
      type: string;
      index: number;
      datasetIndex: number;
      chart: unknown;
      xStarted?: boolean;
      yStarted?: boolean;
    };
    expect(animation.x.delay(ctx)).toBe(1000);
    expect(ctx.xStarted).toBe(true);
    expect(animation.x.delay(ctx)).toBe(0);
    expect(animation.y.delay({ ...ctx, type: "resize" })).toBe(0);
    animation.onComplete();
    const later = { ...ctx, xStarted: false, yStarted: false };
    expect(animation.x.delay(later)).toBe(0);
    expect(animation.y.delay(later)).toBe(0);
  });
  it("speaks the series name in the tooltip title and the raw value as its label", () => {
    const { options } = renderChart(SERIES);
    expect(options.plugins.legend.display).toBe(false);
    expect(options.plugins.tooltip.callbacks.title([{ dataset: { label: "Tracked" } }])).toBe(
      "Tracked",
    );
    expect(options.plugins.tooltip.callbacks.label({ parsed: { y: 7 } })).toBe("7");
  });
});
