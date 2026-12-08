import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, screen } from "@testing-library/react";
import { SectionUnavailableArt } from "./SectionUnavailableArt";
import { LoadFailed } from "./LoadFailed";
import { renderRouted } from "../../../testing/extrasKit";

// The shared failure mark: what could not load, and the retry that asks again.
// Most of the console renders it without a scene, so those eight pages keep
// asserting their own sentence and retry; the scene branch is proved here, once.

afterEach(cleanup);

describe("LoadFailed", () => {
  it("says the sentence and offers the retry, with no drawing by default", () => {
    renderRouted(<LoadFailed>This page could not load.</LoadFailed>);

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("This page could not load.")).toBeTruthy();
    const retry = screen.getByRole("button", { name: "Try Again" });
    expect((retry as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("alert").querySelector("svg")).toBeNull();
  });

  it("takes a surface's own retry wording", () => {
    renderRouted(<LoadFailed retryLabel="Try again">This page could not load.</LoadFailed>);

    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("draws the scene after the copy when a surface passes one", () => {
    renderRouted(
      <LoadFailed art={<SectionUnavailableArt />}>This page could not load.</LoadFailed>,
    );

    const alert = screen.getByRole("alert");
    const art = document.querySelector("svg");
    expect(art).toBeTruthy();
    expect(art?.getAttribute("aria-hidden")).toBe("true");
    expect(art?.getAttribute("focusable")).toBe("false");
    expect(alert.compareDocumentPosition(art!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("keeps the plain mark-up when the scene is explicitly off", () => {
    renderRouted(<LoadFailed art={false}>This page could not load.</LoadFailed>);

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("alert").querySelector("svg")).toBeNull();
  });
});
