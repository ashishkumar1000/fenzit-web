import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import { SettingsCard } from "./SettingsCard";

afterEach(cleanup);

describe("SettingsCard", () => {
  it("labels the section by its heading and shows the glyph, subtitle, body, aside and audit", () => {
    render(
      <SettingsCard
        id="test-card-title"
        title="Test card"
        subtitle="A short helper."
        glyph={<span>Glyph mark</span>}
        aside={<button type="button">Aside control</button>}
        audit={<span>Audit note</span>}
      >
        <p>Card body</p>
      </SettingsCard>,
    );

    expect(screen.getByRole("region", { name: "Test card" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Test card" })).toBeInTheDocument();
    expect(screen.getByText("A short helper.")).toBeInTheDocument();
    expect(screen.getByText("Glyph mark")).toBeInTheDocument();
    expect(screen.getByText("Card body")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aside control" })).toBeInTheDocument();
    expect(screen.getByText("Audit note")).toBeInTheDocument();
  });

  it("omits the aside and audit regions when they are not provided", () => {
    const { container } = render(
      <SettingsCard id="plain-title" title="Plain card" subtitle="Just a body." glyph={<span />}>
        <p>Only body</p>
      </SettingsCard>,
    );

    expect(screen.getByRole("region", { name: "Plain card" })).toBeInTheDocument();
    expect(screen.getByText("Only body")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector("footer")).toBeNull();
  });

  it("uses a unique labelled heading id for each card", () => {
    render(
      <>
        <SettingsCard id="first-title" title="First" subtitle="One" glyph={null}>
          First body
        </SettingsCard>
        <SettingsCard id="second-title" title="Second" subtitle="Two" glyph={null}>
          Second body
        </SettingsCard>
      </>,
    );

    expect(screen.getByRole("region", { name: "First" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Second" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "First" }).id).toBe("first-title");
    expect(screen.getByRole("heading", { level: 2, name: "Second" }).id).toBe("second-title");
  });
});
