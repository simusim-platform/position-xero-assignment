/**
 * Revenue calculator maths and formatting, free of the DOM so tests can import it.
 * The calculator always shows rand with en-US grouping, whatever the visitor's locale or
 * page currency. Spec m9 §4.
 */

export interface CalcResult {
  /** New customers a month: leads × close rate. */
  perMonth: number;
  /** Revenue a month (unrounded). */
  monthly: number;
  /** Revenue a year, from the unrounded monthly figure. */
  annual: number;
}

/** "R" plus the rounded value with comma grouping: 2500 → "R2,500". Half rounds up. */
export function formatRand(x: number): string {
  return 'R' + Math.round(x).toLocaleString('en-US');
}

/** From 10 up a whole number; below, one decimal without a trailing ".0" (1, not 1.0). */
export function formatCustomers(x: number): string {
  return x >= 10 ? String(Math.round(x)) : String(Math.round(x * 10) / 10);
}

/**
 * Close rate is a percentage. The expression order matches the original so floating-point
 * ties land the same way (7 × (1 / 100) × 10 = 0.7000000000000001).
 */
export function computeCalc(worth: number, leads: number, close: number): CalcResult {
  const perMonth = leads * (close / 100);
  const monthly = worth * perMonth;
  return { perMonth, monthly, annual: monthly * 12 };
}

/** The three result texts as shown on the page. */
export function calculate(
  worth: number,
  leads: number,
  close: number,
): { annual: string; monthly: string; customers: string } {
  const r = computeCalc(worth, leads, close);
  return {
    annual: formatRand(r.annual),
    monthly: formatRand(r.monthly),
    customers: formatCustomers(r.perMonth),
  };
}

/** Track fill as a CSS percentage with two decimals: 2500 of 250…20000 → "11.39%". */
export function rangeFill(value: number, min: number, max: number): string {
  const span = max - min;
  const p = span > 0 ? (value - min) / span : 0;
  return (p * 100).toFixed(2) + '%';
}

/** Output text of each slider. */
export const FIELD_FORMATS = {
  worth: formatRand,
  leads: (v: number) => String(v),
  close: (v: number) => `${v}%`,
} as const;

export type CalcField = keyof typeof FIELD_FORMATS;
