import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { captureCopyFeedbackTimers } from "../../../testing/copyFeedbackTimers";
import { ruleDeclarations } from "../../../testing/cssRules";
import { CopyPhoneButton } from "./CopyPhoneButton";
import styles from "./CopyPhoneButton.module.css";

const originalClipboard = navigator.clipboard;

afterEach(() => {
  cleanup();
  Object.defineProperty(navigator, "clipboard", {
    value: originalClipboard,
    configurable: true,
  });
});

function setClipboard(value: unknown): void {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}

describe("CopyPhoneButton: the customers table's one-tap phone copy", () => {
  it("copies the full number, keeps a clear accessible name, and announces success politely", async () => {
    const writes: string[] = [];
    setClipboard({
      writeText: async (text: string) => {
        writes.push(text);
      },
    });
    render(<CopyPhoneButton countryCode="+91" phoneNumber="9900000001" />);

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("");
    expect(screen.getByText("+91 99000 00001")).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Copy phone number +91 9900000001" });
    expect(button).toHaveTextContent("Copy");

    fireEvent.click(button);

    await waitFor(() => expect(button).toHaveTextContent("Copied"));
    expect(writes).toEqual(["+91 9900000001"]);
    expect(status).toHaveTextContent("Phone number copied");
    expect(status.className).toContain(styles.srOnly);
    expect(status.className).not.toContain(styles.error);
    // The live region carries the outcome; the control keeps its full name.
    expect(screen.getByRole("button", { name: "Copy phone number +91 9900000001" })).toBe(button);
  });

  it("returns to Copy after the reset window", async () => {
    const clock = captureCopyFeedbackTimers();
    try {
      setClipboard({ writeText: async () => {} });
      render(<CopyPhoneButton countryCode="+91" phoneNumber="9900000001" />);
      const button = screen.getByRole("button", { name: "Copy phone number +91 9900000001" });

      fireEvent.click(button);
      await waitFor(() => expect(button).toHaveTextContent("Copied"));
      expect(clock.delays).toEqual([1500]);
      expect(clock.scheduled).toEqual([1]);

      await act(async () => {
        clock.advance(1);
      });
      expect(button).toHaveTextContent("Copy");
      expect(screen.getByRole("status")).toHaveTextContent("");
    } finally {
      clock.restore();
    }
  });

  it("keeps Copy and shows announced manual-copy instructions when the clipboard rejects", async () => {
    setClipboard({
      writeText: async () => {
        throw new Error("denied");
      },
    });
    render(<CopyPhoneButton countryCode="+91" phoneNumber="9900000001" />);
    const button = screen.getByRole("button", { name: "Copy phone number +91 9900000001" });

    fireEvent.click(button);

    expect(
      await screen.findByText("Could not copy — copy it manually: +91 9900000001"),
    ).toBeInTheDocument();
    expect(screen.getByRole("status").className).toContain(styles.error);
    expect(button).toHaveTextContent("Copy");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Could not copy — copy it manually: +91 9900000001",
    );
    expect(screen.getByRole("status").className).toContain(styles.error);
    expect(screen.queryByText("Phone number copied")).toBeNull();
  });

  it("restarts the reset window on a second copy before the first timer fires", async () => {
    const clock = captureCopyFeedbackTimers();
    try {
      setClipboard({ writeText: async () => {} });
      render(<CopyPhoneButton countryCode="+91" phoneNumber="9900000001" />);
      const button = screen.getByRole("button", { name: "Copy phone number +91 9900000001" });

      fireEvent.click(button);
      await waitFor(() => expect(button).toHaveTextContent("Copied"));
      expect(clock.scheduled).toEqual([1]);

      fireEvent.click(button);
      await waitFor(() => expect(clock.scheduled).toEqual([1, 2]));
      expect(clock.cleared).toEqual([1]);

      await act(async () => {
        clock.advance(1);
      });
      expect(button).toHaveTextContent("Copied");
      expect(screen.getByRole("status")).toHaveTextContent("Phone number copied");

      await act(async () => {
        clock.advance(2);
      });
      expect(button).toHaveTextContent("Copy");
      expect(screen.getByRole("status")).toHaveTextContent("");
    } finally {
      clock.restore();
    }
  });

  it("recovers from an error to copied on retry with a stable accessible name", async () => {
    let fail = true;
    setClipboard({
      writeText: async () => {
        if (fail) throw new Error("denied");
      },
    });
    render(<CopyPhoneButton countryCode="+91" phoneNumber="9900000001" />);
    const button = screen.getByRole("button", { name: "Copy phone number +91 9900000001" });
    const status = screen.getByRole("status");

    fireEvent.click(button);
    await waitFor(() => expect(screen.getByRole("status").className).toContain(styles.error));
    expect(status).toHaveTextContent("Could not copy — copy it manually: +91 9900000001");

    fail = false;
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveTextContent("Copied"));
    expect(status).toHaveTextContent("Phone number copied");
    expect(status.className).toContain(styles.srOnly);
    expect(status.className).not.toContain(styles.error);
    expect(screen.getByRole("button", { name: "Copy phone number +91 9900000001" })).toBe(button);
  });

  it("clears a pending copied timer when a later copy fails, so the error stays visible", async () => {
    const clock = captureCopyFeedbackTimers();
    try {
      let fail = false;
      setClipboard({
        writeText: async () => {
          if (fail) throw new Error("denied");
        },
      });
      render(<CopyPhoneButton countryCode="+91" phoneNumber="9900000001" />);
      const button = screen.getByRole("button", { name: "Copy phone number +91 9900000001" });

      fireEvent.click(button);
      await waitFor(() => expect(button).toHaveTextContent("Copied"));
      expect(clock.scheduled).toEqual([1]);

      fail = true;
      fireEvent.click(button);
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "Could not copy — copy it manually: +91 9900000001",
        ),
      );
      expect(clock.cleared).toEqual([1]);

      await act(async () => {
        clock.advance(1);
      });
      expect(button).toHaveTextContent("Copy");
      expect(screen.getByRole("status")).toHaveTextContent(
        "Could not copy — copy it manually: +91 9900000001",
      );
      expect(screen.queryByText("Phone number copied")).toBeNull();
    } finally {
      clock.restore();
    }
  });

  it("also explains the failure when the browser exposes no clipboard API", async () => {
    setClipboard(undefined);
    render(<CopyPhoneButton countryCode="+91" phoneNumber="9123456789" />);

    fireEvent.click(screen.getByRole("button", { name: "Copy phone number +91 9123456789" }));

    expect(
      await screen.findByText("Could not copy — copy it manually: +91 9123456789"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy phone number +91 9123456789" }),
    ).toHaveTextContent("Copy");
  });

  it("meets the 44px touch target and 14px interactive type floor with a visible focus ring", () => {
    const css = readFileSync(join(import.meta.dir, "CopyPhoneButton.module.css"), "utf8");
    const button = ruleDeclarations(css, ".copyButton");
    expect(button["min-width"]).toBe("var(--touch-min)");
    expect(button["min-height"]).toBe("var(--touch-min)");
    expect(button["font-size"]).toBe("var(--font-size-sm)");

    const focus = ruleDeclarations(css, ".copyButton:focus-visible");
    expect(focus.outline).toBe("2px solid var(--color-border-focus)");
    expect(focus["outline-offset"]).toBe("2px");

    // The failure instruction is visible text, not only a clipped announcement.
    const error = ruleDeclarations(css, ".error");
    expect(error.color).toBe("var(--color-danger)");
    expect(error["white-space"]).toBe("normal");
    expect(Object.keys(error).filter((property) => property.startsWith("clip"))).toEqual([]);
    expect(error.position).toBeUndefined();
  });
});
