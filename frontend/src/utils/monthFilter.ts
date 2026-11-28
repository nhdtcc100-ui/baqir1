/**
 * monthFilter.ts
 * Shared multi-criteria filtering utilities across Dashboard, BillingLedger,
 * GoogleSheetsSync, PharmacyProfile, AddInvoicePage, and Google Sheet XLSX/PDF Export.
 */
import { Invoice, Pharmacy } from '../types';
import { detectAreaFromText } from './invoiceTableParser';

export const ARABIC_MONTHS: string[] = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

export interface ReportFilterState {
  months: number[];
  products: string[];
  areas: string[];
  pharmacies: string[];
  status: 'all' | 'pending_review' | 'approved' | 'rejected';
  search: string;
}

export const DEFAULT_REPORT_FILTER: ReportFilterState = {
  months: [],
  products: [],
  areas: [],
  pharmacies: [],
  status: 'all',
  search: ''
};

export function normFilterAr(s: string | null | undefined): string {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normFilterPh(s: string | null | undefined): string {
  return normFilterAr(s).replace(/^(صيدلية|صيدليه|مذخر|ص\.?)\s+/gi, '').trim();
}

export function normFilterProd(s: string | null | undefined): string {
  return normFilterAr(s).replace(/[^a-z0-9\u0621-\u064a]/gi, '');
}

/**
 * Extract a 1-based month number from various date string formats:
 *   • "YYYY-MM-DD" or "YYYY-MM-DDT..."
 *   • "DD/MM/YYYY" or "MM/DD/YYYY"
 *   • Arabic month name anywhere in the string
 * Returns null if the month cannot be determined.
 */
export function extractMonthFromDate(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();

  // ISO / YYYY-MM-DD or YYYY/MM
  const isoMatch = s.match(/(\d{4})[-/](\d{1,2})/);
  if (isoMatch) {
    const m = parseInt(isoMatch[2], 10);
    if (m >= 1 && m <= 12) return m;
  }

  // DD/MM/YYYY
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (dmyMatch) {
    const p1 = parseInt(dmyMatch[1], 10);
    const p2 = parseInt(dmyMatch[2], 10);
    const mo = p1 <= 12 && p2 > 12 ? p1 : p2;
    if (mo >= 1 && mo <= 12) return mo;
  }

  // Arabic month name (handles normalized أ/ا)
  const ns = normFilterAr(s);
  for (let i = 0; i < ARABIC_MONTHS.length; i++) {
    if (ns.includes(normFilterAr(ARABIC_MONTHS[i]))) return i + 1;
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

export function toggleNumberInArray(list: number[], val: number): number[] {
  if (list.includes(val)) return list.filter(x => x !== val);
  return [...list, val].sort((a, b) => a - b);
}

export function toggleStringInArray(list: string[], val: string, mode: 'ar' | 'ph' | 'prod' = 'ar'): string[] {
  const normFn = mode === 'ph' ? normFilterPh : mode === 'prod' ? normFilterProd : normFilterAr;
  const targetKey = normFn(val);
  const exists = list.some(item => normFn(item) === targetKey);
  if (exists) {
    return list.filter(item => normFn(item) !== targetKey);
  }
  return [...list, val.trim()];
}

export function hasActiveWorkbookFilter(f?: Partial<ReportFilterState> | null): boolean {
  if (!f) return false;
  return Boolean(
    (Array.isArray(f.months) && f.months.length > 0) ||
    (Array.isArray(f.products) && f.products.length > 0) ||
    (Array.isArray(f.areas) && f.areas.length > 0) ||
    (Array.isArray(f.pharmacies) && f.pharmacies.length > 0) ||
    (f.status && f.status !== 'all') ||
    (f.search && f.search.trim().length > 0)
  );
}

export function statusTextMatches(dispStatus: string | undefined, target: ReportFilterState['status']): boolean {
  if (!target || target === 'all') return true;
  const ns = normFilterAr(dispStatus);
  const isApproved = ns.includes('معتمد') || ns.includes('approved');
  const isRejected = ns.includes('مرفوض') || ns.includes('rejected');
  if (target === 'approved') return isApproved;
  if (target === 'rejected') return isRejected;
  return !isApproved && !isRejected;
}

export function filterInvoicesByReportFilter(
  invoices: Invoice[],
  filter: ReportFilterState,
  pharmacies?: Pharmacy[]
): Invoice[] {
  const pharmAreaById = new Map<string, string>();
  if (Array.isArray(pharmacies)) {
    for (const p of pharmacies) {
      if (p.id && p.area) pharmAreaById.set(p.id, p.area);
    }
  }

  const monthSet = new Set(filter.months);
  const prodArSet = new Set(filter.products.map(normFilterAr));
  const prodCompSet = new Set(filter.products.map(normFilterProd));
  const areaSet = new Set(filter.areas.map(normFilterAr));
  const phSet = new Set(filter.pharmacies.map(normFilterPh));
  const phArSet = new Set(filter.pharmacies.map(normFilterAr));
  const q = normFilterAr(filter.search);

  return invoices.filter(inv => {
    if (filter.status !== 'all' && inv.status !== filter.status) return false;

    if (monthSet.size > 0) {
      const m = extractMonthFromDate(inv.invoice_date);
      if (m === null || !monthSet.has(m)) return false;
    }

    const invArea = String(
      inv.pharmacy_area ||
      (inv as any).area ||
      (inv.pharmacy_id ? pharmAreaById.get(inv.pharmacy_id) : '') ||
      detectAreaFromText(inv.pharmacy_name || '') ||
      ''
    ).trim();

    if (areaSet.size > 0) {
      if (!areaSet.has(normFilterAr(invArea))) return false;
    }

    if (phSet.size > 0) {
      const nm = String(inv.pharmacy_name || '').trim();
      if (!phSet.has(normFilterPh(nm)) && !phArSet.has(normFilterAr(nm))) return false;
    }

    if (prodArSet.size > 0) {
      const items = inv.items || [];
      const hasMatchingProduct = items.some(it => {
        const pn = String(it.product_name_snapshot || (it as any).custom_product_name || '').trim();
        return prodArSet.has(normFilterAr(pn)) || prodCompSet.has(normFilterProd(pn));
      });
      if (!hasMatchingProduct) return false;
    }

    if (q) {
      const matchNum = normFilterAr(inv.invoice_number).includes(q);
      const matchPh = normFilterAr(inv.pharmacy_name).includes(q);
      const matchArea = normFilterAr(invArea).includes(q);
      const matchRep = normFilterAr(inv.rep_name).includes(q);
      const matchProd = (inv.items || []).some(it => normFilterAr(it.product_name_snapshot).includes(q));
      if (!matchNum && !matchPh && !matchArea && !matchRep && !matchProd) return false;
    }

    return true;
  });
}

export function filterSheetRowsByReportFilter<T extends Record<string, any>>(
  rows: T[],
  filter: ReportFilterState
): T[] {
  const monthSet = new Set(filter.months);
  const prodArSet = new Set(filter.products.map(normFilterAr));
  const prodCompSet = new Set(filter.products.map(normFilterProd));
  const areaSet = new Set(filter.areas.map(normFilterAr));
  const phSet = new Set(filter.pharmacies.map(normFilterPh));
  const phArSet = new Set(filter.pharmacies.map(normFilterAr));
  const q = filter.search.trim().toLowerCase();
  const qAr = normFilterAr(filter.search);

  return rows.filter(r => {
    if (monthSet.size > 0) {
      const m = extractMonthFromDate(r.invoice_date);
      if (m === null || !monthSet.has(m)) return false;
    }

    if (prodArSet.size > 0) {
      const pn = String(r.product_name || '').trim();
      if (!prodArSet.has(normFilterAr(pn)) && !prodCompSet.has(normFilterProd(pn))) return false;
    }

    if (areaSet.size > 0) {
      const ar = String(r.area || detectAreaFromText(r.pharmacy_name || '') || '').trim();
      if (!areaSet.has(normFilterAr(ar))) return false;
    }

    if (phSet.size > 0) {
      const ph = String(r.pharmacy_name || '').trim();
      if (!phSet.has(normFilterPh(ph)) && !phArSet.has(normFilterAr(ph))) return false;
    }

    if (filter.status !== 'all') {
      if (!statusTextMatches(r.status, filter.status)) return false;
    }

    if (q) {
      const cellMatch = Array.isArray(r.cells) && r.cells.some((c: any) => {
        const str = String(c || '');
        return str.toLowerCase().includes(q) || normFilterAr(str).includes(qAr);
      });
      const fieldMatch =
        normFilterAr(r.invoice_number).includes(qAr) ||
        normFilterAr(r.pharmacy_name).includes(qAr) ||
        normFilterAr(r.product_name).includes(qAr) ||
        normFilterAr(r.warehouse_name).includes(qAr) ||
        normFilterAr(r.rep_name).includes(qAr) ||
        normFilterAr(r.area).includes(qAr) ||
        normFilterAr(r.dosage_form).includes(qAr);
      if (!cellMatch && !fieldMatch) return false;
    }

    return true;
  });
}

export interface FacetChip {
  label: string;
  count: number;
}

export interface FacetCollections {
  months: Array<{ month: number; label: string; count: number }>;
  areas: FacetChip[];
  products: FacetChip[];
  pharmacies: FacetChip[];
}

export function buildFacetOptions(params: {
  invoices?: Invoice[];
  sheetRows?: any[];
  pharmacies?: Pharmacy[];
}): FacetCollections {
  const { invoices = [], sheetRows = [], pharmacies = [] } = params;
  const pharmAreaById = new Map<string, string>();
  for (const p of pharmacies) {
    if (p.id && p.area) pharmAreaById.set(p.id, p.area);
  }

  const monthCounts = new Map<number, number>();
  const areaMap = new Map<string, { label: string; count: number }>();
  const prodMap = new Map<string, { label: string; count: number }>();
  const phMap = new Map<string, { label: string; count: number }>();

  const bump = (map: Map<string, { label: string; count: number }>, key: string, label: string) => {
    const cleanLabel = label.trim();
    if (!key || !cleanLabel || cleanLabel === '—' || cleanLabel === '-') return;
    const prev = map.get(key);
    if (prev) prev.count++;
    else map.set(key, { label: cleanLabel, count: 1 });
  };

  if (sheetRows.length > 0) {
    for (const r of sheetRows) {
      const m = extractMonthFromDate(r.invoice_date);
      if (m !== null) monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
      const areaVal = String(r.area || detectAreaFromText(r.pharmacy_name || '') || '').trim();
      if (areaVal) bump(areaMap, normFilterAr(areaVal), areaVal);
      const prodVal = String(r.product_name || '').trim();
      if (prodVal) bump(prodMap, normFilterProd(prodVal) || normFilterAr(prodVal), prodVal);
      const phVal = String(r.pharmacy_name || '').trim();
      if (phVal) bump(phMap, normFilterPh(phVal) || normFilterAr(phVal), phVal);
    }
  } else {
    for (const inv of invoices) {
      const m = extractMonthFromDate(inv.invoice_date);
      if (m !== null) monthCounts.set(m, (monthCounts.get(m) || 0) + 1);
      const areaVal = String(
        inv.pharmacy_area ||
        (inv as any).area ||
        (inv.pharmacy_id ? pharmAreaById.get(inv.pharmacy_id) : '') ||
        detectAreaFromText(inv.pharmacy_name || '') ||
        ''
      ).trim();
      if (areaVal) bump(areaMap, normFilterAr(areaVal), areaVal);
      const phVal = String(inv.pharmacy_name || '').trim();
      if (phVal) bump(phMap, normFilterPh(phVal) || normFilterAr(phVal), phVal);
      const seenInvProd = new Set<string>();
      for (const it of (inv.items || [])) {
        const pn = String(it.product_name_snapshot || (it as any).custom_product_name || '').trim();
        const pk = normFilterProd(pn) || normFilterAr(pn);
        if (pn && pk && !seenInvProd.has(pk)) {
          seenInvProd.add(pk);
          bump(prodMap, pk, pn);
        }
      }
    }
  }

  for (const p of pharmacies) {
    if (p.area) {
      const k = normFilterAr(p.area);
      if (!areaMap.has(k)) areaMap.set(k, { label: p.area.trim(), count: 0 });
    }
  }

  const months = Array.from(monthCounts.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([month, count]) => ({ month, label: ARABIC_MONTHS[month - 1], count }));

  const sortFacets = (map: Map<string, { label: string; count: number }>) =>
    Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ar'));

  return {
    months,
    areas: sortFacets(areaMap),
    products: sortFacets(prodMap),
    pharmacies: sortFacets(phMap)
  };
}

export function buildFilterSummaryTag(f?: Partial<ReportFilterState> | null): string {
  if (!f || !hasActiveWorkbookFilter(f)) return '';
  const parts: string[] = [];
  if (f.months && f.months.length > 0) {
    parts.push('الأشهر: ' + [...f.months].sort((a, b) => a - b).map(m => ARABIC_MONTHS[m - 1]).join('، '));
  }
  if (f.areas && f.areas.length > 0) {
    parts.push('المناطق: ' + f.areas.slice(0, 3).join('، ') + (f.areas.length > 3 ? ` (+${f.areas.length - 3})` : ''));
  }
  if (f.products && f.products.length > 0) {
    parts.push('المنتجات: ' + f.products.slice(0, 2).join('، ') + (f.products.length > 2 ? ` (+${f.products.length - 2})` : ''));
  }
  if (f.pharmacies && f.pharmacies.length > 0) {
    parts.push('الصيدليات: ' + f.pharmacies.slice(0, 2).join('، ') + (f.pharmacies.length > 2 ? ` (+${f.pharmacies.length - 2})` : ''));
  }
  if (f.status && f.status !== 'all') {
    parts.push(f.status === 'approved' ? 'المعتمدة' : f.status === 'rejected' ? 'المرفوضة' : 'قيد المراجعة');
  }
  if (f.search && f.search.trim()) {
    parts.push(`بحث: "${f.search.trim()}"`);
  }
  return parts.join(' • ');
}

export function buildFilterFileSlug(f?: Partial<ReportFilterState> | null): string {
  if (!f || !hasActiveWorkbookFilter(f)) return '';
  const parts: string[] = [];
  if (f.months && f.months.length > 0) {
    parts.push([...f.months].sort((a, b) => a - b).map(m => ARABIC_MONTHS[m - 1]).join('_'));
  }
  if (f.areas && f.areas.length > 0) {
    parts.push(f.areas.slice(0, 2).join('_'));
  }
  if (f.products && f.products.length > 0) {
    parts.push(f.products.slice(0, 2).join('_'));
  }
  if (f.pharmacies && f.pharmacies.length > 0) {
    parts.push(f.pharmacies.slice(0, 2).join('_'));
  }
  return parts
    .join('_')
    .replace(/[^\w\u0621-\u064a-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}
