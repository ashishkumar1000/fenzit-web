import { describe, expect, it } from "bun:test";
import { DPIIT_RECOGNITION } from "./recognition";

// Pin the details printed on the DPIIT Startup India Certificate of Recognition. The badge
// and the public book-demo page read these constants, so a typo in the certificate number,
// year, validity date or verification URL would ship on the public site.
describe("DPIIT_RECOGNITION", () => {
  it("carries the certificate number and year printed on the certificate", () => {
    expect(DPIIT_RECOGNITION.certificateNo).toBe("DIPP290906");
    expect(DPIIT_RECOGNITION.year).toBe("2026");
  });

  it("records the validity date as the exact ISO date on the certificate", () => {
    expect(DPIIT_RECOGNITION.validUpTo).toBe("2036-09-20");
    expect(DPIIT_RECOGNITION.validUpTo).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const parsed = new Date(`${DPIIT_RECOGNITION.validUpTo}T00:00:00Z`);
    expect(Number.isNaN(parsed.getTime())).toBe(false);
    expect(parsed.toISOString().slice(0, 10)).toBe(DPIIT_RECOGNITION.validUpTo);
  });

  it("points the verify URL at the Startup India site with this certificate number", () => {
    const url = DPIIT_RECOGNITION.verifyUrl;
    if (url === null) throw new Error("verifyUrl must stay set to the certificate verify link");
    expect(url.startsWith("https://www.startupindia.gov.in/")).toBe(true);
    expect(url).toContain(`DIPP=${DPIIT_RECOGNITION.certificateNo}`);
    expect(url).toBe(
      "https://www.startupindia.gov.in/content/sih/en/block-chain-recognised-certificate.html?DIPP=DIPP290906",
    );
    const parsed = new URL(url);
    expect(parsed.protocol).toBe("https:");
    expect(parsed.searchParams.get("DIPP")).toBe(DPIIT_RECOGNITION.certificateNo);
  });
});
