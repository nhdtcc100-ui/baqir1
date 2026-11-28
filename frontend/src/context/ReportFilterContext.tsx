import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  ReportFilterState,
  DEFAULT_REPORT_FILTER,
  hasActiveWorkbookFilter,
  toggleNumberInArray,
  toggleStringInArray
} from '../utils/monthFilter';

const STORAGE_KEY = 'pharma_global_report_filter_v1';

interface ReportFilterContextValue {
  filter: ReportFilterState;
  hasActiveFilter: boolean;
  setFilter: React.Dispatch<React.SetStateAction<ReportFilterState>>;
  toggleMonthFilter: (month: number) => void;
  setMonthsFilter: (months: number[]) => void;
  toggleProductFilter: (product: string) => void;
  setProductsFilter: (products: string[]) => void;
  toggleAreaFilter: (area: string) => void;
  setAreasFilter: (areas: string[]) => void;
  togglePharmacyFilter: (pharmacy: string) => void;
  setPharmaciesFilter: (pharmacies: string[]) => void;
  setStatusFilter: (status: ReportFilterState['status']) => void;
  setSearchFilter: (search: string) => void;
  resetAllFilters: () => void;
}

const ReportFilterContext = createContext<ReportFilterContextValue | null>(null);

export const ReportFilterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [filter, setFilter] = useState<ReportFilterState>(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          months: Array.isArray(parsed.months) ? parsed.months.map(Number).filter((n: number) => n >= 1 && n <= 12) : [],
          products: Array.isArray(parsed.products) ? parsed.products.map(String) : [],
          areas: Array.isArray(parsed.areas) ? parsed.areas.map(String) : [],
          pharmacies: Array.isArray(parsed.pharmacies) ? parsed.pharmacies.map(String) : [],
          status: ['all', 'pending_review', 'approved', 'rejected'].includes(parsed.status) ? parsed.status : 'all',
          search: typeof parsed.search === 'string' ? parsed.search : ''
        };
      }
    } catch { /* ignore */ }
    return DEFAULT_REPORT_FILTER;
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(filter));
    } catch { /* ignore */ }
  }, [filter]);

  const toggleMonthFilter = useCallback((month: number) => {
    setFilter(prev => ({ ...prev, months: toggleNumberInArray(prev.months, month) }));
  }, []);

  const setMonthsFilter = useCallback((months: number[]) => {
    setFilter(prev => ({ ...prev, months: [...months].sort((a, b) => a - b) }));
  }, []);

  const toggleProductFilter = useCallback((product: string) => {
    setFilter(prev => ({ ...prev, products: toggleStringInArray(prev.products, product, 'prod') }));
  }, []);

  const setProductsFilter = useCallback((products: string[]) => {
    setFilter(prev => ({ ...prev, products }));
  }, []);

  const toggleAreaFilter = useCallback((area: string) => {
    setFilter(prev => ({ ...prev, areas: toggleStringInArray(prev.areas, area, 'ar') }));
  }, []);

  const setAreasFilter = useCallback((areas: string[]) => {
    setFilter(prev => ({ ...prev, areas }));
  }, []);

  const togglePharmacyFilter = useCallback((pharmacy: string) => {
    setFilter(prev => ({ ...prev, pharmacies: toggleStringInArray(prev.pharmacies, pharmacy, 'ph') }));
  }, []);

  const setPharmaciesFilter = useCallback((pharmacies: string[]) => {
    setFilter(prev => ({ ...prev, pharmacies }));
  }, []);

  const setStatusFilter = useCallback((status: ReportFilterState['status']) => {
    setFilter(prev => ({ ...prev, status }));
  }, []);

  const setSearchFilter = useCallback((search: string) => {
    setFilter(prev => ({ ...prev, search }));
  }, []);

  const resetAllFilters = useCallback(() => {
    setFilter(DEFAULT_REPORT_FILTER);
  }, []);

  const hasActiveFilter = hasActiveWorkbookFilter(filter);

  return (
    <ReportFilterContext.Provider
      value={{
        filter,
        hasActiveFilter,
        setFilter,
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
      }}
    >
      {children}
    </ReportFilterContext.Provider>
  );
};

export function useReportFilter(): ReportFilterContextValue {
  const ctx = useContext(ReportFilterContext);
  if (!ctx) {
    throw new Error('useReportFilter must be used within ReportFilterProvider');
  }
  return ctx;
}

export function useReportFilterOptional(): ReportFilterContextValue | null {
  return useContext(ReportFilterContext);
}
