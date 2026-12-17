import { describe, expect, it } from "bun:test";

// The browser router's first render on "/" starts from the home loader's
// country-code list instead of refetching it; other paths start empty.
describe("router hydration on the home path", () => {
  it("seeds the home route's loader data when the browser path is /", async () => {
    (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(
      "https://fenzit.com/",
    );
    const { router } = await import("./router");

    expect(router.state.location.pathname).toBe("/");
    const home = router.state.loaderData?.home as { countryCodes?: Promise<unknown> } | undefined;
    expect(home?.countryCodes).toBeInstanceOf(Promise);
  });
});
