/**
 * The free trial runs for 180 days for every new team, as backend, migration
 * and app agree. Pricing copy reads this one constant so the public page can
 * never drift from the product. Files that do not import it yet (pageMeta.ts,
 * public/llms.txt, legal copy) are pinned to String(TRIAL_DAYS) by
 * publicTrialCopy.test.ts.
 */
export const TRIAL_DAYS = 180;
