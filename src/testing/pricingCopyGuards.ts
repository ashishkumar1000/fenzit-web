import { join } from "node:path";

/**
 * Copy that names a price, plan tier, calculator figure or unapproved promise
 * must not come back to /pricing. The product has no billing code, tier or
 * savings data. Shared by the source scan and the rendered-page test.
 */
export const FORBIDDEN_COPY: ReadonlyArray<RegExp> = [
  /[$₹]/,
  /\b(Starter|Growth|Large teams)\b/i,
  /most popular/i,
  /unlimited/i,
  /\b90\b|3 months/i,
  /day 165/i,
  /yearly/i,
  /lock-in/i,
  /setup call/i,
  /PDF reports anytime/i,
  /2 minutes/i,
  /18\.4%|62 hrs|hrs\/mo/i,
  /per month|\/mo\b|\/month/i,
  /credit card/i,
  /cancel/i,
  /not yet|coming soon/i,
  /no risk/i,
  /hidden fees?/i,
  /no surprise charges?/i,
  /payment details/i,
  /no limits/i,
  /full access/i,
  /proration/i,
  /per (employee|seat)/i,
  /fair price/i,
  /month by month|monthly terms/i,
];

export type PricingSourceFile = {
  name: string;
  path: string;
};

/** Every runtime pricing source file, reused by the copy and trial-length guards. */
export const PRICING_SOURCE_FILES: ReadonlyArray<PricingSourceFile> = [
  { name: "the pricing copy", path: join(import.meta.dir, "../features/pricing/pricingCopy.ts") },
  { name: "the pricing page", path: join(import.meta.dir, "../pages/PricingPage.tsx") },
  {
    name: "the pricing hero",
    path: join(import.meta.dir, "../features/pricing/components/PricingHero.tsx"),
  },
  {
    name: "the pricing perk icons",
    path: join(import.meta.dir, "../features/pricing/PerkIcons.tsx"),
  },
  {
    name: "the pricing section head",
    path: join(import.meta.dir, "../features/pricing/components/PricingSectionHead.tsx"),
  },
  {
    name: "the pricing trial overview",
    path: join(import.meta.dir, "../features/pricing/components/TrialOverview.tsx"),
  },
  {
    name: "the pricing steps",
    path: join(import.meta.dir, "../features/pricing/components/TrialSteps.tsx"),
  },
  {
    name: "the pricing calculator",
    path: join(import.meta.dir, "../features/pricing/components/SavingsCalculator.tsx"),
  },
  {
    name: "the pricing cards",
    path: join(import.meta.dir, "../features/pricing/components/PlanCards.tsx"),
  },
  {
    name: "the pricing after-trial contact band",
    path: join(import.meta.dir, "../features/pricing/components/AfterTrial.tsx"),
  },
  {
    name: "the pricing FAQ",
    path: join(import.meta.dir, "../features/pricing/components/PricingFaq.tsx"),
  },
];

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
  return index;
}

/**
 * Keeps string and template literals found inside a `${...}` expression while
 * dropping identifiers, so a forbidden word cannot hide inside an expression
 * and allowed interpolations like `${TRIAL_DAYS}` stay allowed.
 */
function collectExpressionLiterals(
  source: string,
  start: number,
): { end: number; literals: string } {
  let depth = 1;
  let index = start;
  let literals = "";
  while (index < source.length) {
    const char = source[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    if (char === '"' || char === "'") {
      const end = skipQuoted(source, index);
      literals += ` ${source.slice(index, end)} `;
      index = end;
      continue;
    }
    if (char === "`") {
      const nested = stripTemplateLiteral(source, index);
      literals += ` ${nested.text} `;
      index = nested.end;
      continue;
    }
    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return { end: index + 1, literals };
      }
    }
    index += 1;
  }
  return { end: index, literals };
}

function stripTemplateLiteral(source: string, start: number): { end: number; text: string } {
  let text = "`";
  let index = start + 1;
  while (index < source.length) {
    const char = source[index];
    if (char === "\\") {
      text += source.slice(index, index + 2);
      index += 2;
      continue;
    }
    if (char === "`") {
      return { end: index + 1, text: `${text}\`` };
    }
    if (char === "$" && source[index + 1] === "{") {
      const expression = collectExpressionLiterals(source, index + 2);
      text += expression.literals;
      index = expression.end;
      continue;
    }
    text += char;
    index += 1;
  }
  return { end: index, text };
}

/**
 * Blanks non-literal code inside `${...}` expressions while keeping literal
 * text inside them, so the forbidden-copy scan keeps allowing single-source
 * interpolation without hiding a literal claim inside an expression.
 */
export function stripTemplateExpressions(source: string): string {
  let result = "";
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (char === '"' || char === "'") {
      const end = skipQuoted(source, index);
      result += source.slice(index, end);
      index = end;
      continue;
    }
    if (char === "`") {
      const template = stripTemplateLiteral(source, index);
      result += template.text;
      index = template.end;
      continue;
    }
    if (char === "/" && source[index + 1] === "/") {
      const end = source.indexOf("\n", index);
      if (end === -1) {
        result += source.slice(index);
        break;
      }
      result += source.slice(index, end);
      index = end;
      continue;
    }
    if (char === "/" && source[index + 1] === "*") {
      const end = source.indexOf("*/", index + 2);
      if (end === -1) {
        result += source.slice(index);
        break;
      }
      result += source.slice(index, end + 2);
      index = end + 2;
      continue;
    }
    result += char;
    index += 1;
  }
  return result;
}
