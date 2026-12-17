import { describe, expect, it } from "bun:test";
import { hydrationFor } from "./router";

// The browser router's first render on "/" starts from the home loader's
// country-code list instead of refetching it; other paths start empty.
describe("router hydration on the home path", () => {
  it("seeds only the home route with its country-code loader data", () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() =>
      Promise.reject(new TypeError("offline in test"))) as unknown as typeof fetch;
    try {
      const home = hydrationFor("/")?.loaderData?.home as
        { countryCodes?: Promise<unknown> } | undefined;
      expect(home?.countryCodes).toBeInstanceOf(Promise);
    } finally {
      globalThis.fetch = originalFetch;
    }
    expect(hydrationFor("/features")).toBeUndefined();
  });
});
