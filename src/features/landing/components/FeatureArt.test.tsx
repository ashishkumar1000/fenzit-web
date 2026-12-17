import { describe, expect, it } from "bun:test";
import { render } from "@testing-library/react";
import { GeofenceArt } from "./FeatureArt";

// The geofence illustration is decorative: hidden from assistive tech, not
// focusable and carrying no accessible name or text.
describe("GeofenceArt", () => {
  it("is a decorative, unfocusable SVG with no accessible name or text", () => {
    const { container } = render(<GeofenceArt />);
    const svg = container.querySelector("svg");

    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
    expect(svg?.getAttribute("role")).toBeNull();
    expect(svg?.getAttribute("aria-label")).toBeNull();
    expect(container.textContent).toBe("");
  });
});
