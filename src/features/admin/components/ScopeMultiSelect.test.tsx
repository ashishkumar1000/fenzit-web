import { afterEach, describe, expect, it } from "bun:test";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ScopeMultiSelect } from "./ScopeMultiSelect";

afterEach(cleanup);

const OPTIONS = [
  { value: "o-1", label: "HQ" },
  { value: "o-2", label: "Branch" },
  { value: "o-3", label: "Old Branch", meta: "Archived" },
];

function Harness({ maxSelected }: { maxSelected?: number }) {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <>
      <ScopeMultiSelect
        label="Offices"
        allLabel="All offices"
        unit="offices"
        options={OPTIONS}
        selected={selected}
        onChange={setSelected}
        maxSelected={maxSelected}
      />
      <output data-testid="selected">{selected.join(",")}</output>
    </>
  );
}

describe("ScopeMultiSelect: toggles and summary", () => {
  it("toggles multiple options, shows count, clears via All, and returns focus on Done", () => {
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: /Offices All offices/ });
    fireEvent.click(trigger);
    let panel = screen.getByRole("group", { name: "Offices" });
    fireEvent.click(within(panel).getByRole("button", { name: "HQ" }));
    expect(screen.getByTestId("selected").textContent).toBe("o-1");
    fireEvent.click(within(panel).getByRole("button", { name: /Old Branch/ }));
    expect(screen.getByTestId("selected").textContent).toBe("o-1,o-3");
    fireEvent.click(within(panel).getByRole("button", { name: "HQ" }));
    expect(screen.getByTestId("selected").textContent).toBe("o-3");
    fireEvent.click(within(panel).getByRole("button", { name: /Old Branch/ }));
    expect(screen.getByTestId("selected").textContent).toBe("");
    fireEvent.click(within(panel).getByRole("button", { name: "HQ" }));
    fireEvent.click(within(panel).getByRole("button", { name: /Old Branch/ }));
    expect(screen.getByTestId("selected").textContent).toBe("o-1,o-3");
    expect(screen.getByText("Archived")).toBeInTheDocument();
    panel = screen.getByRole("group", { name: "Offices" });
    fireEvent.click(within(panel).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("group", { name: "Offices" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.textContent).toContain("2 offices");

    fireEvent.click(trigger);
    const clearPanel = screen.getByRole("group", { name: "Offices" });
    fireEvent.click(within(clearPanel).getByRole("button", { name: "All offices" }));
    expect(screen.getByTestId("selected").textContent).toBe("");
  });

  it("filters with search, reports no matches, and shows empty-options copy", () => {
    render(
      <ScopeMultiSelect
        label="Employees"
        allLabel="All employees"
        unit="employees"
        options={OPTIONS}
        selected={[]}
        onChange={() => {}}
        searchPlaceholder="Search employees…"
        emptyText="No employees enrolled yet."
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Employees All employees/ }));
    const search = screen.getByRole("searchbox", { name: "Search employees…" });
    fireEvent.change(search, { target: { value: "old" } });
    expect(screen.getByRole("button", { name: /Old Branch/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "HQ" })).toBeNull();
    fireEvent.change(search, { target: { value: "zzz" } });
    expect(screen.getByText("No options match.")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("group", { name: "Employees" }), { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Employees" })).toBeNull();
    cleanup();

    render(
      <ScopeMultiSelect
        label="Employees"
        allLabel="All employees"
        unit="employees"
        options={[]}
        selected={[]}
        onChange={() => {}}
        emptyText="No employees enrolled yet."
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Employees All employees/ }));
    expect(screen.getByText("No employees enrolled yet.")).toBeInTheDocument();
  });

  it("caps selection, disables extra options, and explains the cap", () => {
    render(<Harness maxSelected={2} />);
    const trigger = screen.getByRole("button", { name: /Offices All offices/ });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "HQ" }));
    fireEvent.click(screen.getByRole("button", { name: "Branch" }));
    expect(screen.getByTestId("selected").textContent).toBe("o-1,o-2");
    expect(screen.getByText("Up to 2 selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Old Branch/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "HQ" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "All offices" })).toBeEnabled();
  });

  it("closes on tab-out without stealing focus, and restores focus on backdrop click", () => {
    render(
      <>
        <button type="button">Before</button>
        <ScopeMultiSelect
          label="Offices"
          allLabel="All offices"
          unit="offices"
          options={OPTIONS}
          selected={[]}
          onChange={() => {}}
        />
        <button type="button">After</button>
      </>,
    );
    const trigger = screen.getByRole("button", { name: /Offices All offices/ });
    fireEvent.click(trigger);
    const after = screen.getByRole("button", { name: "After" });
    after.focus();
    fireEvent.blur(trigger, { relatedTarget: after });
    expect(screen.queryByRole("group", { name: "Offices" })).toBeNull();
    expect(document.activeElement).toBe(after);

    fireEvent.click(trigger);
    const dialogWrap = trigger.parentElement as HTMLElement;
    const backdrop = dialogWrap.querySelector(':scope > span[aria-hidden="true"]') as HTMLElement;
    fireEvent.click(backdrop);
    expect(screen.queryByRole("group", { name: "Offices" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes when the trigger is clicked again while open", () => {
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: /Offices All offices/ });
    fireEvent.click(trigger);
    expect(screen.getByRole("group", { name: "Offices" })).toBeInTheDocument();
    fireEvent.click(trigger);
    expect(screen.queryByRole("group", { name: "Offices" })).toBeNull();
  });

  it("flips the panel above a trigger near the bottom and ignores panel scrolls", async () => {
    const originalRect = Element.prototype.getBoundingClientRect;
    const originalClientWidth = Object.getOwnPropertyDescriptor(
      document.documentElement,
      "clientWidth",
    );
    const originalClientHeight = Object.getOwnPropertyDescriptor(
      document.documentElement,
      "clientHeight",
    );
    const rect = (left: number, top: number, width: number, height: number): DOMRect =>
      ({
        left,
        top,
        width,
        height,
        right: left + width,
        bottom: top + height,
        x: left,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;
    Object.defineProperty(document.documentElement, "clientWidth", {
      configurable: true,
      value: 390,
    });
    Object.defineProperty(document.documentElement, "clientHeight", {
      configurable: true,
      value: 640,
    });
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: /Offices All offices/ });
    const wrap = trigger.parentElement as HTMLElement;
    wrap.getBoundingClientRect = () => rect(33, 450, 120, 38);
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.getAttribute("role") === "group") {
        const panel = this as HTMLElement;
        const maxHeight = Number.parseFloat(panel.style.maxHeight);
        const height = Number.isFinite(maxHeight) ? Math.min(300, maxHeight) : 300;
        return rect(33, 450, 340, height);
      }
      return originalRect.call(this);
    };
    try {
      fireEvent.click(trigger);
      const panel = screen.getByRole("group", { name: "Offices" });
      expect(panel.style.top).toBe("auto");
      expect(panel.style.bottom).toBe("46px");

      window.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
      const option = screen.getByRole("button", { name: "HQ" });
      option.dispatchEvent(new Event("scroll"));
      expect(panel.style.top).toBe("auto");
    } finally {
      Element.prototype.getBoundingClientRect = originalRect;
      if (originalClientWidth) {
        Object.defineProperty(document.documentElement, "clientWidth", originalClientWidth);
      } else {
        Reflect.deleteProperty(document.documentElement, "clientWidth");
      }
      if (originalClientHeight) {
        Object.defineProperty(document.documentElement, "clientHeight", originalClientHeight);
      } else {
        Reflect.deleteProperty(document.documentElement, "clientHeight");
      }
    }
  });

  it("does not swallow Escape when the panel is already closed", () => {
    let parentEscapes = 0;
    render(
      <div
        onKeyDown={(event) => {
          if (event.key === "Escape") parentEscapes += 1;
        }}
      >
        <ScopeMultiSelect
          label="Offices"
          allLabel="All offices"
          unit="offices"
          options={OPTIONS}
          selected={[]}
          onChange={() => {}}
        />
      </div>,
    );
    fireEvent.keyDown(screen.getByRole("button", { name: /Offices All offices/ }), {
      key: "Escape",
    });
    expect(parentEscapes).toBe(1);
  });
});
