import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Share2, RefreshCw, Table } from 'lucide-react';
import {
  downloadUserSheetToDevice,
  canShareFilesOnDevice,
  SheetDownloadFormat
} from '../utils/sheetDownload';
import { getApiBase, getSavedWebhookUrl } from '../services/api';
import { ReportFilterState, hasActiveWorkbookFilter, buildFilterSummaryTag } from '../utils/monthFilter';
import { useReportFilterOptional } from '../context/ReportFilterContext';

interface DownloadSheetButtonsProps {
  sheetId?: string;
  sheetUrl?: string;
  webhookUrl?: string;
  accountName?: string;
  compact?: boolean;
  /** تمرير فلتر مخصص؛ أو اتركه undefined لاستخدام الفلتر العام للتطبيق تلقائياً، أو null لتجاهل الفلتر */
  filters?: Partial<ReportFilterState> | null;
  ignoreGlobalFilter?: boolean;
  fallbackHeaders?: string[];
  fallbackRows?: any[];
  onSuccess?: (msg: string) => void;
  onError?: (msg: string) => void;
}

export const DownloadSheetButtons: React.FC<DownloadSheetButtonsProps> = ({
  sheetId,
  sheetUrl,
  webhookUrl,
  accountName,
  compact = false,
  filters,
  ignoreGlobalFilter = false,
  fallbackHeaders,
  fallbackRows,
  onSuccess,
  onError
}) => {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const supportsShare = canShareFilesOnDevice();
  const ctx = useReportFilterOptional();

  const resolvedFilters: Partial<ReportFilterState> | null =
    filters !== undefined
      ? filters
      : ignoreGlobalFilter
        ? null
        : (ctx?.filter || null);

  const isFiltered = hasActiveWorkbookFilter(resolvedFilters);
  const filterTag = isFiltered ? buildFilterSummaryTag(resolvedFilters) : '';

  if (!sheetId && !sheetUrl) return null;

  const runDownload = async (format: SheetDownloadFormat, share = false) => {
    const key = `${format}-${share ? 'share' : 'dl'}`;
    setBusyKey(key);
    try {
      const res = await downloadUserSheetToDevice({
        sheetId,
        sheetUrl,
        webhookUrl: webhookUrl || getSavedWebhookUrl(),
        accountName,
        format,
        share,
        // الفلترة تنطبق على Excel و PDF فقط — أما تصدير CSV فيجلب ملف كوكل شيت الخام كاملاً
        filters: format === 'csv' ? null : resolvedFilters,
        apiBase: getApiBase(),
        fallbackHeaders,
        fallbackRows
      });
      if (res.method !== 'cancelled') {
        onSuccess?.(res.message);
      }
    } catch (e: any) {
      onError?.(e?.message || 'تعذر تنزيل الشيت على الجهاز');
    } finally {
      setBusyKey(null);
    }
  };

  if (compact) {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => runDownload('xlsx', false)}
          disabled={Boolean(busyKey)}
          className="btn-clay btn-secondary btn-sm"
          style={{
            padding: '0.26rem 0.55rem',
            fontSize: '0.73rem',
            fontWeight: 800,
            background: isFiltered ? '#dbeafe' : '#ecfdf5',
            color: isFiltered ? '#1e40af' : '#047857',
            borderColor: isFiltered ? '#93c5fd' : '#a7f3d0'
          }}
          title={
            isFiltered
              ? `تنزيل ملف Excel الكامل (جميع الأوراق و Pivot Tables) مفلتر حسب: ${filterTag}`
              : 'تنزيل الشيت الكامل بصيغة Excel (جميع الأوراق و Pivot Tables) للهاتف والحاسوب'
          }
        >
          {busyKey === 'xlsx-dl' ? <RefreshCw size={12} className="animate-spin" /> : <Download size={12} />}
          <span>{isFiltered ? 'Excel مفلتر (+Pivot)' : 'Excel'}</span>
        </button>
        <button
          type="button"
          onClick={() => runDownload('pdf', false)}
          disabled={Boolean(busyKey)}
          className="btn-clay btn-secondary btn-sm"
          style={{ padding: '0.26rem 0.55rem', fontSize: '0.73rem', fontWeight: 700 }}
          title={isFiltered ? `تنزيل PDF مفلتر (${filterTag})` : 'تنزيل نسخة PDF للطباعة والمشاركة'}
        >
          {busyKey === 'pdf-dl' ? <RefreshCw size={12} className="animate-spin" /> : <FileText size={12} />}
          <span>{isFiltered ? 'PDF مفلتر' : 'PDF'}</span>
        </button>
        {supportsShare && (
          <button
            type="button"
            onClick={() => runDownload('xlsx', true)}
            disabled={Boolean(busyKey)}
            className="btn-clay btn-secondary btn-sm"
            style={{ padding: '0.26rem 0.5rem', fontSize: '0.73rem', fontWeight: 700, color: '#1d4ed8', borderColor: '#bfdbfe', background: '#eff6ff' }}
            title="إرسال / حفظ في ملفات الهاتف أو واتساب"
          >
            {busyKey === 'xlsx-share' ? <RefreshCw size={12} className="animate-spin" /> : <Share2 size={12} />}
          </button>
        )}
        {/* زر CSV كوكل شيت الخام — يُنزّل البيانات مباشرة بصيغة CSV بدون فلترة Apps Script */}
        <button
          type="button"
          onClick={() => runDownload('csv', false)}
          disabled={Boolean(busyKey)}
          className="btn-clay btn-secondary btn-sm"
          style={{ padding: '0.26rem 0.55rem', fontSize: '0.73rem', fontWeight: 700, color: '#6b21a8', borderColor: '#d8b4fe', background: '#faf5ff' }}
          title="تنزيل كوكل شيت الخام بصيغة CSV مباشرة من Google Sheets"
        >
          {busyKey === 'csv-dl' ? <RefreshCw size={12} className="animate-spin" /> : <Table size={12} />}
          <span>CSV</span>
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          onClick={() => runDownload('xlsx', false)}
          disabled={Boolean(busyKey)}
          className="btn-clay btn-primary btn-sm"
          style={{
            background: isFiltered ? '#1d4ed8' : '#059669',
            borderColor: isFiltered ? '#1e40af' : '#047857',
            fontWeight: 800
          }}
          title={
            isFiltered
              ? `تصدير كامل كوكل شيت بصيغة Excel (جميع الأوراق و Pivot Tables بنفس التنسيق) مفلتر حسب: ${filterTag}`
              : 'تنزيل ملف Excel كامل بجميع التبويبات والـ Pivot Tables وبنفس التنسيق'
          }
        >
          {busyKey === 'xlsx-dl' ? <RefreshCw size={15} className="animate-spin" /> : <FileSpreadsheet size={15} />}
          <span>
            {busyKey === 'xlsx-dl'
              ? (isFiltered ? 'جارِ تجهيز Excel المفلتر + Pivot...' : 'جارِ التنزيل...')
              : (isFiltered ? '📥 تنزيل Excel مفلتر (كامل + Pivot Tables)' : '📥 تنزيل الشيت للهاتف (Excel)')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => runDownload('pdf', false)}
          disabled={Boolean(busyKey)}
          className="btn-clay btn-secondary btn-sm"
          style={{ fontWeight: 800 }}
          title={isFiltered ? `تنزيل PDF مفلتر بكل التبويبات و Pivot Tables (${filterTag})` : 'تنزيل نسخة PDF جاهزة للقراءة والطباعة على الهاتف'}
        >
          {busyKey === 'pdf-dl' ? <RefreshCw size={15} className="animate-spin" /> : <FileText size={15} />}
          <span>{busyKey === 'pdf-dl' ? 'جارِ التحضير...' : (isFiltered ? '📄 PDF مفلتر' : '📄 تنزيل PDF')}</span>
        </button>

        {supportsShare && (
          <button
            type="button"
            onClick={() => runDownload('xlsx', true)}
            disabled={Boolean(busyKey)}
            className="btn-clay btn-secondary btn-sm"
            style={{ fontWeight: 800, background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }}
            title="إرسال الشيت عبر واتساب أو حفظه في تطبيق الملفات بالهاتف"
          >
            {busyKey === 'xlsx-share' ? <RefreshCw size={15} className="animate-spin" /> : <Share2 size={15} />}
            <span>{isFiltered ? '📲 مشاركة المفلتر' : '📲 مشاركة / حفظ بالملفات'}</span>
          </button>
        )}

        {/* زر CSV كوكل شيت الخام ─ يُنزّل ملف كوكل شيت نفسه كاملاً بدون فلترة */}
        <button
          type="button"
          onClick={() => runDownload('csv', false)}
          disabled={Boolean(busyKey)}
          className="btn-clay btn-secondary btn-sm"
          style={{ fontWeight: 800, background: '#faf5ff', color: '#6b21a8', borderColor: '#d8b4fe' }}
          title="تصدير ملف كوكل شيت الأصلي بصيغة CSV مباشرة (الجدول الفعلي الكامل بدون فلترة أو تلخيص مبيعات)"
        >
          {busyKey === 'csv-dl' ? <RefreshCw size={15} className="animate-spin" /> : <Table size={15} />}
          <span>{busyKey === 'csv-dl' ? 'جارِ تنزيل CSV...' : '📊 تصدير تقرير CSV (ملف كوكل شيت)'}</span>
        </button>
      </div>
      {isFiltered && (
        <div style={{ fontSize: '0.73rem', color: '#1e40af', fontWeight: 700 }}>
          🎯 الفلتر النشط ({filterTag}) يُطبَّق على ملف Excel و PDF فقط (مع جميع الأوراق و Pivot Tables) — بينما تصدير CSV يُنزّل ملف كوكل شيت الأصلي كاملاً دون فلترة.
        </div>
      )}
    </div>
  );
};
