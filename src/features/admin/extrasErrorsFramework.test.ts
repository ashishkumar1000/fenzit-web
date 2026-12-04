import { describe, expect, it } from "bun:test";
import { ApiError } from "../../services/api";
import { extrasErrorMessage } from "./extrasErrors";

// Throttle and size refusals come from the framework with its own English
// ("Too Many Requests"); the owner must see our copy, while a friendly 400
// body sentence still shows verbatim.

const err = (status: number, body: unknown, code?: string) =>
  new ApiError(status, "raw message", code, body);

describe("extrasErrorMessage: framework bodies", () => {
  it.each([
    [429, "Too Many Requests"],
    [413, "Payload Too Large"],
    [413, "Too Many Requests"],
  ])("a %i with body %p shows our fallback, never the framework string", (status, message) => {
    const shown = extrasErrorMessage(err(status, { message }));
    expect(shown).not.toBe(message);
    expect(shown).not.toMatch(/too many requests|payload too large/i);
    expect(shown.length).toBeGreaterThan(10);
    expect(shown.endsWith(".")).toBe(true);
  });

  it("a 429 with a throttle code still reads as our own line", () => {
    const shown = extrasErrorMessage(err(429, { message: "Too Many Requests" }, "RATE_LIMITED"));
    expect(shown).toMatch(/too many times/i);
  });

  it("a 400 with a friendly body.message shows it verbatim", () => {
    expect(extrasErrorMessage(err(400, { message: "Reason is too long." }))).toBe(
      "Reason is too long.",
    );
  });

  it("a 400 body of an array of strings (framework validation) is not shown", () => {
    const shown = extrasErrorMessage(err(400, { message: ["label must be a string"] }));
    expect(shown).not.toContain("label must be a string");
  });
});
