import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import {
  BellIcon,
  ClipboardListIcon,
  EditIcon,
  UserCheckIcon,
  UsersIcon,
  type ConsoleIconProps,
} from "./consoleIcons";

// The console's hand-drawn accent glyphs are decorative beside their text
// labels: every icon stays out of the accessibility tree, paints at the
// requested size and stroke weight, and never carries its own words.

afterEach(cleanup);

type IconComponent = (props: ConsoleIconProps) => ReactElement;

const ICONS: Array<[string, IconComponent]> = [
  ["UsersIcon", UsersIcon],
  ["UserCheckIcon", UserCheckIcon],
  ["BellIcon", BellIcon],
  ["ClipboardListIcon", ClipboardListIcon],
  ["EditIcon", EditIcon],
];

describe("consoleIcons: decorative SVG contract", () => {
  for (const [name, Icon] of ICONS) {
    it(`${name} is hidden from assistive tech with a 24px default and 2px stroke`, () => {
      const { container } = render(<Icon />);
      const svg = container.querySelector("svg");
      expect(svg).not.toBeNull();
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
      expect(svg).toHaveAttribute("width", "24");
      expect(svg).toHaveAttribute("height", "24");
      expect(svg).toHaveAttribute("stroke-width", "2");
      expect(svg).toHaveTextContent("");
      expect(screen.queryByRole("img")).toBeNull();
    });

    it(`${name} honours custom size and strokeWidth without a label`, () => {
      const { container } = render(<Icon size={16} strokeWidth={1.5} />);
      const svg = container.querySelector("svg");
      expect(svg).toHaveAttribute("width", "16");
      expect(svg).toHaveAttribute("height", "16");
      expect(svg).toHaveAttribute("stroke-width", "1.5");
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(container.textContent).toBe("");
    });
  }
});
