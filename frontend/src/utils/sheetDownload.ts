import { DEFAULT_APPS_SCRIPT_URL, DEFAULT_INVOICE_SHEET_ID, extractGoogleSheetId } from './adminUsersSheet';
import { ReportFilterState, buildFilterFileSlug, hasActiveWorkbookFilter } from './monthFilter';

export type SheetDownloadFormat = 'xlsx' | 'pdf' | 'csv';

export interface SheetDownloadOptions {
  sheetId?: string;
  sheetUrl?: string;
  webhookUrl?: string;
  accountName?: string;
  format?: SheetDownloadFormat;
  share?: boolean;
  apiBase?: string;
  filters?: Partial<ReportFilterState> | null;
  fallbackHeaders?: string[];
  fallbackRows?: any[];
}

export interface SheetDownloadResult {
  method: 'google_blob' | 'backend_blob' | 'apps_script_blob' | 'shared_file' | 'csv_fallback' | 'direct_link' | 'cancelled';
  fileName: string;
  filtered: boolean;
  message: string;
}

const MIME_BY_FORMAT: Record<SheetDownloadFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
  csv: 'text/csv;charset=utf-8'
};

export function resolveAccountSheetId(user?: { role?: string; sheet_id?: string; sheet_url?: string } | null): string {
  if (!user) return '';
  const own = extractGoogleSheetId(user.sheet_url || user.sheet_id);
  if (own) return own;
  if (user.role === 'admin') return DEFAULT_INVOICE_SHEET_ID;
  return '';
}

export function buildGoogleSheetExportUrl(sheetIdOrUrl?: string, format: SheetDownloadFormat = 'xlsx'): string {
  const id = extractGoogleSheetId(sheetIdOrUrl);
  if (!id) return '';
  if (format === 'pdf') {
    return `https://docs.google.com/spreadsheets/d/${id}/export?format=pdf&portrait=false&size=A4&fitw=true&sheetnames=true&printtitle=true&gridlines=true`;
  }
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=${format}`;
}

export function buildSafeExportFileName(
  accountName?: string,
  format: SheetDownloadFormat = 'xlsx',
  filters?: Partial<ReportFilterState> | null
): string {
  const cleaned = String(accountName || 'كوكل_شيت')
    .trim()
    .replace(/[^\w\u0621-\u064a-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'كوكل_شيت';
  const dateStr = new Date().toISOString().split('T')[0];
  // الفلترة تنطبق على Excel / PDF فقط — أما CSV فهو ملف كوكل شيت الأصلي دائماً
  const slug = format === 'csv' ? '' : buildFilterFileSlug(filters);
  if (slug) {
    return `تقرير_${cleaned}_مفلتر_${slug}_${dateStr}.${format}`;
  }
  return `شيت_${cleaned}_${dateStr}.${format}`;
}

export function canShareFilesOnDevice(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    typeof File !== 'undefined'
  );
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // مهلة كافية لـ iOS Safari لقراءة الملف قبل تحرير الذاكرة
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export function buildCsvBlobFromRows(headers: string[], rows: any[]): Blob {
  const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines: string[] = [];
  if (headers.length > 0) {
    lines.push(headers.map(esc).join(','));
  }
  for (const r of rows) {
    if (Array.isArray(r?.cells) && r.cells.length > 0) {
      lines.push(r.cells.map(esc).join(','));
    } else if (Array.isArray(r)) {
      lines.push(r.map(esc).join(','));
    } else if (r && typeof r === 'object') {
      const vals = [
        r.invoice_number, r.invoice_date, r.warehouse_name, r.pharmacy_name,
        r.area, r.city, r.product_name, r.dosage_form,
        r.quantity, r.unit_price, r.bonus_quantity, r.line_total,
        r.total_invoice, r.rep_name, r.status, r.timestamp
      ];
      lines.push(vals.map(esc).join(','));
    }
  }
  return new Blob(['\uFEFF' + lines.join('\r\n')], { type: MIME_BY_FORMAT.csv });
}

export function decodeBase64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

async function fetchValidSheetBlob(
  url: string,
  mime: string,
  init?: RequestInit,
  timeoutMs = 25000,
  minBytes = 64
): Promise<Blob | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      cache: 'no-store',
      ...init,
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html') || ct.includes('application/json')) return null;
    const buf = await res.arrayBuffer();
    if (!buf || buf.byteLength < minBytes) return null;
    return new Blob([buf], { type: mime });
  } catch {
    return null;
  }
}

/**
 * قراءة جدول كوكل شيت الأصلي كاملاً بدون فلترة عبر Apps Script (doGet) كمسار احتياطي لتصدير CSV عند تعذر الرابط العام
 */
async function fetchRawSheetCsvViaAppsScript(
  webhookUrl: string,
  spreadsheetId: string
): Promise<Blob | null> {
  if (!webhookUrl || !webhookUrl.startsWith('http')) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    const sep = webhookUrl.includes('?') ? '&' : '?';
    const url = `${webhookUrl}${sep}spreadsheetId=${encodeURIComponent(spreadsheetId)}&_t=${Date.now()}`;
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || !Array.isArray(data.headers)) return null;
    const rows = Array.isArray(data.rows) ? data.rows : [];
    if (data.headers.length === 0 && rows.length === 0) return null;
    return buildCsvBlobFromRows(data.headers, rows);
  } catch {
    return null;
  }
}

function resolveWebhookUrlForDownload(explicit?: string): string {
  if (explicit && explicit.trim().startsWith('http')) return explicit.trim();
  try {
    const curRaw = localStorage.getItem('pharma_user');
    if (curRaw) {
      const u = JSON.parse(curRaw);
      const perUser = localStorage.getItem(`pharma_webhook_url::${u.id}`) || '';
      if (perUser.trim().startsWith('http')) return perUser.trim();
      if (u.webhook_url && String(u.webhook_url).trim().startsWith('http')) return String(u.webhook_url).trim();
    }
    const adminHook = localStorage.getItem('pharma_admin_webhook_url') || '';
    if (adminHook.trim().startsWith('http')) return adminHook.trim();
  } catch { /* ignore */ }
  return DEFAULT_APPS_SCRIPT_URL;
}

async function exportWorkbookViaAppsScript(
  webhookUrl: string,
  spreadsheetId: string,
  format: 'xlsx' | 'pdf',
  filters?: Partial<ReportFilterState> | null
): Promise<{ blob: Blob; filtered: boolean } | null> {
  if (!webhookUrl || !webhookUrl.startsWith('http')) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 65000);
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'export_workbook',
        spreadsheetId,
        format,
        filters: filters || {}
      }),
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
    const txt = await res.text().catch(() => '');
    let parsed: any = null;
    try { parsed = JSON.parse(txt); } catch { /* ignore */ }
    if (!parsed) return null;
    if (parsed.success === false) {
      throw new Error(parsed.error || 'تعذر تصدير التقرير عبر Apps Script');
    }
    const ver = Number(parsed.script_version || 0);
    if (ver < 11 || !parsed.base64) {
      throw new Error(
        `لتصدير كوكل شيت الكامل (مع الأوراق و Pivot Tables) بعد الفلترة بصيغة Excel/PDF، يرجى ترقية Google Apps Script إلى الإصدار 11 (v11) وتشغيل testRun ثم Deploy → New version (النسخة الحالية: v${ver || 'قديم'}).`
      );
    }
    const mime = parsed.mimeType || MIME_BY_FORMAT[format];
    return {
      blob: decodeBase64ToBlob(String(parsed.base64), mime),
      filtered: Boolean(parsed.filtered)
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('انتهت مهلة تصدير التقرير الكامل — حاول مرة أخرى أو قلل الفلاتر.');
    }
    throw err;
  }
}

async function deliverBlobToPhoneOrDesktop(
  blob: Blob,
  fileName: string,
  mime: string,
  format: SheetDownloadFormat,
  preferShare?: boolean,
  filtered = false,
  methodOverride?: SheetDownloadResult['method']
): Promise<SheetDownloadResult> {
  if (preferShare && canShareFilesOnDevice()) {
    try {
      const file = new File([blob], fileName, { type: mime });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: fileName
        });
        return {
          method: 'shared_file',
          fileName,
          filtered,
          message: `تم تجهيز ومشاركة ملف (${fileName}) بنجاح ✅`
        };
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return {
          method: 'cancelled',
          fileName,
          filtered,
          message: 'تم إلغاء المشاركة.'
        };
      }
    }
  }

  triggerBlobDownload(blob, fileName);
  const message =
    format === 'csv'
      ? `تم تنزيل ملف كوكل شيت الأصلي بصيغة CSV (${fileName}) بنجاح 📊`
      : filtered
        ? `تم تنزيل التقرير المفلتر الكامل (${fileName}) شاملاً جميع الأوراق و Pivot Tables بنفس التنسيق 📥`
        : `تم تنزيل الشيت الكامل (${fileName}) شاملاً جميع الأوراق و Pivot Tables على جهازك بنجاح 📥`;

  return {
    method: methodOverride || 'google_blob',
    fileName,
    filtered,
    message
  };
}

export async function downloadUserSheetToDevice(options: SheetDownloadOptions): Promise<SheetDownloadResult> {
  const format: SheetDownloadFormat = options.format || 'xlsx';
  const resolvedId = extractGoogleSheetId(options.sheetUrl || options.sheetId);
  if (!resolvedId) {
    throw new Error('لا تملك أي قاعدة بيانات (صفحة كوكل شيت) مرتبطة بهذا الحساب.');
  }

  // الفلترة تُطبَّق على ملف Excel / PDF فقط — تصدير CSV يُنزّل ملف كوكل شيت الخام دائماً دون فلترة
  const applyFilter = format !== 'csv' && hasActiveWorkbookFilter(options.filters);
  const fileName = buildSafeExportFileName(options.accountName, format, applyFilter ? options.filters : null);
  const mime = MIME_BY_FORMAT[format];
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('pharma_token') : null;
  const customBase = typeof localStorage !== 'undefined' ? localStorage.getItem('pharma_api_base') : null;
  const apiBase = (options.apiBase || customBase || '').replace(/\/$/, '');
  const webhookUrl = resolveWebhookUrlForDownload(options.webhookUrl);

  if (format !== 'csv' && applyFilter) {
    if (token && apiBase) {
      const proxyFilteredBlob = await fetchValidSheetBlob(
        `${apiBase}/sheets/export-filtered`,
        mime,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            sheetId: resolvedId,
            format,
            name: options.accountName || 'sheet',
            filters: options.filters
          })
        },
        65000
      );
      if (proxyFilteredBlob) {
        return deliverBlobToPhoneOrDesktop(proxyFilteredBlob, fileName, mime, format, options.share, true, 'backend_blob');
      }
    }

    const scriptOut = await exportWorkbookViaAppsScript(webhookUrl, resolvedId, format, options.filters);
    if (scriptOut) {
      return deliverBlobToPhoneOrDesktop(scriptOut.blob, fileName, mime, format, options.share, true, 'apps_script_blob');
    }

    throw new Error(
      'تعذر تصدير النسخة المفلترة الكاملة بصيغة Excel/PDF — تأكد من تحديث Google Apps Script إلى الإصدار 11 (v11) وتنفيذ testRun ثم Deploy → New version.'
    );
  }

  const googleUrl = buildGoogleSheetExportUrl(resolvedId, format);
  const googleFetchUrl = `${googleUrl}${googleUrl.includes('?') ? '&' : '?'}_t=${Date.now()}`;
  const minBlobBytes = format === 'csv' ? 4 : 64;

  // 1) تنزيل مباشر من Google Sheets (للـ CSV: الملف الخام الكامل؛ وللـ XLSX/PDF: المصنف الكامل عند عدم وجود فلتر)
  const googleBlob = await fetchValidSheetBlob(googleFetchUrl, mime, undefined, 25000, minBlobBytes);
  if (googleBlob) {
    return deliverBlobToPhoneOrDesktop(googleBlob, fileName, mime, format, options.share, false, 'google_blob');
  }

  // 2) وسيط الباكند الآمن (عند تعذر الوصول العام أو قيود CORS)
  if (token && apiBase) {
    const proxyUrl = `${apiBase}/sheets/export?format=${format}&sheetId=${encodeURIComponent(resolvedId)}&name=${encodeURIComponent(options.accountName || 'sheet')}`;
    const proxyBlob = await fetchValidSheetBlob(proxyUrl, mime, { headers: { Authorization: `Bearer ${token}` } }, 25000, minBlobBytes);
    if (proxyBlob) {
      return deliverBlobToPhoneOrDesktop(proxyBlob, fileName, mime, format, options.share, false, 'backend_blob');
    }
  }

  // 3) Apps Script: لـ CSV يقرأ جدول كوكل شيت الخام كاملاً عبر doGet؛ ولـ XLSX/PDF يصدر المصنف الكامل عبر export_workbook
  if (format === 'csv') {
    const rawCsvBlob = await fetchRawSheetCsvViaAppsScript(webhookUrl, resolvedId);
    if (rawCsvBlob) {
      return deliverBlobToPhoneOrDesktop(rawCsvBlob, fileName, MIME_BY_FORMAT.csv, format, options.share, false, 'apps_script_blob');
    }
    if (Array.isArray(options.fallbackRows) && options.fallbackRows.length > 0) {
      const csvBlob = buildCsvBlobFromRows(options.fallbackHeaders || [], options.fallbackRows);
      return deliverBlobToPhoneOrDesktop(csvBlob, fileName, MIME_BY_FORMAT.csv, format, options.share, false, 'csv_fallback');
    }
  } else {
    try {
      const scriptOut = await exportWorkbookViaAppsScript(webhookUrl, resolvedId, format, null);
      if (scriptOut) {
        return deliverBlobToPhoneOrDesktop(scriptOut.blob, fileName, mime, format, options.share, false, 'apps_script_blob');
      }
    } catch {
      // المتابعة للرابط المباشر
    }
  }

  const link = document.createElement('a');
  link.href = googleUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return {
    method: 'direct_link',
    fileName,
    filtered: false,
    message:
      format === 'csv'
        ? `تم فتح رابط تنزيل ملف كوكل شيت الأصلي بصيغة CSV (${fileName}) عبر المتصفح 📊`
        : `تم فتح رابط تنزيل الشيت الكامل (${fileName}) عبر متصفح الهاتف 📲`
  };
}
