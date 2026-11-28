import React, { useMemo, useState } from 'react';
import { Invoice, Pharmacy } from '../types';
import { useReportFilter } from '../context/ReportFilterContext';
import {
  buildFacetOptions,
  buildFilterSummaryTag,
  normFilterAr,
  normFilterPh,
  normFilterProd
} from '../utils/monthFilter';
import { api } from '../services/api';
import { Calendar, MapPin, Package, Building2, Search, Filter, X, RefreshCw, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';

interface GlobalFilterBarProps {
  invoices?: Invoice[];
  sheetRows?: any[];
  pharmacies?: Pharmacy[];
  showStatusSelect?: boolean;
  showApplyToSheetButton?: boolean;
  compactDefault?: boolean;
  onSheetFilterApplied?: (result: { message: string }) => void;
  onSheetFilterError?: (errorMsg: string) => void;
}

export const GlobalFilterBar: React.FC<GlobalFilterBarProps> = ({
  invoices = [],
  sheetRows = [],
  pharmacies = [],
  showStatusSelect = true,
  showApplyToSheetButton = true,
  compactDefault = false,
  onSheetFilterApplied,
  onSheetFilterError
}) => {
  const {
    filter,
    hasActiveFilter,
    toggleMonthFilter,
    setMonthsFilter,
    toggleProductFilter,
    setProductsFilter,
    toggleAreaFilter,
    setAreasFilter,
    togglePharmacyFilter,
    setPharmaciesFilter,
    setStatusFilter,
    setSearchFilter,
    resetAllFilters
  } = useReportFilter();

  const [expanded, setExpanded] = useState(!compactDefault);
  const [showPharmaciesRow, setShowPharmaciesRow] = useState(filter.pharmacies.length > 0);
  const [productSearch, setProductSearch] = useState('');
  const [applyingToSheet, setApplyingToSheet] = useState(false);
  const [sheetNotice, setSheetNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const facets = useMemo(
    () => buildFacetOptions({ invoices, sheetRows, pharmacies }),
    [invoices, sheetRows, pharmacies]
  );

  const filteredProductChips = useMemo(() => {
    const q = normFilterAr(productSearch);
    if (!q) return facets.products;
    return facets.products.filter(p => normFilterAr(p.label).includes(q));
  }, [facets.products, productSearch]);

  const handleApplyToGoogleSheet = async () => {
    setApplyingToSheet(true);
    setSheetNotice(null);
    try {
      const res = await api.applySheetFilter({
        months: filter.months,
        products: filter.products,
        areas: filter.areas,
        pharmacies: filter.pharmacies,
        status: filter.status,
        search: filter.search,
        resetStatus: filter.status === 'all'
      });
      setSheetNotice({ type: 'success', text: res.message });
      onSheetFilterApplied?.({ message: res.message });
    } catch (e: any) {
      const msg = e?.message || 'تعذر تطبيق الفلتر داخل كوكل شيت';
      setSheetNotice({ type: 'error', text: msg });
      onSheetFilterError?.(msg);
    } finally {
      setApplyingToSheet(false);
    }
  };

  const summaryTag = buildFilterSummaryTag(filter);
  const selectedProdKeys = new Set(filter.products.map(normFilterProd));
  const selectedAreaKeys = new Set(filter.areas.map(normFilterAr));
  const selectedPhKeys = new Set(filter.pharmacies.map(normFilterPh));

  return (
    <div
      className="card"
      style={{
        padding: '0.95rem 1.15rem',
        background: hasActiveFilter ? 'linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)' : '#ffffff',
        border: hasActiveFilter ? '1.5px solid #93c5fd' : '1px solid var(--gray-200)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem'
      }}
    >
      {/* ── Top Bar: Search + Status + Toggle + Apply to Sheet + Clear ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', flex: '1 1 260px' }}>
          <div style={{ position: 'relative', flex: '1 1 210px', maxWidth: 320 }}>
            <Search size={15} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)' }} />
            <input
              type="text"
              className="clay-input"
              placeholder="🔍 بحث برقم الفاتورة، الصيدلية، المنتج، المنطقة..."
              style={{ width: '100%', paddingRight: '2rem', fontSize: '0.8rem' }}
              value={filter.search}
              onChange={e => setSearchFilter(e.target.value)}
            />
          </div>

          {showStatusSelect && (
            <select
              className="clay-input"
              style={{ width: 'auto', minWidth: 145, fontSize: '0.8rem' }}
              value={filter.status}
              onChange={e => setStatusFilter(e.target.value as any)}
            >
              <option value="all">كل الحالات</option>
              <option value="pending_review">قيد المراجعة</option>
              <option value="approved">معتمدة فقط</option>
              <option value="rejected">مرفوضة</option>
            </select>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {showApplyToSheetButton && (
            <button
              type="button"
              onClick={handleApplyToGoogleSheet}
              disabled={applyingToSheet}
              className="btn-clay btn-primary btn-sm"
              style={{
                background: hasActiveFilter ? '#1d4ed8' : '#0f766e',
                borderColor: hasActiveFilter ? '#1e40af' : '#115e59',
                fontWeight: 800,
                fontSize: '0.77rem',
                display: 'flex',
                alignItems: 'center',
                gap: 5
              }}
              title="يُظهر هذا الفلتر داخل ملف كوكل شيت نفسه على ورقة الفواتير وجميع جداول Pivot Tables والتبويبات بدون حذف أي بيانات"
            >
              {applyingToSheet ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
              <span>
                {applyingToSheet
                  ? 'جارِ تطبيق الفلتر في كوكل شيت...'
                  : hasActiveFilter
                    ? '🎯 تطبيق الفلتر على كوكل شيت و Pivot Tables'
                    : '🔄 إظهار الكل في كوكل شيت و Pivot Tables'}
              </span>
            </button>
          )}

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => { resetAllFilters(); setSheetNotice(null); }}
              className="btn-clay btn-secondary btn-sm"
              style={{ fontSize: '0.76rem', fontWeight: 800, color: '#b91c1c', borderColor: '#fecaca', background: '#fef2f2' }}
            >
              <X size={13} /> مسح الفلاتر
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded(prev => !prev)}
            className="btn-clay btn-secondary btn-sm"
            style={{ fontSize: '0.76rem', fontWeight: 700 }}
          >
            <Filter size={13} />
            <span>{expanded ? 'إخفاء الفلاتر' : 'خيارات الفلترة (أشهر/منتجات/أماكن)'}</span>
            {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {hasActiveFilter && (
        <div style={{ fontSize: '0.76rem', color: '#1e40af', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span>🎯 الفلتر النشط على التطبيق وتنزيل الشيت المفلتر (Excel / PDF):</span>
          <span style={{ background: '#dbeafe', padding: '2px 8px', borderRadius: 12 }}>{summaryTag}</span>
        </div>
      )}

      {sheetNotice && (
        <div
          style={{
            fontSize: '0.77rem',
            fontWeight: 700,
            padding: '0.45rem 0.75rem',
            borderRadius: 10,
            background: sheetNotice.type === 'success' ? '#ecfdf5' : '#fef2f2',
            color: sheetNotice.type === 'success' ? '#047857' : '#b91c1c',
            border: `1px solid ${sheetNotice.type === 'success' ? '#a7f3d0' : '#fecaca'}`
          }}
        >
          {sheetNotice.text}
        </div>
      )}

      {expanded && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', paddingTop: '0.5rem', borderTop: '1px solid var(--gray-100)' }}>
          {/* 1) الأشهر */}
          {facets.months.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
              <span style={{ fontSize: '0.77rem', color: 'var(--gray-600)', fontWeight: 800, minWidth: 92 }}>
                <Calendar size={13} style={{ display: 'inline', marginLeft: 4 }} /> الأشهر:
              </span>
              <button
                type="button"
                onClick={() => setMonthsFilter([])}
                style={{
                  padding: '0.2rem 0.65rem',
                  borderRadius: 20,
                  border: `1.5px solid ${filter.months.length === 0 ? 'var(--primary)' : 'var(--gray-200)'}`,
                  background: filter.months.length === 0 ? 'var(--primary)' : 'white',
                  color: filter.months.length === 0 ? 'white' : 'var(--gray-600)',
                  fontWeight: 700,
                  fontSize: '0.76rem',
                  cursor: 'pointer'
                }}
              >
                الكل
              </button>
              {facets.months.map(({ month, label, count }) => {
                const active = filter.months.includes(month);
                return (
                  <button
                    type="button"
                    key={month}
                    onClick={() => toggleMonthFilter(month)}
                    style={{
                      padding: '0.2rem 0.65rem',
                      borderRadius: 20,
                      border: `1.5px solid ${active ? 'var(--primary)' : 'var(--gray-200)'}`,
                      background: active ? '#eff6ff' : 'white',
                      color: active ? 'var(--primary)' : 'var(--gray-600)',
                      fontWeight: active ? 800 : 600,
                      fontSize: '0.76rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    <span>{label}</span>
                    <span style={{ background: active ? 'var(--primary)' : 'var(--gray-200)', color: active ? 'white' : 'var(--gray-700)', borderRadius: 10, padding: '0 5px', fontSize: '0.68rem', fontWeight: 800 }}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 2) الأماكن / المناطق */}
          {facets.areas.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
              <span style={{ fontSize: '0.77rem', color: 'var(--gray-600)', fontWeight: 800, minWidth: 92 }}>
                <MapPin size={13} style={{ display: 'inline', marginLeft: 4 }} /> الأماكن:
              </span>
              <button
                type="button"
                onClick={() => setAreasFilter([])}
                style={{
                  padding: '0.2rem 0.65rem',
                  borderRadius: 20,
                  border: `1.5px solid ${filter.areas.length === 0 ? '#059669' : 'var(--gray-200)'}`,
                  background: filter.areas.length === 0 ? '#059669' : 'white',
                  color: filter.areas.length === 0 ? 'white' : 'var(--gray-600)',
                  fontWeight: 700,
                  fontSize: '0.76rem',
                  cursor: 'pointer'
                }}
              >
                كل الأماكن
              </button>
              {facets.areas.map(({ label, count }) => {
                const active = selectedAreaKeys.has(normFilterAr(label));
                return (
                  <button
                    type="button"
                    key={label}
                    onClick={() => toggleAreaFilter(label)}
                    style={{
                      padding: '0.2rem 0.65rem',
                      borderRadius: 20,
                      border: `1.5px solid ${active ? '#059669' : 'var(--gray-200)'}`,
                      background: active ? '#ecfdf5' : 'white',
                      color: active ? '#047857' : 'var(--gray-600)',
                      fontWeight: active ? 800 : 600,
                      fontSize: '0.76rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    <span>{label}</span>
                    {count > 0 && (
                      <span style={{ background: active ? '#059669' : 'var(--gray-200)', color: active ? 'white' : 'var(--gray-700)', borderRadius: 10, padding: '0 5px', fontSize: '0.68rem', fontWeight: 800 }}>
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* 3) أسماء المنتجات */}
          {facets.products.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
                <span style={{ fontSize: '0.77rem', color: 'var(--gray-600)', fontWeight: 800, minWidth: 92 }}>
                  <Package size={13} style={{ display: 'inline', marginLeft: 4 }} /> المنتجات:
                </span>
                <button
                  type="button"
                  onClick={() => setProductsFilter([])}
                  style={{
                    padding: '0.2rem 0.65rem',
                    borderRadius: 20,
                    border: `1.5px solid ${filter.products.length === 0 ? '#7c3aed' : 'var(--gray-200)'}`,
                    background: filter.products.length === 0 ? '#7c3aed' : 'white',
                    color: filter.products.length === 0 ? 'white' : 'var(--gray-600)',
                    fontWeight: 700,
                    fontSize: '0.76rem',
                    cursor: 'pointer'
                  }}
                >
                  كل المنتجات
                </button>
                {facets.products.length > 6 && (
                  <input
                    type="text"
                    className="clay-input"
                    placeholder="تصفية أسماء المنتجات..."
                    value={productSearch}
                    onChange={e => setProductSearch(e.target.value)}
                    style={{ width: 170, padding: '0.18rem 0.55rem', fontSize: '0.74rem', height: 28 }}
                  />
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', maxHeight: 110, overflowY: 'auto', flex: '1 1 280px' }}>
                  {filteredProductChips.map(({ label, count }) => {
                    const active = selectedProdKeys.has(normFilterProd(label));
                    return (
                      <button
                        type="button"
                        key={label}
                        onClick={() => toggleProductFilter(label)}
                        style={{
                          padding: '0.2rem 0.6rem',
                          borderRadius: 20,
                          border: `1.5px solid ${active ? '#7c3aed' : 'var(--gray-200)'}`,
                          background: active ? '#f5f3ff' : 'white',
                          color: active ? '#6d28d9' : 'var(--gray-600)',
                          fontWeight: active ? 800 : 600,
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4
                        }}
                      >
                        <span>{label}</span>
                        <span style={{ background: active ? '#7c3aed' : 'var(--gray-200)', color: active ? 'white' : 'var(--gray-700)', borderRadius: 10, padding: '0 5px', fontSize: '0.67rem', fontWeight: 800 }}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 4) الصيدليات (اختياري/قابل للتوسيع) */}
          {facets.pharmacies.length > 0 && (
            <div>
              {!showPharmaciesRow ? (
                <button
                  type="button"
                  onClick={() => setShowPharmaciesRow(true)}
                  style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <Building2 size={13} /> + فلترة بأسماء الصيدليات ({facets.pharmacies.length})
                </button>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.77rem', color: 'var(--gray-600)', fontWeight: 800, minWidth: 92 }}>
                    <Building2 size={13} style={{ display: 'inline', marginLeft: 4 }} /> الصيدليات:
                  </span>
                  <button
                    type="button"
                    onClick={() => setPharmaciesFilter([])}
                    style={{
                      padding: '0.2rem 0.65rem',
                      borderRadius: 20,
                      border: `1.5px solid ${filter.pharmacies.length === 0 ? '#d97706' : 'var(--gray-200)'}`,
                      background: filter.pharmacies.length === 0 ? '#d97706' : 'white',
                      color: filter.pharmacies.length === 0 ? 'white' : 'var(--gray-600)',
                      fontWeight: 700,
                      fontSize: '0.76rem',
                      cursor: 'pointer'
                    }}
                  >
                    كل الصيدليات
                  </button>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', maxHeight: 110, overflowY: 'auto', flex: '1 1 280px' }}>
                    {facets.pharmacies.map(({ label, count }) => {
                      const active = selectedPhKeys.has(normFilterPh(label));
                      return (
                        <button
                          type="button"
                          key={label}
                          onClick={() => togglePharmacyFilter(label)}
                          style={{
                            padding: '0.2rem 0.6rem',
                            borderRadius: 20,
                            border: `1.5px solid ${active ? '#d97706' : 'var(--gray-200)'}`,
                            background: active ? '#fffbeb' : 'white',
                            color: active ? '#b45309' : 'var(--gray-600)',
                            fontWeight: active ? 800 : 600,
                            fontSize: '0.75rem',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                        >
                          <span>{label}</span>
                          <span style={{ background: active ? '#d97706' : 'var(--gray-200)', color: active ? 'white' : 'var(--gray-700)', borderRadius: 10, padding: '0 5px', fontSize: '0.67rem', fontWeight: 800 }}>
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
