import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const BRAND_DIR = import.meta.dir;

// The lockup is rendered with fixed width/height attributes and a CSS box at
// the 400:151 ratio. If the PNG bytes change shape, the box and the image
// disagree; read the IHDR header to pin the real file dimensions.
describe("DPIIT Startup India recognition assets", () => {
  it("ships the lockup as a 400 x 151 PNG", () => {
    const png = readFileSync(join(BRAND_DIR, "dpiit-startupindia.png"));

    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.subarray(12, 16).toString("ascii")).toBe("IHDR");
    expect(png.readUInt32BE(16)).toBe(400);
    expect(png.readUInt32BE(20)).toBe(151);
  });

  it("leaves no LOCAL-TEST brand asset in the bundle", () => {
    const stray = readdirSync(BRAND_DIR).filter((name) => name.includes("LOCAL-TEST"));
    expect(stray).toEqual([]);
  });
});
