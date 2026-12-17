import { describe, expect, it } from "bun:test";
import { formatPhoneLabel, PHONE_HINT, phoneFromInput } from "./deletionInput";

/**
 * The deletion page accepts the mobile number a person signs in with. These
 * boundaries match fenzit-be SendOtpDto: only Indian mobiles (10 digits,
 * starting 6-9), with pasted spacing and a +91/91 prefix tolerated, and every
 * malformed value refused before any SMS is sent.
 */

describe("phoneFromInput: accepting an Indian mobile", () => {
  it("keeps exactly the 10 digits of each valid series 6, 7, 8 and 9", () => {
    expect(phoneFromInput("9876543210")).toBe("9876543210");
    expect(phoneFromInput("8123456789")).toBe("8123456789");
    expect(phoneFromInput("7123456789")).toBe("7123456789");
    expect(phoneFromInput("6123456789")).toBe("6123456789");
  });

  it("cleans spaces, hyphens, brackets and dots around or inside a number", () => {
    expect(phoneFromInput("  98765 43210  ")).toBe("9876543210");
    expect(phoneFromInput("98765-43210")).toBe("9876543210");
    expect(phoneFromInput("(98765) 43210")).toBe("9876543210");
    expect(phoneFromInput("98765.43210")).toBe("9876543210");
  });

  it("accepts a pasted +91 prefix with or without spacing", () => {
    expect(phoneFromInput("+91 98765 43210")).toBe("9876543210");
    expect(phoneFromInput("+919876543210")).toBe("9876543210");
    expect(phoneFromInput("+91-98765-43210")).toBe("9876543210");
  });

  it("accepts a pasted 91 prefix only when it is exactly 91 + 10 digits", () => {
    expect(phoneFromInput("919876543210")).toBe("9876543210");
    // 11 national digits start with 91 but have no country prefix to strip.
    expect(phoneFromInput("91987654321")).toBeNull();
  });
});

describe("phoneFromInput: refusing malformed numbers", () => {
  it("refuses empty input, short numbers, long numbers and a leading 5", () => {
    expect(phoneFromInput("")).toBeNull();
    expect(phoneFromInput("   ")).toBeNull();
    expect(phoneFromInput("987654321")).toBeNull();
    expect(phoneFromInput("98765432101")).toBeNull();
    expect(phoneFromInput("5876543210")).toBeNull();
  });

  it("refuses a trunk 0 prefix, a non-+91 country code and letters", () => {
    expect(phoneFromInput("09876543210")).toBeNull();
    expect(phoneFromInput("+44 98765 43210")).toBeNull();
    expect(phoneFromInput("98a7654321")).toBeNull();
    expect(phoneFromInput("+91")).toBeNull();
  });

  it("states the 10-digit 6-to-9 rule and the no-leading-zero rule", () => {
    expect(PHONE_HINT).toContain("10-digit mobile number");
    expect(PHONE_HINT).toContain("starting with 6 to 9");
    expect(PHONE_HINT).toContain("Do not add a 0 at the start");
  });
});

describe("formatPhoneLabel", () => {
  it("formats a 10-digit number into the +91 labels shown on the code step", () => {
    expect(formatPhoneLabel("9876543210")).toBe("+91 98765 43210");
    expect(formatPhoneLabel("6123456789")).toBe("+91 61234 56789");
  });
});
