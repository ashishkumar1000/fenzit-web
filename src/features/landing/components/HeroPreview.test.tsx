import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { ruleDeclarations } from "../../../testing/cssRules";
import { classTokens, mediaBlock, readCssModule } from "../../../testing/cssSource";
import { HeroPreview } from "./HeroPreview";
import heroStyles from "./HeroPreview.module.css";
import jobsStyles from "./HeroJobsPanel.module.css";
import panelStyles from "./HeroPanel.module.css";

afterEach(cleanup);

describe("HeroPreview", () => {
  it("shows the jobs panel and the attendance and leave panel side by side", () => {
    render(<HeroPreview />);

    expect(screen.getByRole("article", { name: "Jobs" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Attendance and leave" })).toBeInTheDocument();
  });

  it("keeps the mockup titles out of the page heading outline", () => {
    render(<HeroPreview />);

    expect(screen.queryByRole("heading", { name: "Jobs" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Attendance and leave" })).not.toBeInTheDocument();
  });

  it("shows every job with the status word the app uses", () => {
    render(<HeroPreview />);

    expect(screen.getByText("Water tank cleaning")).toBeInTheDocument();
    expect(screen.getByText("Done")).toBeInTheDocument();
    expect(screen.getByText("Pump repair")).toBeInTheDocument();
    expect(screen.getByText("In progress", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Gate fitting")).toBeInTheDocument();
    expect(screen.getByText("Scheduled", { selector: "span" })).toBeInTheDocument();
  });

  it("shows the check-in with its GPS accuracy", () => {
    render(<HeroPreview />);

    expect(screen.getByText("Checked in 8:45 AM")).toBeInTheDocument();
    expect(screen.getByText(/GPS: 28\.6315° N, 77\.2167° E \(Accurate 3m\)/)).toBeInTheDocument();
  });

  it("binds the panel, queue, label and route classes the mobile layout targets", () => {
    const { container } = render(<HeroPreview />);

    const jobs = screen.getByRole("article", { name: "Jobs" });
    const attendance = screen.getByRole("article", { name: "Attendance and leave" });
    for (const article of [jobs, attendance]) {
      expect(classTokens(article)).toContain(panelStyles.panel);
    }

    const panels = container.getElementsByClassName(heroStyles.panels)[0];
    expect(panels).toBeDefined();
    expect(panels.contains(jobs)).toBe(true);
    expect(panels.contains(attendance)).toBe(true);

    expect(jobs.getElementsByClassName(jobsStyles.queue)).toHaveLength(1);
    const labels = jobs.getElementsByClassName(jobsStyles.labels)[0] as HTMLElement;
    expect(labels).toBeDefined();
    expect(classTokens(labels.children[0])).toContain(jobsStyles.labelDone);
    expect(classTokens(labels.children[1])).toContain(jobsStyles.labelProgress);
    expect(classTokens(labels.children[2])).toContain(jobsStyles.labelMuted);
    expect(classTokens(labels)).toContain(jobsStyles.labels);
    expect(jobs.getElementsByClassName(jobsStyles.route)).toHaveLength(1);
  });

  it("keeps the preview grid and jobs labels from forcing horizontal overflow", () => {
    const previewCss = readCssModule(import.meta.dir, "HeroPreview.module.css");
    expect(ruleDeclarations(previewCss, ".panels")["grid-template-columns"]).toBe("minmax(0, 1fr)");

    const jobsCss = readCssModule(import.meta.dir, "HeroJobsPanel.module.css");
    expect(ruleDeclarations(jobsCss, ".queue")).toMatchObject({
      "grid-template-columns": "minmax(0, 1fr)",
      "min-width": "0",
    });

    expect(ruleDeclarations(jobsCss, ".labels")).toMatchObject({
      "flex-wrap": "wrap",
      "min-width": "0",
    });

    expect(ruleDeclarations(jobsCss, [".card", ".cardActive"])["min-width"]).toBe("0");

    expect(ruleDeclarations(jobsCss, ".list")["min-width"]).toBe("0");
    expect(ruleDeclarations(jobsCss, ".route")["min-width"]).toBe("0");
  });

  it("restores the three-column jobs labels from 1024px up", () => {
    const jobsCss = readCssModule(import.meta.dir, "HeroJobsPanel.module.css");
    const wide = mediaBlock(jobsCss, 1024);
    const labels = ruleDeclarations(wide, ".labels");
    expect(labels).toMatchObject({
      display: "grid",
      "grid-template-columns": "minmax(0, 1fr) auto minmax(0, 1fr)",
    });
  });

  it("hides the decorative drawings and the status dots from screen readers", () => {
    const { container } = render(<HeroPreview />);

    const decorative = container.querySelectorAll("svg[aria-hidden='true']");
    expect(decorative.length).toBeGreaterThan(0);
    for (const svg of decorative) {
      expect(svg.getAttribute("focusable")).toBe("false");
    }
  });
});
