/**
 * Source-level CSS helpers for tests that guard stylesheet contracts.
 * They parse just enough CSS to stay stable across formatting and comments
 * without pulling in a CSS parser dependency.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

const CONTAINER_AT_RULES = new Set([
  "media",
  "supports",
  "layer",
  "container",
  "scope",
  "starting-style",
]);

function skipQuoted(source: string, start: number): number {
  const quote = source[start];
  let index = start + 1;
  while (index < source.length) {
    if (source[index] === "\\") {
      index += 2;
      continue;
    }
    if (source[index] === quote) {
      return index + 1;
    }
    index += 1;
  }
  return source.length;
}

/** Reads a co-located CSS module from a test file's `import.meta.dir`, comments stripped. */
export function readCssModule(dir: string, file: string): string {
  return stripCssComments(readFileSync(join(dir, file), "utf8"));
}

/** Splits a DOM className into exact tokens (CSS module tokens are hashed). */
export function classTokens(element: Element): string[] {
  return element.className.split(/\s+/).filter(Boolean);
}

/** Removes every CSS comment, including multi-line and commented-out braces. */
export function stripCssComments(css: string): string {
  let result = "";
  let index = 0;
  while (index < css.length) {
    const char = css[index];
    if (char === '"' || char === "'") {
      const end = skipQuoted(css, index);
      result += css.slice(index, end);
      index = end;
      continue;
    }
    if (char === "/" && css[index + 1] === "*") {
      const end = css.indexOf("*/", index + 2);
      if (end === -1) {
        throw new Error("Unclosed CSS comment");
      }
      index = end + 2;
      continue;
    }
    result += char;
    index += 1;
  }
  return result;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function markerLabel(marker: string | RegExp): string {
  return typeof marker === "string" ? marker : String(marker);
}

function findClosingBrace(css: string, open: number, marker: string | RegExp): number {
  let depth = 0;
  let index = open;
  while (index < css.length) {
    const char = css[index];
    if (char === '"' || char === "'") {
      index = skipQuoted(css, index);
      continue;
    }
    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
    index += 1;
  }
  throw new Error(`Unclosed CSS block: ${markerLabel(marker)}`);
}

/**
 * Returns the declarations inside the first block matching a selector or
 * regex marker. Comments are stripped before matching; nested braces are
 * balanced so at-rules keep their inner blocks.
 */
export function cssBlock(css: string, marker: string | RegExp): string {
  const source = stripCssComments(css);
  let search: RegExp;
  if (typeof marker === "string") {
    const trimmed = marker.trim();
    if (!trimmed) {
      throw new Error("Missing CSS rule: empty selector marker");
    }
    const pattern = trimmed.endsWith("{")
      ? escapeRegExp(trimmed)
      : `${escapeRegExp(trimmed)}\\s*\\{`;
    search = new RegExp(pattern);
  } else {
    search = new RegExp(marker.source, marker.flags.replace("g", ""));
  }

  const match = search.exec(source);
  if (!match) {
    throw new Error(`Missing CSS rule: ${markerLabel(marker)}`);
  }
  const open = source.indexOf("{", match.index);
  if (open === -1) {
    throw new Error(`Missing CSS rule: ${markerLabel(marker)}`);
  }
  const close = findClosingBrace(source, open, marker);
  return source.slice(open + 1, close);
}

/**
 * Collapses whitespace and normalizes comma spacing outside quoted strings so
 * selector lists, media preludes and declaration values compare independently
 * of formatting without rewriting strings like `[data-label="a,b"]`.
 */
export function canonicalCss(value: string): string {
  let result = "";
  let pendingSpace = false;
  let index = 0;
  while (index < value.length) {
    const char = value[index];
    if (char === '"' || char === "'") {
      if (pendingSpace && result && !result.endsWith(" ")) {
        result += " ";
      }
      pendingSpace = false;
      const end = skipQuoted(value, index);
      result += value.slice(index, end);
      index = end;
      continue;
    }
    if (/\s/.test(char)) {
      pendingSpace = true;
      index += 1;
      continue;
    }
    if (char === ",") {
      result = result.replace(/ +$/, "");
      result += ", ";
      pendingSpace = false;
      index += 1;
      while (index < value.length && /\s/.test(value[index])) {
        index += 1;
      }
      continue;
    }
    if (pendingSpace) {
      if (result && !result.endsWith(" ")) {
        result += " ";
      }
      pendingSpace = false;
    }
    result += char;
    index += 1;
  }
  return result.trim();
}

/** Splits a comma-separated selector list, ignoring commas inside functions, brackets or strings. */
export function splitSelectorList(prelude: string): string[] {
  const selectors: string[] = [];
  let start = 0;
  let paren = 0;
  let bracket = 0;
  let index = 0;
  while (index < prelude.length) {
    const char = prelude[index];
    if (char === '"' || char === "'") {
      index = skipQuoted(prelude, index);
      continue;
    }
    if (char === "(") {
      paren += 1;
    } else if (char === ")") {
      paren = Math.max(0, paren - 1);
    } else if (char === "[") {
      bracket += 1;
    } else if (char === "]") {
      bracket = Math.max(0, bracket - 1);
    } else if (char === "," && paren === 0 && bracket === 0) {
      selectors.push(prelude.slice(start, index));
      start = index + 1;
    }
    index += 1;
  }
  selectors.push(prelude.slice(start));
  return selectors.map(canonicalCss).filter(Boolean);
}

export interface CssNode {
  prelude: string;
  body: string;
}

function parseCssNodesStripped(source: string): CssNode[] {
  const nodes: CssNode[] = [];
  let index = 0;
  while (index < source.length) {
    // Skip whitespace before a prelude.
    while (index < source.length && /\s/.test(source[index])) {
      index += 1;
    }
    if (index >= source.length) {
      break;
    }

    const preludeStart = index;
    let paren = 0;
    let bracket = 0;
    let terminator = "";
    while (index < source.length) {
      const char = source[index];
      if (char === '"' || char === "'") {
        index = skipQuoted(source, index);
        continue;
      }
      if (char === "(") {
        paren += 1;
      } else if (char === ")") {
        paren = Math.max(0, paren - 1);
      } else if (char === "[") {
        bracket += 1;
      } else if (char === "]") {
        bracket = Math.max(0, bracket - 1);
      } else if (paren === 0 && bracket === 0 && (char === "{" || char === ";" || char === "}")) {
        terminator = char;
        break;
      }
      index += 1;
    }
    if (!terminator) {
      break;
    }

    const prelude = source.slice(preludeStart, index).trim();
    if (terminator === ";" || terminator === "}") {
      index += 1;
      continue;
    }

    const open = index;
    const close = findClosingBrace(source, open, prelude);
    if (prelude) {
      nodes.push({ prelude, body: source.slice(open + 1, close) });
    }
    index = close + 1;
  }
  return nodes;
}

/**
 * Splits comment-stripped CSS into top-level block nodes (style rules,
 * conditional at-rules, declaration-only at-rules) with balanced bodies.
 */
export function parseCssNodes(css: string): CssNode[] {
  return parseCssNodesStripped(stripCssComments(css));
}

export function isContainerAtRule(prelude: string): boolean {
  if (!prelude.startsWith("@")) {
    return false;
  }
  const name = /^@([\w-]+)/.exec(prelude)?.[1]?.toLowerCase() ?? "";
  return CONTAINER_AT_RULES.has(name);
}

function collectRuleSelectors(css: string, selectors: string[]): void {
  for (const node of parseCssNodesStripped(css)) {
    if (node.prelude.startsWith("@")) {
      if (isContainerAtRule(node.prelude)) {
        collectRuleSelectors(node.body, selectors);
      }
    } else {
      selectors.push(...splitSelectorList(node.prelude));
    }
  }
}

/**
 * Lists every style-rule selector in source order, comma lists expanded.
 * At-rule preludes are excluded; selectors nested in conditional group rules
 * such as `@media` and `@supports` are included. Declarations are ignored.
 */
export function cssRuleSelectors(css: string): string[] {
  const selectors: string[] = [];
  collectRuleSelectors(stripCssComments(css), selectors);
  return selectors;
}

/**
 * Blanks rule and at-rule preludes so a declaration-only scan never mistakes
 * an id selector like `#fade` for a colour.
 */
function maskRulePreludes(css: string): string {
  const chars = css.split("");
  let segmentStart = 0;
  let index = 0;
  while (index < css.length) {
    const char = css[index];
    if (char === '"' || char === "'") {
      index = skipQuoted(css, index);
      continue;
    }
    if (char === "{") {
      for (let i = segmentStart; i < index; i += 1) {
        chars[i] = " ";
      }
      segmentStart = index + 1;
    } else if (char === "}" || char === ";") {
      segmentStart = index + 1;
    }
    index += 1;
  }
  return chars.join("");
}

const RAW_HEX_COLOUR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-z_-])/i;
const RAW_FUNCTION_COLOUR = /(?<![\w-])(?:rgba?|hsla?)\s*\(/i;

/** True when declarations contain a raw hex or rgb()/rgba()/hsl() colour. */
export function hasRawColour(css: string): boolean {
  const declarationsOnly = maskRulePreludes(stripCssComments(css));
  return RAW_HEX_COLOUR.test(declarationsOnly) || RAW_FUNCTION_COLOUR.test(declarationsOnly);
}

/**
 * Splits the contents of a CSS block into trimmed declarations. Comments are
 * stripped, nested at-rule blocks are skipped, and semicolons inside strings or
 * parentheses do not split a declaration.
 */
export function declarations(cssBlockSource: string): string[] {
  const css = stripCssComments(cssBlockSource);
  const result: string[] = [];
  let start = 0;
  let index = 0;
  let paren = 0;
  let bracket = 0;
  while (index < css.length) {
    const char = css[index];
    if (char === '"' || char === "'") {
      index = skipQuoted(css, index);
      continue;
    }
    if (char === "{") {
      const close = findClosingBrace(css, index, "declarations block");
      start = close + 1;
      index = close + 1;
      continue;
    }
    if (char === "(") {
      paren += 1;
    } else if (char === ")") {
      paren = Math.max(0, paren - 1);
    } else if (char === "[") {
      bracket += 1;
    } else if (char === "]") {
      bracket = Math.max(0, bracket - 1);
    } else if (char === ";" && paren === 0 && bracket === 0) {
      const declaration = css.slice(start, index).trim();
      if (declaration) {
        result.push(declaration);
      }
      start = index + 1;
    }
    index += 1;
  }
  const trailing = css.slice(start).trim();
  if (trailing) {
    result.push(trailing);
  }
  return result;
}

function findMediaBlock(css: string, minWidth: number): string {
  const source = stripCssComments(css);
  const pattern = new RegExp(`^@media\\s*\\(\\s*min-width\\s*:\\s*${minWidth}px\\s*\\)$`, "i");
  for (const node of parseCssNodesStripped(source)) {
    if (pattern.test(canonicalCss(node.prelude))) {
      return node.body;
    }
  }
  throw new Error(`Missing CSS media block: (min-width: ${minWidth}px)`);
}

/** Returns the body of the exact `min-width` media block, nested rules intact. */
export function mediaBlock(css: string, minWidth: number): string {
  return findMediaBlock(css, minWidth);
}
