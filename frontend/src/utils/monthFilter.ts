/**
 * monthFilter.ts
 * Shared utilities for multi-month filtering across BillingLedger,
 * GoogleSheetsSync, and AddInvoicePage.
 */

export const ARABIC_MONTHS: string[] = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

/**
 * Extract a 1-based month number from various date string formats:
 *   • "YYYY-MM-DD" or "YYYY-MM-DDT..."
 *   • Arabic month name anywhere in the string
 * Returns null if the month cannot be determined.
 */
export function extractMonthFromDate(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();

  // ISO / YYYY-MM-DD
  const isoMatch = s.match(/(\d{4})[-/](\d{1,2})/);
  if (isoMatch) {
    const m = parseInt(isoMatch[2], 10);
    if (m >= 1 && m <= 12) return m;
  }

  // Arabic month name
  for (let i = 0; i < ARABIC_MONTHS.length; i++) {
    if (s.includes(ARABIC_MONTHS[i])) return i + 1;
  }

  return null;
}

/**
 * Filter an array of rows by a set of selected month numbers (1-based).
 * If selectedMonths is empty → return all rows (no filter).
 */
export function filterRowsByMonths<T>(
  rows: T[],
  getDate: (row: T) => string | null | undefined,
  selectedMonths: Set<number>
): T[] {
  if (selectedMonths.size === 0) return rows;
  return rows.filter(row => {
    const m = extractMonthFromDate(getDate(row));
    return m !== null && selectedMonths.has(m);
  });
}

/**
 * Build a sorted list of months present in the data, with counts.
 */
export function buildMonthChips(
  dates: (string | null | undefined)[]
): Array<{ month: number; label: string; count: number }> {
  const counts: Record<number, number> = {};
  for (const d of dates) {
    const m = extractMonthFromDate(d);
    if (m !== null) counts[m] = (counts[m] || 0) + 1;
  }
  return Object.keys(counts)
    .map(Number)
    .sort((a, b) => a - b)
    .map(month => ({ month, label: ARABIC_MONTHS[month - 1], count: counts[month] }));
}

/**
 * Toggle a month in/out of a Set<number> (immutable — returns a new Set).
 */
export function toggleMonth(selected: Set<number>, month: number): Set<number> {
  const next = new Set(selected);
  if (next.has(month)) next.delete(month);
  else next.add(month);
  return next;
}
