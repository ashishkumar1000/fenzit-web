import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "bun:test";

// The manifest is hand-edited JSON in public/. Pin its install contract and keep its colours
// derived from the generated tokens, so the installed app and browser chrome match the site.

type ManifestIcon = {
  src?: unknown;
  sizes?: unknown;
  type?: unknown;
  purpose?: unknown;
};

type WebManifest = {
  name?: unknown;
  short_name?: unknown;
  start_url?: unknown;
  display?: unknown;
  theme_color?: unknown;
  background_color?: unknown;
  icons?: unknown;
};

function readManifest(): WebManifest {
  const manifest = JSON.parse(
    readFileSync(join(import.meta.dir, "../../public/site.webmanifest"), "utf8"),
  ) as unknown;
  if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest)) {
    throw new Error("site.webmanifest must be a JSON object");
  }
  return manifest as WebManifest;
}

function tokenHex(name: string): string {
  const tokens = readFileSync(join(import.meta.dir, "../styles/tokens.css"), "utf8");
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const hex = tokens.match(new RegExp(`${escaped}:\\s*(#[0-9a-fA-F]{6});`))?.[1];
  if (!hex) throw new Error(`tokens.css has no ${name} hex value`);
  return hex;
}

describe("site.webmanifest", () => {
  it("carries the installed app identity fields", () => {
    const manifest = readManifest();
    for (const field of ["name", "short_name", "start_url", "display"] as const) {
      expect(typeof manifest[field], `${field} must be a string`).toBe("string");
      expect(
        (manifest[field] as string).trim().length,
        `${field} must not be empty`,
      ).toBeGreaterThan(0);
    }
    expect(manifest.start_url).toBe("/");
  });

  it("matches the primary and page-surface colour tokens", () => {
    const manifest = readManifest();
    expect(manifest.theme_color?.toString().toLowerCase()).toBe(
      tokenHex("--color-primary").toLowerCase(),
    );
    expect(manifest.background_color?.toString().toLowerCase()).toBe(
      tokenHex("--color-surface-page").toLowerCase(),
    );
  });

  it("points every icon at an existing file under public/ with a declared size", () => {
    const manifest = readManifest();
    if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) {
      throw new Error("site.webmanifest must declare at least one icon");
    }
    const publicDir = join(import.meta.dir, "../../public");
    for (const rawIcon of manifest.icons as ManifestIcon[]) {
      if (typeof rawIcon !== "object" || rawIcon === null) {
        throw new Error("every manifest icon must be an object");
      }
      expect(typeof rawIcon.src, "icon src").toBe("string");
      const src = rawIcon.src as string;
      expect(src.startsWith("/"), `icon src ${src} must be rooted`).toBe(true);
      expect(src.includes(".."), `icon src ${src} must stay inside public/`).toBe(false);
      const filePath = join(publicDir, src.slice(1));
      expect(existsSync(filePath), `icon ${src} exists`).toBe(true);
      expect(statSync(filePath).isFile(), `icon ${src} is a file`).toBe(true);

      expect(typeof rawIcon.sizes, `icon ${src} sizes`).toBe("string");
      expect((rawIcon.sizes as string).trim().length, `icon ${src} sizes`).toBeGreaterThan(0);
    }
  });
});
