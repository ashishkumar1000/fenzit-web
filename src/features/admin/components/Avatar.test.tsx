import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { Avatar } from "./Avatar";

afterEach(cleanup);

describe("Avatar", () => {
  it("falls back to initials when the photo fails and retries on a new URL", () => {
    const view = render(<Avatar name="Asha Verma" imageUrl="https://img.test/a.jpg" />);
    const image = view.container.querySelector("img");
    expect(image).not.toBeNull();
    fireEvent.error(image!);
    expect(view.container.querySelector("img")).toBeNull();
    expect(view.container.textContent).toContain("AV");

    view.rerender(<Avatar name="Asha Verma" imageUrl="https://img.test/b.jpg" />);
    const next = view.container.querySelector("img");
    expect(next?.getAttribute("src")).toBe("https://img.test/b.jpg");
  });
});
