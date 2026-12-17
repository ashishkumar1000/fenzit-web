/**
 * Structured CSS rule queries for stylesheet contract tests, built on the
 * comment-stripping, block parsing and declaration splitting in `cssSource`.
 *
 * Rules are collected from balanced blocks (quoted braces and comments cannot
 * confuse the scan), selector lists are compared order-independently as exact
 * sets, and declarations are exposed as property maps so tests never depend on
 * declaration order, spacing or trailing semicolons.
 */
import {
  canonicalCss,
  declarations,
  isContainerAtRule,
  parseCssNodes,
  splitSelectorList,
} from "./cssSource";

export interface CssRule {
  selectors: string[];
  body: string;
  declarations: Record<string, string>;
  media: string | null;
}

function sameSelectorList(left: string[], right: string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  const a = [...left].sort();
  const b = [...right].sort();
  return a.every((selector, index) => selector === b[index]);
}

export function declarationMap(block: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const declaration of declarations(block)) {
    const colon = declaration.indexOf(":");
    if (colon === -1) continue;
    const rawProperty = declaration.slice(0, colon).trim();
    const property = rawProperty.startsWith("--") ? rawProperty : rawProperty.toLowerCase();
    map[property] = canonicalCss(declaration.slice(colon + 1));
  }
  return map;
}

function parseStylesheet(css: string): { rules: CssRule[]; mediaPreludes: string[] } {
  const rules: CssRule[] = [];
  const mediaPreludes: string[] = [];

  function parse(text: string, media: string | null): void {
    for (const node of parseCssNodes(text)) {
      const prelude = canonicalCss(node.prelude);
      if (prelude.startsWith("@")) {
        if (isContainerAtRule(prelude)) {
          mediaPreludes.push(prelude);
          parse(node.body, media === null ? prelude : `${media} ${prelude}`);
        }
      } else if (prelude) {
        rules.push({
          selectors: splitSelectorList(prelude),
          body: node.body.trim(),
          declarations: declarationMap(node.body),
          media,
        });
      }
    }
  }

  parse(css, null);
  return { rules, mediaPreludes };
}

/** Lists every style rule in source order, with media context and declarations. */
export function cssRules(css: string): CssRule[] {
  return parseStylesheet(css).rules;
}

/** True when the stylesheet contains a conditional block with this exact prelude. */
export function hasMedia(css: string, media: string): boolean {
  const wanted = canonicalCss(media);
  return parseStylesheet(css).mediaPreludes.includes(wanted);
}

/**
 * Returns the declarations of the one rule whose selector list matches the
 * wanted selectors (exact set, any order) at the requested top-level or media
 * scope. Throws when the rule is missing or ambiguous.
 */
export function ruleDeclarations(
  css: string,
  selector: string | string[],
  options: { media?: string | null } = {},
): Record<string, string> {
  const wanted = (typeof selector === "string" ? splitSelectorList(selector) : selector)
    .map(canonicalCss)
    .filter(Boolean);
  const wantedMedia =
    options.media === undefined || options.media === null ? null : canonicalCss(options.media);
  const matches = parseStylesheet(css).rules.filter(
    (rule) => rule.media === wantedMedia && sameSelectorList(rule.selectors, wanted),
  );
  if (matches.length !== 1) {
    throw new Error(
      `expected exactly one CSS rule for ${wanted.join(", ") || "(empty)"} ` +
        `(media=${String(wantedMedia)}), got ${matches.length}`,
    );
  }
  return matches[0].declarations;
}
