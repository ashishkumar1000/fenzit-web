// Guards the web typography standard: CSS Modules may use only the generated
// type tokens, and retired values (11px 2xs, 800 extra, raw sizes/leading/
// tracking, undefined type tokens) are rejected. Spacing declarations may only
// keep raw values up to 2px for optical offsets; anything larger needs a
// --space-* token (documented calc() geometry is exempt).

import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

export interface WebTypeCheckOptions {
  /** Repo root; tokens and default file glob resolve from here. */
  root: string;
  /** CSS Module paths to check (absolute or relative to root). Defaults to src/**\/*.module.css. */
  files?: string[];
  /** Generated tokens file. Defaults to src/styles/tokens.css. */
  tokensPath?: string;
}

export interface WebTypeRule {
  property: RegExp;
  allowed: (value: string) => boolean;
  message: string;
}

const tokenOnly = (prefix: string) => (value: string) =>
  new RegExp(`^var\\(--${prefix}-[a-z0-9-]+\\)$`).test(value.trim());

const RULES: WebTypeRule[] = [
  {
    property: /^font-size$/,
    allowed: (v) => v === "inherit" || tokenOnly("font-size")(v),
    message: "font-size must be a --font-size-* token (or inherit)",
  },
  {
    property: /^font-weight$/,
    allowed: (v) => v === "inherit" || tokenOnly("font-weight")(v),
    message: "font-weight must be a --font-weight-* token (or inherit)",
  },
  {
    property: /^line-height$/,
    allowed: (v) => v === "inherit" || v === "normal" || tokenOnly("leading")(v),
    message: "line-height must be a --leading-* token (or normal/inherit)",
  },
  {
    property: /^letter-spacing$/,
    allowed: (v) => v === "inherit" || tokenOnly("tracking")(v),
    message: "letter-spacing must be a --tracking-* token (or inherit)",
  },
];

const SPACING_PROPERTY = /^(padding|margin|gap)(-[a-z]+)*$/;

function tokenNames(css: string): Set<string> {
  return new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));
}

function listDefaultFiles(root: string): string[] {
  return [...new Bun.Glob("src/**/*.module.css").scanSync(root)]
    .sort()
    .map((file) => resolve(root, file));
}

/** Returns one problem message per violation, formatted `<file>:<line>: <message>`. */
export function checkWebType(options: WebTypeCheckOptions): string[] {
  const { root } = options;
  const tokensPath = resolve(root, options.tokensPath ?? "src/styles/tokens.css");
  const defined = tokenNames(readFileSync(tokensPath, "utf8"));
  const files = options.files
    ? options.files.map((file) => resolve(root, file))
    : listDefaultFiles(root);

  const problems: string[] = [];
  for (const file of files) {
    const raw = readFileSync(file, "utf8");
    const css = stripComments(raw);
    const shown = relative(root, file);
    const fail = (line: number, message: string) => {
      problems.push(`${shown}:${line}: ${message}`);
    };

    for (const [index, rawLine] of css.split("\n").entries()) {
      const line = index + 1;
      for (const segment of rawLine.split(";")) {
        const text = segment.trim();
        if (!text || text.startsWith("@") || text.endsWith("{") || text.endsWith("}")) continue;
        const colon = text.indexOf(":");
        if (colon < 0) continue;
        const property = text.slice(0, colon).trim();
        const value = text.slice(colon + 1).trim();
        for (const rule of RULES) {
          if (rule.property.test(property) && !rule.allowed(value)) {
            fail(line, `${property}: ${value} — ${rule.message}`);
          }
        }
        if (property === "font-weight" && /var\(--font-weight-extra\)/.test(value)) {
          fail(line, "font-weight-extra (800) is retired on web; use bold (700) or semibold (600)");
        }
        if (SPACING_PROPERTY.test(property) && !/calc\(|auto|%|env\(/.test(value)) {
          const withoutVars = value.replace(/var\([^)]*\)/g, "");
          for (const match of withoutVars.matchAll(/(-?\d+(?:\.\d+)?)px/g)) {
            if (Math.abs(Number.parseFloat(match[1])) > 2) {
              fail(
                line,
                `${property}: ${value} — use a --space-* token (only ≤2px optical offsets may stay raw)`,
              );
            }
          }
        }
      }
      for (const match of rawLine.matchAll(
        /var\((--(?:font-size|font-weight|leading|tracking)-[a-z0-9-]+)/g,
      )) {
        const token = match[1];
        if (token === "--font-size-2xs") {
          fail(line, "--font-size-2xs (11px) is retired on web; minimum is --font-size-xs (12px)");
        } else if (!defined.has(token)) {
          fail(line, `undefined type token ${token}`);
        }
      }
    }
  }
  return problems;
}
