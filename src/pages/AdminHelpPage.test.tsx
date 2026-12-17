import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "bun:test";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AdminHelpPage } from "./AdminHelpPage";
import { CONTACT_EMAIL, SALES_PHONE_DISPLAY, SALES_PHONE_HREF } from "../config/contact";
import { captureCopyFeedbackTimers } from "../testing/copyFeedbackTimers";
import { ruleDeclarations } from "../testing/cssRules";
import styles from "./AdminHelpPage.module.css";

const originalClipboard = navigator.clipboard;
const emailName = `Copy email address ${CONTACT_EMAIL}`;
const phoneName = `Copy phone number ${SALES_PHONE_DISPLAY}`;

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

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/admin/help"]}>
      <AdminHelpPage />
    </MemoryRouter>,
  );
}

describe("Console: Help & Support", () => {
  it("copies each contact value with a stable name and polite status announcement", async () => {
    const written: string[] = [];
    setClipboard({
      writeText: async (value: string) => {
        written.push(value);
      },
    });
    renderPage();
    const emailCopy = screen.getByRole("button", { name: emailName });
    const phoneCopy = screen.getByRole("button", { name: phoneName });
    const statuses = screen.getAllByRole("status");
    expect(statuses).toHaveLength(2);
    for (const status of statuses) {
      expect(status).toHaveAttribute("aria-live", "polite");
      expect(status).toHaveTextContent("");
      expect(status.className).toContain(styles.srOnly);
    }

    fireEvent.click(emailCopy);
    fireEvent.click(phoneCopy);

    await waitFor(() => expect(screen.getByText("Email address copied")).toBeTruthy());
    expect(screen.getByText("Phone number copied")).toBeTruthy();
    // The exact contact values ride the clipboard — not a display variant.
    expect(written).toEqual([CONTACT_EMAIL, SALES_PHONE_DISPLAY]);
    // The control keeps its descriptive name and title after success.
    expect(screen.getByRole("button", { name: emailName })).toBe(emailCopy);
    expect(screen.getByRole("button", { name: phoneName })).toBe(phoneCopy);
    expect(emailCopy).toHaveAttribute("title", emailName);
    expect(phoneCopy).toHaveAttribute("title", phoneName);
    expect(emailCopy).toHaveAttribute("data-status", "copied");
    expect(phoneCopy).toHaveAttribute("data-status", "copied");
    expect(statuses[0].className).toContain(styles.srOnly);
    expect(statuses[0].className).not.toContain(styles.copyError);
  });

  it("returns the copy control to idle after the reset window", async () => {
    const clock = captureCopyFeedbackTimers();
    try {
      setClipboard({ writeText: async () => {} });
      renderPage();
      const emailCopy = screen.getByRole("button", { name: emailName });

      fireEvent.click(emailCopy);
      await waitFor(() => expect(screen.getByText("Email address copied")).toBeTruthy());
      expect(clock.delays).toEqual([1500]);
      expect(clock.scheduled).toEqual([1]);

      await act(async () => {
        clock.advance(1);
      });
      expect(emailCopy).toHaveAttribute("data-status", "idle");
      expect(emailCopy).toHaveAttribute("aria-label", emailName);
      expect(screen.getAllByRole("status")[0]).toHaveTextContent("");
      expect(screen.queryByText("Email address copied")).toBeNull();
    } finally {
      clock.restore();
    }
  });

  it("shows and announces manual-copy instructions when the clipboard rejects", async () => {
    setClipboard({
      writeText: async () => {
        throw new Error("denied");
      },
    });
    renderPage();
    const phoneCopy = screen.getByRole("button", { name: phoneName });

    fireEvent.click(phoneCopy);

    const message = `Could not copy — copy it manually: ${SALES_PHONE_DISPLAY}`;
    expect(await screen.findByText(message)).toBeInTheDocument();
    const status = phoneCopy.closest("div")?.querySelector("[role='status']");
    expect(status).toHaveTextContent(message);
    expect(status?.className).toContain(styles.copyError);
    expect(status?.className).not.toContain(styles.srOnly);
    expect(phoneCopy).toHaveAttribute("aria-label", phoneName);
    expect(phoneCopy).toHaveAttribute("data-status", "error");
    expect(screen.queryByText("Phone number copied")).toBeNull();
  });

  it("restarts the reset window on a second copy before the first timer fires", async () => {
    const clock = captureCopyFeedbackTimers();
    try {
      setClipboard({ writeText: async () => {} });
      renderPage();
      const emailCopy = screen.getByRole("button", { name: emailName });

      fireEvent.click(emailCopy);
      await waitFor(() => expect(screen.getByText("Email address copied")).toBeTruthy());
      expect(clock.scheduled).toEqual([1]);

      fireEvent.click(emailCopy);
      await waitFor(() => expect(clock.scheduled).toEqual([1, 2]));
      expect(clock.cleared).toEqual([1]);

      await act(async () => {
        clock.advance(1);
      });
      expect(emailCopy).toHaveAttribute("data-status", "copied");
      expect(screen.getByText("Email address copied")).toBeTruthy();

      await act(async () => {
        clock.advance(2);
      });
      expect(emailCopy).toHaveAttribute("data-status", "idle");
      expect(screen.getAllByRole("status")[0]).toHaveTextContent("");
    } finally {
      clock.restore();
    }
  });

  it("recovers from an error to copied on retry, swapping copyError for srOnly", async () => {
    let fail = true;
    setClipboard({
      writeText: async () => {
        if (fail) throw new Error("denied");
      },
    });
    renderPage();
    const emailCopy = screen.getByRole("button", { name: emailName });
    const status = emailCopy.closest("div")?.querySelector("[role='status']") as HTMLElement;

    fireEvent.click(emailCopy);
    await waitFor(() => expect(emailCopy).toHaveAttribute("data-status", "error"));
    expect(status).toHaveTextContent(`Could not copy — copy it manually: ${CONTACT_EMAIL}`);
    expect(status.className).toContain(styles.copyError);

    fail = false;
    fireEvent.click(emailCopy);
    await waitFor(() => expect(emailCopy).toHaveAttribute("data-status", "copied"));
    expect(status).toHaveTextContent("Email address copied");
    expect(status.className).toContain(styles.srOnly);
    expect(status.className).not.toContain(styles.copyError);
    expect(screen.getByRole("button", { name: emailName })).toBe(emailCopy);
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
      renderPage();
      const phoneCopy = screen.getByRole("button", { name: phoneName });

      fireEvent.click(phoneCopy);
      await waitFor(() => expect(phoneCopy).toHaveAttribute("data-status", "copied"));
      expect(clock.scheduled).toEqual([1]);

      fail = true;
      fireEvent.click(phoneCopy);
      await waitFor(() => expect(phoneCopy).toHaveAttribute("data-status", "error"));
      expect(clock.cleared).toEqual([1]);
      expect(
        screen.getByText(`Could not copy — copy it manually: ${SALES_PHONE_DISPLAY}`),
      ).toBeInTheDocument();

      await act(async () => {
        clock.advance(1);
      });
      expect(phoneCopy).toHaveAttribute("data-status", "error");
      expect(phoneCopy).toHaveAttribute("aria-label", phoneName);
      expect(screen.queryByText("Phone number copied")).toBeNull();
    } finally {
      clock.restore();
    }
  });

  it("explains the failure when the browser exposes no clipboard API", async () => {
    setClipboard(undefined);
    renderPage();
    const emailCopy = screen.getByRole("button", { name: emailName });

    fireEvent.click(emailCopy);

    const message = `Could not copy — copy it manually: ${CONTACT_EMAIL}`;
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(emailCopy.closest("div")?.querySelector("[role='status']")).toHaveTextContent(message);
    expect(emailCopy).toHaveAttribute("aria-label", emailName);
    expect(emailCopy).toHaveAttribute("data-status", "error");
  });

  it("also explains the failure when clipboard exists without writeText", async () => {
    setClipboard({});
    renderPage();
    const phoneCopy = screen.getByRole("button", { name: phoneName });

    fireEvent.click(phoneCopy);

    expect(
      await screen.findByText(`Could not copy — copy it manually: ${SALES_PHONE_DISPLAY}`),
    ).toBeInTheDocument();
    expect(phoneCopy).toHaveAttribute("data-status", "error");
  });

  it("meets the 44px touch target and 14px type floor with a visible focus ring and error", () => {
    const css = readFileSync(join(import.meta.dir, "AdminHelpPage.module.css"), "utf8");
    const button = ruleDeclarations(css, ".copyButton");
    expect(button["min-width"]).toBe("var(--touch-min)");
    expect(button["min-height"]).toBe("var(--touch-min)");
    expect(button["font-size"]).toBe("var(--font-size-sm)");

    const focus = ruleDeclarations(css, ".copyButton:focus-visible");
    expect(focus.outline).toBe("2px solid var(--color-border-focus)");
    expect(focus["outline-offset"]).toBe("2px");

    const error = ruleDeclarations(css, ".copyError");
    expect(error.color).toBe("var(--color-danger)");
    expect(error["white-space"]).toBe("normal");
    expect(error["flex-basis"]).toBe("100%");
    expect(Object.keys(error).filter((property) => property.startsWith("clip"))).toEqual([]);
    expect(error.position).toBeUndefined();
  });

  it("names the page and the two ways to reach the team", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Help & Support" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Console$/ })).toHaveAttribute("href", "/admin");

    const email = screen.getByText(CONTACT_EMAIL).closest("a");
    expect(email).not.toBeNull();
    expect(email).toHaveAttribute("href", `mailto:${CONTACT_EMAIL}`);

    const phone = screen.getByText(SALES_PHONE_DISPLAY).closest("a");
    expect(phone).not.toBeNull();
    expect(phone).toHaveAttribute("href", SALES_PHONE_HREF);
  });

  it("opens the first common question and keeps the rest closed", () => {
    renderPage();

    const card = screen
      .getByRole("heading", { level: 2, name: "Common questions" })
      .closest("section");
    expect(card).not.toBeNull();
    const questions = within(card as HTMLElement).getAllByRole("group");
    expect(questions).toHaveLength(6);
    expect(questions[0]).toHaveAttribute("open");
    expect(questions[1]).not.toHaveAttribute("open");
  });

  it("sends a salary question to a screen that can actually set it", () => {
    renderPage();

    const question = screen.getByText("Why can a salary not be set?");
    const row = question.closest("details");
    // The Salary tab is read-only; its Manage salary control is the way in.
    expect(row as HTMLElement).toHaveTextContent("choose Manage salary");
    expect(row as HTMLElement).not.toHaveTextContent("Salary tab, add the components");
  });

  it("counts the topics in whole words", () => {
    renderPage();

    expect(screen.getByText("6 topics")).toBeTruthy();
  });

  it("points the Settings question at the live Settings page", () => {
    renderPage();

    const question = screen.getByText("Can I change company settings?");
    const row = question.closest("details");
    expect(row).not.toBeNull();
    expect(row as HTMLElement).toHaveTextContent("Open Settings.");
    expect(row as HTMLElement).toHaveTextContent("company logo and company details");
    expect(row as HTMLElement).toHaveTextContent("what employees can use in the Fenzit app");
    expect(row as HTMLElement).not.toHaveTextContent("Settings is not available yet");
    expect(screen.queryByText(/Settings is not available yet/)).toBeNull();
  });

  it("ends with what to include and one way to send it", () => {
    renderPage();

    expect(screen.getByText("What to include")).toBeTruthy();
    expect(screen.getByText(/The screen you were on/)).toBeTruthy();
    const mail = screen.getByRole("link", { name: "Email support" });
    expect(mail).toHaveAttribute("href", `mailto:${CONTACT_EMAIL}`);
    // The closing block adds something new; it does not repeat the call
    // action already offered in the contact cards above.
    expect(screen.queryByRole("link", { name: "Call support" })).toBeNull();
  });

  it("heads the page with an h1 and an h2 section, never skipping a level", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "Help & Support" })).toBeTruthy();
    const h2s = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    // The contact cards get a heading of their own (visually hidden), so
    // heading navigation reaches the page's primary action.
    expect(h2s).toEqual(["Contact us", "Common questions", "Still need help?"]);
    expect(screen.queryAllByRole("heading", { level: 3 })).toHaveLength(0);
  });
});
