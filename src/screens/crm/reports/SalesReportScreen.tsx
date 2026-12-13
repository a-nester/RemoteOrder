import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Alert,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useAuthStore } from '../../../store/auth.store';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { apiClient, getErrorMessage } from '../../../services/api.client';
import {
  ReportsService,
  SalesByClient,
  SalesByClientDetail,
  SalesByProduct,
} from '../../../services/reports.service';
import { CounterpartyService } from '../../../services/counterparty.service';
import { ProductsService } from '../../../services/products.service';
import { OrganizationService } from '../../../services/organization.service';
import { Counterparty, CounterpartyGroup } from '../../../types/counterparty';
import { Product } from '../../../types/product';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { EmptyState, LoadingState } from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';

interface SaleItem {
  id: string;
  number: string;
  date: string;
  counterpartyId?: string;
  counterpartyName?: string;
  warehouseName: string;
  amount: number;
  cleanCost: number;
  costWithVat: number;
  currency: string;
  status: string;
  profit: number;
  salesType?: string;
}

type TabType = 'general' | 'byClient' | 'byProduct' | 'chart';
type GroupMode = 'none' | 'group' | 'group_from_list';
type ChartPeriod = 'day' | 'week' | 'month' | 'year';
type ChartType = 'bar' | 'line' | 'area';
type SalesDatePreset = 'today' | 'week' | 'month' | 'quarter' | 'year' | '';

interface PeriodBucket {
  key: string;
  label: string;
  amount: number;
  profit: number;
  count: number;
}

const SALES_TYPES = ['Готівковий', 'р/р ФОП', 'з ПДВ'];
const PREFS_STORAGE_KEY = 'sales_report_prefs_v1';

function formatLocalDate(d: Date | string): string {
  const dt = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(dt.getTime())) return '';
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getSalesPresetDateRange(preset: SalesDatePreset): { start: string; end: string } | null {
  const now = new Date();
  if (preset === 'today') {
    const t = formatLocalDate(now);
    return { start: t, end: t };
  }
  if (preset === 'week') {
    const dow = now.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return { start: formatLocalDate(monday), end: formatLocalDate(sunday) };
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start: formatLocalDate(start), end: formatLocalDate(end) };
  }
  if (preset === 'quarter') {
    const q = Math.floor(now.getMonth() / 3);
    const start = new Date(now.getFullYear(), q * 3, 1);
    const end = new Date(now.getFullYear(), (q + 1) * 3, 0);
    return { start: formatLocalDate(start), end: formatLocalDate(end) };
  }
  if (preset === 'year') {
    const start = new Date(now.getFullYear(), 0, 1);
    const end = new Date(now.getFullYear(), 11, 31);
    return { start: formatLocalDate(start), end: formatLocalDate(end) };
  }
  return null;
}

function checkMatchingPreset(start: string, end: string): SalesDatePreset {
  const presets: SalesDatePreset[] = ['today', 'week', 'month', 'quarter', 'year'];
  for (const p of presets) {
    const r = getSalesPresetDateRange(p);
    if (r && r.start === start && r.end === end) return p;
  }
  return '';
}

function aggregateSalesByPeriod(sales: SaleItem[], period: ChartPeriod): PeriodBucket[] {
  const map = new Map<string, PeriodBucket>();
  const monthNames = [
    'Січ', 'Лют', 'Бер', 'Квіт', 'Трав', 'Черв',
    'Лип', 'Серп', 'Вер', 'Жовт', 'Лист', 'Груд',
  ];

  sales.forEach((s) => {
    const d = new Date(s.date);
    if (Number.isNaN(d.getTime())) return;

    let key = '';
    let label = '';
    if (period === 'day') {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      key = `${y}-${m}-${day}`;
      label = `${day}.${m}`;
    } else if (period === 'week') {
      const copy = new Date(d.getTime());
      const dow = copy.getDay();
      const diff = copy.getDate() - dow + (dow === 0 ? -6 : 1);
      const mon = new Date(copy.setDate(diff));
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      key = formatLocalDate(mon);
      label = `${String(mon.getDate()).padStart(2, '0')}.${String(mon.getMonth() + 1).padStart(2, '0')}-${String(sun.getDate()).padStart(2, '0')}.${String(sun.getMonth() + 1).padStart(2, '0')}`;
    } else if (period === 'month') {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      key = `${y}-${m}`;
      label = `${monthNames[d.getMonth()]} ${String(y).slice(2)}`;
    } else {
      const y = d.getFullYear();
      key = `${y}`;
      label = `${y} р.`;
    }

    if (!map.has(key)) {
      map.set(key, { key, label, amount: 0, profit: 0, count: 0 });
    }
    const b = map.get(key)!;
    b.amount += Number(s.amount || 0);
    b.profit += Number(s.profit || 0);
    b.count += 1;
  });

  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
}

function groupArrayBySalesType<T extends { salesType?: string }>(
  items: T[]
): Array<{ salesType: string; items: T[] }> {
  const map = new Map<string, T[]>();
  items.forEach((item) => {
    const st = item.salesType && item.salesType !== '-' ? item.salesType : 'Не визначено';
    if (!map.has(st)) map.set(st, []);
    map.get(st)!.push(item);
  });

  const order = ['Готівковий', 'р/р ФОП', 'з ПДВ', 'Не визначено'];
  const keys = Array.from(map.keys()).sort((a, b) => {
    const idxA = order.indexOf(a);
    const idxB = order.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });

  return keys.map((salesType) => ({ salesType, items: map.get(salesType)! }));
}

function getSalesTypeBadgeStyle(salesType?: string) {
  if (salesType === 'з ПДВ') return { bg: '#F3E8FF', color: '#6B21A8' };
  if (salesType === 'Готівковий') return { bg: '#DCFCE7', color: '#166534' };
  if (salesType === 'р/р ФОП') return { bg: '#DBEAFE', color: '#1E40AF' };
  return { bg: '#F3F4F6', color: '#374151' };
}

const fmtNum = (val: any) =>
  Number(val || 0).toLocaleString('uk-UA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const fmtShortDateTime = (d: string) => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function SalesReportScreen() {
  const { colors, isDark } = useTheme();
  const { user, setPreferences } = useAuthStore();
  const nav = useCrmNav();

  const defaultRange = useMemo(() => getSalesPresetDateRange('month')!, []);

  const [prefsReady, setPrefsReady] = useState(false);
  const [vatCoeff, setVatCoeff] = useState<number>(1.0);
  const [filtersOpen, setFiltersOpen] = useState(true);

  const [activeTab, setActiveTab] = useState<TabType>('general');
  const [datePreset, setDatePreset] = useState<SalesDatePreset>('month');
  const [dateFrom, setDateFrom] = useState<string>(defaultRange.start);
  const [dateTo, setDateTo] = useState<string>(defaultRange.end);

  const [groupMode, setGroupMode] = useState<GroupMode>('none');
  const [counterparty, setCounterparty] = useState<string>('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [selectedCounterpartyIds, setSelectedCounterpartyIds] = useState<string[]>([]);

  const [productFilter, setProductFilter] = useState<string>('');
  const [selectedProductCategories, setSelectedProductCategories] = useState<string[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);

  const [selectedSalesTypes, setSelectedSalesTypes] = useState<string[]>([]);
  const [groupBySalesType, setGroupBySalesType] = useState<boolean>(false);
  const [includeReturns, setIncludeReturns] = useState<boolean>(false);

  // Chart state
  const [chartType, setChartType] = useState<ChartType>('bar');
  const [chartPeriod, setChartPeriod] = useState<ChartPeriod>('day');
  const [showSales, setShowSales] = useState<boolean>(true);
  const [showProfit, setShowProfit] = useState<boolean>(true);
  const [selectedBucket, setSelectedBucket] = useState<PeriodBucket | null>(null);

  // Reference lists
  const [groupsList, setGroupsList] = useState<CounterpartyGroup[]>([]);
  const [counterpartiesList, setCounterpartiesList] = useState<Counterparty[]>([]);
  const [productsList, setProductsList] = useState<Product[]>([]);
  const [productCategoriesList, setProductCategoriesList] = useState<{ id: string; name: string }[]>([]);

  // Data
  const [sales, setSales] = useState<SaleItem[]>([]);
  const [salesByClient, setSalesByClient] = useState<SalesByClient[]>([]);
  const [salesByProduct, setSalesByProduct] = useState<SalesByProduct[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Drill-down for ByClient
  const [expandedClients, setExpandedClients] = useState<Record<string, boolean>>({});
  const [clientDetails, setClientDetails] = useState<Record<string, SalesByClientDetail[]>>({});
  const [loadingDetails, setLoadingDetails] = useState<Record<string, boolean>>({});

  // Picker modals
  const [pickerModal, setPickerModal] = useState<
    'groupMode' | 'cpGroups' | 'cpList' | 'prodCats' | 'prodList' | 'salesTypes' | null
  >(null);

  // Load saved preferences (user.preferences + AsyncStorage)
  useEffect(() => {
    const hydratePrefs = async () => {
      try {
        const localRaw = await AsyncStorage.getItem(PREFS_STORAGE_KEY);
        const local = localRaw ? JSON.parse(localRaw) : {};
        const p = { ...local, ...(user?.preferences || {}) };

        if (p.salesActiveTab) setActiveTab(p.salesActiveTab);
        const savedPreset = (p.salesDatePreset ?? 'month') as SalesDatePreset;
        setDatePreset(savedPreset);
        if (savedPreset) {
          const r = getSalesPresetDateRange(savedPreset);
          if (r) {
            setDateFrom(r.start);
            setDateTo(r.end);
          }
        } else {
          if (p.salesDateFrom) setDateFrom(p.salesDateFrom);
          if (p.salesDateTo) setDateTo(p.salesDateTo);
        }
        if (p.salesGroupMode) setGroupMode(p.salesGroupMode);
        if (p.salesCounterparty !== undefined) setCounterparty(p.salesCounterparty || '');
        if (Array.isArray(p.salesSelectedGroupIds)) setSelectedGroupIds(p.salesSelectedGroupIds);
        if (Array.isArray(p.salesSelectedCounterpartyIds))
          setSelectedCounterpartyIds(p.salesSelectedCounterpartyIds);
        if (p.salesProduct !== undefined) setProductFilter(p.salesProduct || '');
        if (Array.isArray(p.salesSelectedProductCategories))
          setSelectedProductCategories(p.salesSelectedProductCategories);
        if (Array.isArray(p.salesSelectedProductIds))
          setSelectedProductIds(p.salesSelectedProductIds);
        if (Array.isArray(p.salesSelectedSalesTypes)) {
          setSelectedSalesTypes(p.salesSelectedSalesTypes);
        } else if (p.salesSalesType) {
          setSelectedSalesTypes(String(p.salesSalesType).split(',').filter(Boolean));
        }
        if (p.salesGroupBySalesType !== undefined) setGroupBySalesType(!!p.salesGroupBySalesType);
        if (p.salesIncludeReturns !== undefined) setIncludeReturns(!!p.salesIncludeReturns);
        if (p.salesChartType) setChartType(p.salesChartType);
        if (p.salesChartPeriod) setChartPeriod(p.salesChartPeriod);
        if (p.salesShowSales !== undefined) setShowSales(!!p.salesShowSales);
        if (p.salesShowProfit !== undefined) setShowProfit(!!p.salesShowProfit);
      } catch {
        // ignore storage errors
      } finally {
        setPrefsReady(true);
      }
    };
    hydratePrefs();
  }, []);

  // Load reference data (groups, counterparties, products, organizations/vatCoeff)
  useEffect(() => {
    Promise.all([
      CounterpartyService.getGroups().catch(() => []),
      CounterpartyService.getAll().catch(() => []),
      ProductsService.fetchProducts().catch(() => ({ products: [] })),
      OrganizationService.getAllOrganizations().catch(() => []),
    ]).then(([groupsData, cpData, prodsData, orgsData]) => {
      setGroupsList(groupsData || []);
      setCounterpartiesList(cpData || []);
      const prods = prodsData?.products || [];
      setProductsList(prods);

      const catSet = new Set<string>();
      let hasEmpty = false;
      prods.forEach((pr) => {
        const c = pr.category ? pr.category.trim() : '';
        if (c) catSet.add(c);
        else hasEmpty = true;
      });
      const cats = Array.from(catSet)
        .sort((a, b) => a.localeCompare(b))
        .map((c) => ({ id: c, name: c }));
      if (hasEmpty) cats.push({ id: 'Без категорії', name: 'Без категорії' });
      setProductCategoriesList(cats);

      const orgList = Array.isArray(orgsData) ? orgsData : [];
      const vatOrg = orgList.find(
        (o) => Array.isArray(o.salesTypes) && o.salesTypes.includes('з ПДВ')
      );
      const targetOrg = vatOrg || orgList[0];
      if (targetOrg?.vatCostCoefficient) {
        setVatCoeff(Number(targetOrg.vatCostCoefficient));
      }
    });
  }, []);

  const saveAllPreferences = useCallback(
    (overrides?: Record<string, any>) => {
      const prefs = {
        ...(user?.preferences || {}),
        salesActiveTab: activeTab,
        salesDatePreset: datePreset,
        salesDateFrom: dateFrom,
        salesDateTo: dateTo,
        salesCounterparty: counterparty,
        salesGroupMode: groupMode,
        salesSelectedGroupIds: selectedGroupIds,
        salesSelectedCounterpartyIds: selectedCounterpartyIds,
        salesProduct: productFilter,
        salesSelectedProductCategories: selectedProductCategories,
        salesSelectedProductIds: selectedProductIds,
        salesGroupBySalesType: groupBySalesType,
        salesIncludeReturns: includeReturns,
        salesSelectedSalesTypes: selectedSalesTypes,
        salesSalesType: selectedSalesTypes.join(','),
        salesChartType: chartType,
        salesChartPeriod: chartPeriod,
        salesShowSales: showSales,
        salesShowProfit: showProfit,
        ...(overrides || {}),
      };
      AsyncStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs)).catch(() => {});
      if (user) {
        setPreferences(prefs);
        apiClient.put('/admin/users/me/preferences', { preferences: prefs }).catch(() => {});
      }
    },
    [
      user,
      activeTab,
      datePreset,
      dateFrom,
      dateTo,
      counterparty,
      groupMode,
      selectedGroupIds,
      selectedCounterpartyIds,
      productFilter,
      selectedProductCategories,
      selectedProductIds,
      groupBySalesType,
      includeReturns,
      selectedSalesTypes,
      chartType,
      chartPeriod,
      showSales,
      showProfit,
      setPreferences,
    ]
  );

  const buildFilterParams = useCallback(
    (overrideFrom?: string, overrideTo?: string) => {
      const effectiveFrom = typeof overrideFrom === 'string' ? overrideFrom : dateFrom;
      const effectiveTo = typeof overrideTo === 'string' ? overrideTo : dateTo;

      let filterCounterparty: string | undefined;
      let filterGroupIds: string | undefined;
      let filterCounterpartyIds: string | undefined;

      if (groupMode === 'none') {
        filterCounterparty = counterparty.trim() || undefined;
      } else if (groupMode === 'group') {
        if (selectedGroupIds.length > 0) filterGroupIds = selectedGroupIds.join(',');
      } else if (groupMode === 'group_from_list') {
        if (selectedCounterpartyIds.length > 0)
          filterCounterpartyIds = selectedCounterpartyIds.join(',');
      }

      let filterProduct: string | undefined;
      let filterProductCategories: string | undefined;
      let filterProductIds: string | undefined;

      if (groupMode === 'none') {
        filterProduct = productFilter.trim() || undefined;
      } else if (groupMode === 'group') {
        if (selectedProductCategories.length > 0)
          filterProductCategories = selectedProductCategories.join(',');
      } else if (groupMode === 'group_from_list') {
        if (selectedProductIds.length > 0) filterProductIds = selectedProductIds.join(',');
      }

      return {
        dateFrom: effectiveFrom || undefined,
        dateTo: effectiveTo || undefined,
        counterparty: filterCounterparty,
        salesType: selectedSalesTypes.length > 0 ? selectedSalesTypes.join(',') : undefined,
        groupBySalesType,
        includeReturns,
        groupIds: filterGroupIds,
        counterpartyIds: filterCounterpartyIds,
        product: filterProduct,
        productCategories: filterProductCategories,
        productIds: filterProductIds,
      };
    },
    [
      dateFrom,
      dateTo,
      groupMode,
      counterparty,
      selectedGroupIds,
      selectedCounterpartyIds,
      productFilter,
      selectedProductCategories,
      selectedProductIds,
      selectedSalesTypes,
      groupBySalesType,
      includeReturns,
    ]
  );

  const fetchSales = useCallback(
    async (overrideFrom?: string, overrideTo?: string) => {
      setLoading(true);
      setError(null);
      setExpandedClients({});
      setClientDetails({});
      setSelectedBucket(null);

      const params = buildFilterParams(overrideFrom, overrideTo);
      saveAllPreferences({
        salesDateFrom: params.dateFrom || '',
        salesDateTo: params.dateTo || '',
      });

      try {
        if (activeTab === 'general' || activeTab === 'chart') {
          const raw = await ReportsService.getSalesGeneral(params);
          const mapped: SaleItem[] = (raw || []).map((r: any) => ({
            id: String(r.id),
            number: r.number || '',
            date: r.date,
            counterpartyId: r.counterpartyId,
            counterpartyName: r.counterpartyName ?? '',
            warehouseName: r.warehouseName ?? '',
            amount: Number(r.amount || 0),
            cleanCost: Number(r.cleanCost || 0),
            costWithVat: Number(r.costWithVat || 0),
            currency: r.currency || 'UAH',
            status: r.status,
            profit: Number(r.profit || 0),
            salesType: r.salesType || '-',
          }));

          if (groupBySalesType) {
            mapped.sort((a, b) => {
              const stA = a.salesType || '';
              const stB = b.salesType || '';
              if (stA !== stB) {
                if (!stA) return 1;
                if (!stB) return -1;
                return stA.localeCompare(stB);
              }
              return new Date(b.date).getTime() - new Date(a.date).getTime();
            });
          }
          setSales(mapped);
        } else if (activeTab === 'byClient') {
          const data = await ReportsService.getSalesByClient(params);
          setSalesByClient(data || []);
        } else if (activeTab === 'byProduct') {
          const data = await ReportsService.getSalesByProduct(params);
          setSalesByProduct(data || []);
        }
      } catch (err) {
        setError(getErrorMessage(err, 'Не вдалося завантажити звіт по продажам'));
      } finally {
        setLoading(false);
      }
    },
    [activeTab, groupBySalesType, buildFilterParams, saveAllPreferences]
  );

  useEffect(() => {
    if (!prefsReady) return;
    fetchSales();
  }, [prefsReady, activeTab, groupBySalesType, includeReturns, selectedSalesTypes]);

  const handleApplyPreset = (preset: SalesDatePreset) => {
    const r = getSalesPresetDateRange(preset);
    if (!r) return;
    setDatePreset(preset);
    setDateFrom(r.start);
    setDateTo(r.end);
    saveAllPreferences({ salesDatePreset: preset, salesDateFrom: r.start, salesDateTo: r.end });
    fetchSales(r.start, r.end);
  };

  const handleDateFromChange = (val: string) => {
    setDateFrom(val);
    const m = checkMatchingPreset(val, dateTo);
    setDatePreset(m);
  };

  const handleDateToChange = (val: string) => {
    setDateTo(val);
    const m = checkMatchingPreset(dateFrom, val);
    setDatePreset(m);
  };

  const handleTabChange = (t: TabType) => {
    setActiveTab(t);
    saveAllPreferences({ salesActiveTab: t });
  };

  const toggleClientDetails = async (row: SalesByClient) => {
    const key = `${row.clientId}_${row.salesType || ''}`;
    const isExp = !!expandedClients[key];
    setExpandedClients((prev) => ({ ...prev, [key]: !isExp }));

    if (!isExp && !clientDetails[key]) {
      setLoadingDetails((prev) => ({ ...prev, [key]: true }));
      try {
        const p = buildFilterParams();
        const details = await ReportsService.getSalesByClientDetails(row.clientId, {
          dateFrom: p.dateFrom,
          dateTo: p.dateTo,
          salesType: row.salesType || p.salesType,
          product: p.product,
          productCategories: p.productCategories,
          productIds: p.productIds,
        });
        setClientDetails((prev) => ({ ...prev, [key]: details || [] }));
      } catch (err) {
        Alert.alert('Помилка', getErrorMessage(err));
      } finally {
        setLoadingDetails((prev) => ({ ...prev, [key]: false }));
      }
    }
  };

  // Cost calculation helpers identical to Web
  const getClientCosts = (row: SalesByClient) => {
    const isVat = row.salesType === 'з ПДВ';
    const costWithVat =
      row.totalCostWithVat !== undefined
        ? Number(row.totalCostWithVat)
        : Number(row.totalAmount) - Number(row.totalProfit);
    const cleanCost =
      row.totalCleanCost !== undefined
        ? Number(row.totalCleanCost)
        : isVat && vatCoeff > 1
        ? costWithVat / vatCoeff
        : costWithVat;
    return { cleanCost, costWithVat };
  };

  const getProductCosts = (row: SalesByProduct) => {
    const isVat = row.salesType === 'з ПДВ';
    const costWithVat =
      row.totalCostWithVat !== undefined
        ? Number(row.totalCostWithVat)
        : Number(row.totalPurchaseCost);
    const cleanCost =
      row.totalCleanCost !== undefined
        ? Number(row.totalCleanCost)
        : isVat && vatCoeff > 1
        ? costWithVat / vatCoeff
        : costWithVat;
    return { cleanCost, costWithVat };
  };

  // Chart derived buckets
  const chartBuckets = useMemo(
    () => aggregateSalesByPeriod(sales, chartPeriod),
    [sales, chartPeriod]
  );

  const chartStats = useMemo(() => {
    const totalSales = chartBuckets.reduce((s, b) => s + b.amount, 0);
    const totalProfit = chartBuckets.reduce((s, b) => s + b.profit, 0);
    const totalDocs = chartBuckets.reduce((s, b) => s + b.count, 0);
    const avgCheck = totalDocs > 0 ? totalSales / totalDocs : 0;
    let maxVal = 0;
    chartBuckets.forEach((b) => {
      if (showSales && b.amount > maxVal) maxVal = b.amount;
      if (showProfit && b.profit > maxVal) maxVal = b.profit;
    });
    return { totalSales, totalProfit, totalDocs, avgCheck, maxVal: maxVal > 0 ? maxVal * 1.15 : 100 };
  }, [chartBuckets, showSales, showProfit]);

  const activeFiltersCount = useMemo(() => {
    let c = 0;
    if (groupMode === 'none') {
      if (counterparty.trim()) c++;
      if (productFilter.trim()) c++;
    } else if (groupMode === 'group') {
      if (selectedGroupIds.length) c++;
      if (selectedProductCategories.length) c++;
    } else {
      if (selectedCounterpartyIds.length) c++;
      if (selectedProductIds.length) c++;
    }
    if (selectedSalesTypes.length) c++;
    if (groupBySalesType) c++;
    if (includeReturns) c++;
    return c;
  }, [
    groupMode,
    counterparty,
    productFilter,
    selectedGroupIds,
    selectedProductCategories,
    selectedCounterpartyIds,
    selectedProductIds,
    selectedSalesTypes,
    groupBySalesType,
    includeReturns,
  ]);

  const groupModeLabel =
    groupMode === 'none'
      ? 'Без групування'
      : groupMode === 'group'
      ? 'Група'
      : 'Група із списку';

  const renderSalesTypeBadge = (st?: string) => {
    const s = getSalesTypeBadgeStyle(st);
    return (
      <View style={[styles.stBadge, { backgroundColor: s.bg }]}>
        <Text style={[styles.stBadgeText, { color: s.color }]}>{st || 'Готівковий'}</Text>
      </View>
    );
  };

  const renderGroupHeader = (salesType: string, countLabel: string) => (
    <View
      style={[
        styles.groupHeader,
        { backgroundColor: isDark ? '#1E3A8A44' : '#EFF6FF', borderColor: isDark ? '#1E40AF' : '#BFDBFE' },
      ]}
    >
      <Text style={[styles.groupHeaderText, { color: isDark ? '#BFDBFE' : '#1E3A8A' }]}>
        📌 Вид продажу:
      </Text>
      {renderSalesTypeBadge(salesType)}
      <Text style={styles.groupHeaderCount}>({countLabel})</Text>
    </View>
  );

  const renderTotalsCard = (
    title: string,
    stats: {
      docsOrQtyLabel?: string;
      docsOrQtyValue?: string;
      amount: number;
      cleanCost: number;
      costWithVat: number;
      profit: number;
      marginLabel?: string;
      marginValue?: string;
    },
    isGrand = false
  ) => (
    <View
      style={[
        styles.totalsCard,
        {
          backgroundColor: isGrand
            ? isDark
              ? '#1F2937'
              : '#EEF2FF'
            : isDark
            ? '#374151'
            : '#F3F4F6',
          borderColor: isGrand ? colors.primary : colors.border,
        },
      ]}
    >
      <Text style={[styles.totalsTitle, { color: isGrand ? colors.primary : colors.text }]}>
        {title}
      </Text>
      <View style={styles.metricsGrid4}>
        <View style={styles.metricCell}>
          <Text style={styles.mLabel}>Сума</Text>
          <Text style={[styles.mValBold, { color: colors.text }]}>{fmtNum(stats.amount)} ₴</Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.mLabel}>Прибуток</Text>
          <Text style={[styles.mValBold, { color: '#059669' }]}>{fmtNum(stats.profit)} ₴</Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.mLabel}>Чиста собів.</Text>
          <Text style={[styles.mVal, { color: colors.text }]}>{fmtNum(stats.cleanCost)} ₴</Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.mLabel}>Собів. з ПДВ</Text>
          <Text style={[styles.mVal, { color: colors.text }]}>{fmtNum(stats.costWithVat)} ₴</Text>
        </View>
        {stats.docsOrQtyLabel && (
          <View style={styles.metricCell}>
            <Text style={styles.mLabel}>{stats.docsOrQtyLabel}</Text>
            <Text style={[styles.mVal, { color: colors.text }]}>{stats.docsOrQtyValue}</Text>
          </View>
        )}
        {stats.marginLabel && (
          <View style={styles.metricCell}>
            <Text style={styles.mLabel}>{stats.marginLabel}</Text>
            <Text style={[styles.mValBold, { color: colors.primary }]}>{stats.marginValue}</Text>
          </View>
        )}
      </View>
    </View>
  );

  // Render General Tab Row
  const renderGeneralRow = (row: SaleItem, index: number) => (
    <TouchableOpacity
      key={`${row.id}-${index}`}
      activeOpacity={0.75}
      onPress={() => {
        if (row.id) nav.push({ name: 'RealizationDetails', id: row.id });
      }}
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <View style={styles.rowBetween}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
          <Text style={styles.rowIdx}>{index + 1}.</Text>
          <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
            №{row.number} — {row.counterpartyName || 'Невідомий'}
          </Text>
        </View>
        <View
          style={[
            styles.stBadge,
            { backgroundColor: row.status === 'POSTED' ? '#DCFCE7' : '#FEF3C7' },
          ]}
        >
          <Text
            style={[
              styles.stBadgeText,
              { color: row.status === 'POSTED' ? '#166534' : '#92400E' },
            ]}
          >
            {row.status === 'POSTED' ? 'Проведено' : 'Збережено'}
          </Text>
        </View>
      </View>

      <View style={[styles.rowBetween, { marginTop: 4 }]}>
        <Text style={styles.metaText}>
          {fmtShortDateTime(row.date)} • {row.warehouseName || '—'}
        </Text>
        {renderSalesTypeBadge(row.salesType)}
      </View>

      <View style={[styles.metricsGrid4, { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
        <View style={styles.metricCell}>
          <Text style={styles.mLabel}>Сума</Text>
          <Text style={[styles.mValBold, { color: colors.text }]}>{fmtNum(row.amount)} ₴</Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.mLabel}>Прибуток</Text>
          <Text style={[styles.mValBold, { color: '#059669' }]}>{fmtNum(row.profit)} ₴</Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.mLabel}>Чиста собів.</Text>
          <Text style={[styles.mVal, { color: colors.text }]}>{fmtNum(row.cleanCost)} ₴</Text>
        </View>
        <View style={styles.metricCell}>
          <Text style={styles.mLabel}>Собів. з ПДВ</Text>
          <Text style={[styles.mVal, { color: colors.text }]}>{fmtNum(row.costWithVat)} ₴</Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  // Render ByClient Row
  const renderClientRow = (row: SalesByClient, index: number) => {
    const key = `${row.clientId}_${row.salesType || ''}`;
    const isExp = !!expandedClients[key];
    const details = clientDetails[key];
    const isDetLoading = !!loadingDetails[key];
    const { cleanCost, costWithVat } = getClientCosts(row);
    const totalAmt = Number(row.totalAmount || 0);
    const totalProf = Number(row.totalProfit || 0);
    const rent = totalAmt !== 0 ? `${((totalProf / totalAmt) * 100).toFixed(2)} %` : '-';

    return (
      <View
        key={key}
        style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      >
        <TouchableOpacity activeOpacity={0.75} onPress={() => toggleClientDetails(row)}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons
                name={isExp ? 'chevron-down' : 'chevron-forward'}
                size={16}
                color="#6B7280"
              />
              <Text style={styles.rowIdx}>{index + 1}.</Text>
              <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>
                {row.clientName || 'Невідомий'}
              </Text>
            </View>
            {groupBySalesType && renderSalesTypeBadge(row.salesType || 'Готівковий')}
          </View>

          <Text style={[styles.metaText, { marginTop: 3, marginLeft: 22 }]}>
            К-сть документів: {row.documentsCount} • Рентабельність: {rent}
          </Text>

          <View style={[styles.metricsGrid4, { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
            <View style={styles.metricCell}>
              <Text style={styles.mLabel}>Сума</Text>
              <Text style={[styles.mValBold, { color: colors.text }]}>{fmtNum(totalAmt)} ₴</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.mLabel}>Прибуток</Text>
              <Text style={[styles.mValBold, { color: '#059669' }]}>{fmtNum(totalProf)} ₴</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.mLabel}>Чиста собів.</Text>
              <Text style={[styles.mVal, { color: colors.text }]}>{fmtNum(cleanCost)} ₴</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.mLabel}>Собів. з ПДВ</Text>
              <Text style={[styles.mVal, { color: colors.text }]}>{fmtNum(costWithVat)} ₴</Text>
            </View>
          </View>
        </TouchableOpacity>

        {isExp && (
          <View
            style={[
              styles.drillDownBox,
              {
                backgroundColor: isDark ? '#111827' : '#F9FAFB',
                borderTopColor: colors.border,
              },
            ]}
          >
            {isDetLoading ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 }}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.metaText}>Завантаження деталей...</Text>
              </View>
            ) : details && details.length > 0 ? (
              details.map((d, i) => {
                const dIsVat = row.salesType === 'з ПДВ';
                const dCostWithVat =
                  d.costWithVat !== undefined
                    ? Number(d.costWithVat)
                    : Number(d.amount) - Number(d.profit);
                const dCleanCost =
                  d.cleanCost !== undefined
                    ? Number(d.cleanCost)
                    : dIsVat && vatCoeff > 1
                    ? dCostWithVat / vatCoeff
                    : dCostWithVat;
                return (
                  <View
                    key={i}
                    style={[styles.detailItem, { borderBottomColor: colors.border }]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={[styles.detailProdName, { color: colors.text }]} numberOfLines={2}>
                        {d.productName || 'Невідомий товар'}
                      </Text>
                      <Text style={styles.metaText}>
                        {Number(d.quantity).toFixed(2)} {d.unit}
                      </Text>
                    </View>
                    <View style={[styles.metricsGrid4, { marginTop: 4 }]}>
                      <View style={styles.metricCell}>
                        <Text style={styles.mLabel}>Сума</Text>
                        <Text style={[styles.mValSm, { color: colors.text }]}>{fmtNum(d.amount)}</Text>
                      </View>
                      <View style={styles.metricCell}>
                        <Text style={styles.mLabel}>Чиста</Text>
                        <Text style={[styles.mValSm, { color: colors.text }]}>{fmtNum(dCleanCost)}</Text>
                      </View>
                      <View style={styles.metricCell}>
                        <Text style={styles.mLabel}>З ПДВ</Text>
                        <Text style={[styles.mValSm, { color: colors.text }]}>{fmtNum(dCostWithVat)}</Text>
                      </View>
                      <View style={styles.metricCell}>
                        <Text style={styles.mLabel}>Прибуток</Text>
                        <Text style={[styles.mValSm, { color: '#059669', fontWeight: '700' }]}>
                          {fmtNum(d.profit)}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })
            ) : (
              <Text style={[styles.metaText, { textAlign: 'center', padding: 8 }]}>
                Немає товарів
              </Text>
            )}
          </View>
        )}
      </View>
    );
  };

  // Render ByProduct Row
  const renderProductRow = (row: SalesByProduct, index: number) => {
    const qty = Number(row.totalQuantity || 0);
    const amt = Number(row.totalAmount || 0);
    const prof = Number(row.totalProfit || 0);
    const avgPrice = qty !== 0 ? (amt / qty).toFixed(2) : '0.00';
    const margin = amt !== 0 ? ((prof / amt) * 100).toFixed(2) : '0.00';
    const { cleanCost, costWithVat } = getProductCosts(row);

    return (
      <View
        key={`${row.productId}_${row.salesType || ''}_${index}`}
        style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
      >
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            <Text style={styles.rowIdx}>{index + 1}.</Text>
            <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>
              {row.productName}
            </Text>
          </View>
          {groupBySalesType && renderSalesTypeBadge(row.salesType)}
        </View>

        <View style={[styles.rowBetween, { marginTop: 4 }]}>
          <View style={[styles.stBadge, { backgroundColor: '#EFF6FF' }]}>
            <Text style={[styles.stBadgeText, { color: '#1D4ED8' }]}>
              {row.productCategory || 'Без категорії'}
            </Text>
          </View>
          <Text style={styles.metaText}>
            К-сть: <Text style={{ fontWeight: '700', color: colors.text }}>{fmtNum(qty)}</Text> •{' '}
            {avgPrice} ₴/од
          </Text>
        </View>

        <View style={[styles.metricsGrid4, { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
          <View style={styles.metricCell}>
            <Text style={styles.mLabel}>Сума</Text>
            <Text style={[styles.mValBold, { color: colors.text }]}>{fmtNum(amt)} ₴</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={styles.mLabel}>Прибуток ({margin}%)</Text>
            <Text style={[styles.mValBold, { color: '#059669' }]}>{fmtNum(prof)} ₴</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={styles.mLabel}>Чиста собів.</Text>
            <Text style={[styles.mVal, { color: colors.text }]}>{fmtNum(cleanCost)} ₴</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={styles.mLabel}>Собів. з ПДВ</Text>
            <Text style={[styles.mVal, { color: colors.text }]}>{fmtNum(costWithVat)} ₴</Text>
          </View>
        </View>
      </View>
    );
  };

  // Render Chart Tab
  const renderChartTab = () => {
    const chartH = 190;
    const barSlotW = chartBuckets.length > 8 ? 52 : 64;

    return (
      <View style={{ gap: 12 }}>
        {/* 4 KPI Cards identical to Web */}
        <View style={styles.chartKpiGrid}>
          <View style={[styles.chartKpi, { backgroundColor: isDark ? '#1E3A8A33' : '#EFF6FF', borderColor: isDark ? '#1E40AF' : '#BFDBFE' }]}>
            <Text style={[styles.chartKpiLabel, { color: '#2563EB' }]}>Сума продажів</Text>
            <Text style={[styles.chartKpiVal, { color: colors.text }]}>
              {fmtNum(chartStats.totalSales)} ₴
            </Text>
          </View>
          <View style={[styles.chartKpi, { backgroundColor: isDark ? '#064E3B33' : '#ECFDF5', borderColor: isDark ? '#047857' : '#A7F3D0' }]}>
            <Text style={[styles.chartKpiLabel, { color: '#059669' }]}>Прибуток</Text>
            <Text style={[styles.chartKpiVal, { color: '#059669' }]}>
              {fmtNum(chartStats.totalProfit)} ₴
            </Text>
          </View>
          <View style={[styles.chartKpi, { backgroundColor: isDark ? '#4C1D9533' : '#F5F3FF', borderColor: isDark ? '#6D28D9' : '#DDD6FE' }]}>
            <Text style={[styles.chartKpiLabel, { color: '#7C3AED' }]}>Середній чек</Text>
            <Text style={[styles.chartKpiVal, { color: colors.text }]}>
              {fmtNum(chartStats.avgCheck)} ₴
            </Text>
          </View>
          <View style={[styles.chartKpi, { backgroundColor: isDark ? '#78350F33' : '#FFFBEB', borderColor: isDark ? '#B45309' : '#FDE68A' }]}>
            <Text style={[styles.chartKpiLabel, { color: '#D97706' }]}>Всього документів</Text>
            <Text style={[styles.chartKpiVal, { color: colors.text }]}>
              {chartStats.totalDocs}
            </Text>
          </View>
        </View>

        {/* Chart Controls */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, gap: 10 }]}>
          <View style={styles.segmentedRow}>
            {(
              [
                { k: 'bar', l: 'Стовпчастий' },
                { k: 'line', l: 'Лінійний' },
                { k: 'area', l: 'З областю' },
              ] as const
            ).map((opt) => (
              <TouchableOpacity
                key={opt.k}
                style={[
                  styles.segBtn,
                  { backgroundColor: chartType === opt.k ? '#2563EB' : isDark ? '#374151' : '#F3F4F6' },
                ]}
                onPress={() => {
                  setChartType(opt.k);
                  saveAllPreferences({ salesChartType: opt.k });
                }}
              >
                <Text
                  style={{
                    color: chartType === opt.k ? '#FFF' : colors.text,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {opt.l}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.segmentedRow}>
            {(
              [
                { k: 'day', l: 'По дням' },
                { k: 'week', l: 'По тижнях' },
                { k: 'month', l: 'По місяцях' },
                { k: 'year', l: 'По роках' },
              ] as const
            ).map((opt) => (
              <TouchableOpacity
                key={opt.k}
                style={[
                  styles.segBtn,
                  { backgroundColor: chartPeriod === opt.k ? colors.primary : isDark ? '#374151' : '#F3F4F6' },
                ]}
                onPress={() => {
                  setChartPeriod(opt.k);
                  setSelectedBucket(null);
                  saveAllPreferences({ salesChartPeriod: opt.k });
                }}
              >
                <Text
                  style={{
                    color: chartPeriod === opt.k ? '#FFF' : colors.text,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  {opt.l}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 16 }}>
            <TouchableOpacity
              style={styles.legendToggle}
              onPress={() => {
                const next = !showSales;
                setShowSales(next);
                saveAllPreferences({ salesShowSales: next });
              }}
            >
              <Ionicons
                name={showSales ? 'checkbox' : 'square-outline'}
                size={18}
                color="#2563EB"
              />
              <View style={[styles.dot, { backgroundColor: '#2563EB' }]} />
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>Продажі</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.legendToggle}
              onPress={() => {
                const next = !showProfit;
                setShowProfit(next);
                saveAllPreferences({ salesShowProfit: next });
              }}
            >
              <Ionicons
                name={showProfit ? 'checkbox' : 'square-outline'}
                size={18}
                color="#10B981"
              />
              <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>Прибуток</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Interactive Mobile Chart */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {selectedBucket && (
            <View style={styles.tooltipBanner}>
              <Text style={styles.tooltipTitle}>{selectedBucket.label}</Text>
              <View style={styles.tooltipRow}>
                <Text style={{ color: '#93C5FD', fontSize: 12 }}>
                  Продажі: <Text style={{ fontWeight: '800', color: '#FFF' }}>{fmtNum(selectedBucket.amount)} ₴</Text>
                </Text>
                <Text style={{ color: '#6EE7B7', fontSize: 12 }}>
                  Прибуток: <Text style={{ fontWeight: '800', color: '#FFF' }}>{fmtNum(selectedBucket.profit)} ₴</Text>
                </Text>
                <Text style={{ color: '#D1D5DB', fontSize: 12 }}>Док: {selectedBucket.count}</Text>
              </View>
            </View>
          )}

          {chartBuckets.length === 0 ? (
            <Text style={[styles.metaText, { textAlign: 'center', paddingVertical: 32 }]}>
              Немає даних для відображення графіка за вибраний період або фільтри.
            </Text>
          ) : (
            <View style={{ flexDirection: 'row' }}>
              {/* Y-Axis */}
              <View style={[styles.yAxis, { height: chartH }]}>
                {[1, 0.75, 0.5, 0.25, 0].map((ratio) => (
                  <Text key={ratio} style={styles.yLabel}>
                    {Math.round(chartStats.maxVal * ratio).toLocaleString('uk-UA')}
                  </Text>
                ))}
              </View>

              {/* Scrollable Plot Area */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ paddingHorizontal: 6 }}>
                  <View style={[styles.plotArea, { height: chartH, borderColor: colors.border }]}>
                    {chartBuckets.map((b) => {
                      const sH = Math.max(3, (Math.max(0, b.amount) / chartStats.maxVal) * (chartH - 12));
                      const pH = Math.max(3, (Math.max(0, b.profit) / chartStats.maxVal) * (chartH - 12));
                      const isSel = selectedBucket?.key === b.key;

                      return (
                        <TouchableOpacity
                          key={b.key}
                          activeOpacity={0.7}
                          onPress={() => setSelectedBucket(b)}
                          style={[
                            styles.barSlot,
                            {
                              width: barSlotW,
                              backgroundColor: isSel
                                ? isDark
                                  ? 'rgba(37,99,235,0.18)'
                                  : 'rgba(37,99,235,0.08)'
                                : 'transparent',
                            },
                          ]}
                        >
                          {chartType === 'bar' ? (
                            <View style={styles.barsPair}>
                              {showSales && (
                                <View
                                  style={[
                                    styles.barRect,
                                    { height: sH, backgroundColor: '#2563EB' },
                                  ]}
                                />
                              )}
                              {showProfit && (
                                <View
                                  style={[
                                    styles.barRect,
                                    { height: pH, backgroundColor: '#10B981' },
                                  ]}
                                />
                              )}
                            </View>
                          ) : (
                            <View style={styles.pointColumn}>
                              {showSales && (
                                <>
                                  {chartType === 'area' && (
                                    <View
                                      style={[
                                        styles.areaFill,
                                        { height: sH, backgroundColor: 'rgba(37,99,235,0.22)' },
                                      ]}
                                    />
                                  )}
                                  <View
                                    style={[
                                      styles.pointDot,
                                      {
                                        bottom: sH - 5,
                                        backgroundColor: '#2563EB',
                                        transform: [{ scale: isSel ? 1.35 : 1 }],
                                      },
                                    ]}
                                  />
                                </>
                              )}
                              {showProfit && (
                                <>
                                  {chartType === 'area' && (
                                    <View
                                      style={[
                                        styles.areaFill,
                                        { height: pH, backgroundColor: 'rgba(16,185,129,0.22)' },
                                      ]}
                                    />
                                  )}
                                  <View
                                    style={[
                                      styles.pointDot,
                                      {
                                        bottom: pH - 5,
                                        backgroundColor: '#10B981',
                                        transform: [{ scale: isSel ? 1.35 : 1 }],
                                      },
                                    ]}
                                  />
                                </>
                              )}
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* X-Axis Labels */}
                  <View style={styles.xAxisRow}>
                    {chartBuckets.map((b) => (
                      <Text
                        key={b.key}
                        style={[
                          styles.xLabel,
                          { width: barSlotW, color: selectedBucket?.key === b.key ? colors.primary : '#6B7280' },
                        ]}
                        numberOfLines={1}
                      >
                        {b.label}
                      </Text>
                    ))}
                  </View>
                </View>
              </ScrollView>
            </View>
          )}
          <Text style={styles.chartHint}>Натисніть на період, щоб переглянути точні цифри</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Звіт по продажам"
        subtitle={`${dateFrom || '...'} — ${dateTo || '...'}`}
        onBack={nav.pop}
        actions={[
          {
            icon: filtersOpen ? 'options' : 'options-outline',
            label: activeFiltersCount > 0 ? `${activeFiltersCount}` : undefined,
            onPress: () => setFiltersOpen((v) => !v),
          },
          {
            icon: 'refresh-outline',
            onPress: () => fetchSales(),
          },
        ]}
      />

      {/* 4 Tabs identical to Web */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.tabsBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}
        contentContainerStyle={styles.tabsContent}
      >
        {(
          [
            { k: 'general', l: 'Загальний список' },
            { k: 'byClient', l: 'По клієнтам' },
            { k: 'byProduct', l: 'По товарам' },
            { k: 'chart', l: 'Графік', icon: 'bar-chart-outline' as const },
          ] as const
        ).map((t) => {
          const active = activeTab === t.k;
          return (
            <TouchableOpacity
              key={t.k}
              onPress={() => handleTabChange(t.k)}
              style={[
                styles.tabItem,
                active && { borderBottomColor: '#2563EB', borderBottomWidth: 2.5 },
              ]}
            >
              {'icon' in t && (
                <Ionicons
                  name={t.icon}
                  size={15}
                  color={active ? '#2563EB' : '#6B7280'}
                  style={{ marginRight: 4 }}
                />
              )}
              <Text
                style={{
                  color: active ? '#2563EB' : '#6B7280',
                  fontWeight: active ? '700' : '500',
                  fontSize: 13,
                }}
              >
                {t.l}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Collapsible Filters Panel (identical to Web) */}
        {filtersOpen && (
          <View style={[styles.filtersCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {/* Presets: Сьогодні / Тиждень / Місяць / Квартал / Рік */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {(
                [
                  { k: 'today', l: 'Сьогодні' },
                  { k: 'week', l: 'Тиждень' },
                  { k: 'month', l: 'Місяць' },
                  { k: 'quarter', l: 'Квартал' },
                  { k: 'year', l: 'Рік' },
                ] as const
              ).map((p) => {
                const active = datePreset === p.k;
                return (
                  <TouchableOpacity
                    key={p.k}
                    onPress={() => handleApplyPreset(p.k)}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active
                          ? '#2563EB'
                          : isDark
                          ? '#374151'
                          : '#F3F4F6',
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? '#FFF' : colors.text,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {p.l}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Date From / Date To */}
            <View style={styles.rowGap}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fLabel}>Дата від</Text>
                <TextInput
                  value={dateFrom}
                  onChangeText={handleDateFromChange}
                  placeholder="РРРР-ММ-ДД"
                  placeholderTextColor="#9CA3AF"
                  style={[
                    styles.input,
                    { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' },
                  ]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fLabel}>Дата по</Text>
                <TextInput
                  value={dateTo}
                  onChangeText={handleDateToChange}
                  placeholder="РРРР-ММ-ДД"
                  placeholderTextColor="#9CA3AF"
                  style={[
                    styles.input,
                    { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' },
                  ]}
                />
              </View>
            </View>

            {/* Групування + Вид продажу */}
            <View style={styles.rowGap}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fLabel}>Групування</Text>
                <TouchableOpacity
                  style={[styles.selectBox, { borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' }]}
                  onPress={() => setPickerModal('groupMode')}
                >
                  <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={1}>
                    {groupModeLabel}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color="#6B7280" />
                </TouchableOpacity>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fLabel}>Вид продажу</Text>
                <TouchableOpacity
                  style={[styles.selectBox, { borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' }]}
                  onPress={() => setPickerModal('salesTypes')}
                >
                  <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={1}>
                    {selectedSalesTypes.length === 0
                      ? 'Всі види'
                      : selectedSalesTypes.length === 1
                      ? selectedSalesTypes[0]
                      : `Вибрано (${selectedSalesTypes.length})`}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color="#6B7280" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Dynamic Counterparty & Product Filter Fields based on groupMode */}
            {groupMode === 'none' && (
              <View style={styles.rowGap}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fLabel}>Клієнт</Text>
                  <TextInput
                    value={counterparty}
                    onChangeText={setCounterparty}
                    placeholder="Пошук клієнта..."
                    placeholderTextColor="#9CA3AF"
                    onSubmitEditing={() => fetchSales()}
                    style={[
                      styles.input,
                      { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' },
                    ]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fLabel}>Товар</Text>
                  <TextInput
                    value={productFilter}
                    onChangeText={setProductFilter}
                    placeholder="Пошук товару..."
                    placeholderTextColor="#9CA3AF"
                    onSubmitEditing={() => fetchSales()}
                    style={[
                      styles.input,
                      { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' },
                    ]}
                  />
                </View>
              </View>
            )}

            {groupMode === 'group' && (
              <View style={styles.rowGap}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fLabel}>Група (Контрагенти)</Text>
                  <TouchableOpacity
                    style={[styles.selectBox, { borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' }]}
                    onPress={() => setPickerModal('cpGroups')}
                  >
                    <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={1}>
                      {selectedGroupIds.length === 0
                        ? 'Всі групи'
                        : `Вибрано (${selectedGroupIds.length})`}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fLabel}>Група товарів</Text>
                  <TouchableOpacity
                    style={[styles.selectBox, { borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' }]}
                    onPress={() => setPickerModal('prodCats')}
                  >
                    <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={1}>
                      {selectedProductCategories.length === 0
                        ? 'Всі групи товарів'
                        : `Вибрано (${selectedProductCategories.length})`}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="#6B7280" />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {groupMode === 'group_from_list' && (
              <View style={styles.rowGap}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fLabel}>Контрагенти зі списку</Text>
                  <TouchableOpacity
                    style={[styles.selectBox, { borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' }]}
                    onPress={() => setPickerModal('cpList')}
                  >
                    <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={1}>
                      {selectedCounterpartyIds.length === 0
                        ? 'Всі контрагенти'
                        : `Вибрано (${selectedCounterpartyIds.length})`}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fLabel}>Товари зі списку</Text>
                  <TouchableOpacity
                    style={[styles.selectBox, { borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' }]}
                    onPress={() => setPickerModal('prodList')}
                  >
                    <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={1}>
                      {selectedProductIds.length === 0
                        ? 'Всі товари'
                        : `Вибрано (${selectedProductIds.length})`}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color="#6B7280" />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Checkboxes / Switches */}
            <View style={styles.switchRow}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '500' }}>
                Сортувати за типом продаж
              </Text>
              <Switch
                value={groupBySalesType}
                onValueChange={(v) => {
                  setGroupBySalesType(v);
                  saveAllPreferences({ salesGroupBySalesType: v });
                }}
                trackColor={{ true: '#2563EB' }}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '500' }}>
                Врахувати повернення
              </Text>
              <Switch
                value={includeReturns}
                onValueChange={(v) => {
                  setIncludeReturns(v);
                  saveAllPreferences({ salesIncludeReturns: v });
                }}
                trackColor={{ true: '#2563EB' }}
              />
            </View>

            <TouchableOpacity
              style={styles.filterBtn}
              onPress={() => {
                setFiltersOpen(false);
                fetchSales();
              }}
            >
              <Ionicons name="funnel-outline" size={16} color="#FFF" />
              <Text style={styles.filterBtnText}>Фільтрувати</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Loading / Error / Tab Views */}
        {loading ? (
          <LoadingState label="Завантаження звіту..." />
        ) : error ? (
          <View style={styles.errorBox}>
            <Text style={{ color: '#B91C1C', fontWeight: '600' }}>{error}</Text>
          </View>
        ) : (
          <>
            {/* CHART TAB */}
            {activeTab === 'chart' && renderChartTab()}

            {/* GENERAL LIST TAB */}
            {activeTab === 'general' && (
              <View style={{ gap: 8 }}>
                {sales.length === 0 ? (
                  <EmptyState icon="bar-chart-outline" title="Немає даних за обраний період" />
                ) : (
                  <>
                    {groupBySalesType
                      ? groupArrayBySalesType(sales).map((grp) => {
                          const gAmt = grp.items.reduce((s, r) => s + r.amount, 0);
                          const gClean = grp.items.reduce((s, r) => s + r.cleanCost, 0);
                          const gVat = grp.items.reduce((s, r) => s + r.costWithVat, 0);
                          const gProf = grp.items.reduce((s, r) => s + r.profit, 0);
                          return (
                            <View key={grp.salesType} style={{ gap: 8 }}>
                              {renderGroupHeader(grp.salesType, `${grp.items.length} документів`)}
                              {grp.items.map((row, idx) => renderGeneralRow(row, idx))}
                              {renderTotalsCard(`Підсумок [${grp.salesType}]`, {
                                amount: gAmt,
                                cleanCost: gClean,
                                costWithVat: gVat,
                                profit: gProf,
                              })}
                            </View>
                          );
                        })
                      : sales.map((row, idx) => renderGeneralRow(row, idx))}

                    {renderTotalsCard(
                      `Всього (${sales.length} документів)`,
                      {
                        amount: sales.reduce((s, r) => s + r.amount, 0),
                        cleanCost: sales.reduce((s, r) => s + r.cleanCost, 0),
                        costWithVat: sales.reduce((s, r) => s + r.costWithVat, 0),
                        profit: sales.reduce((s, r) => s + r.profit, 0),
                      },
                      true
                    )}
                  </>
                )}
              </View>
            )}

            {/* BY CLIENT TAB */}
            {activeTab === 'byClient' && (
              <View style={{ gap: 8 }}>
                {salesByClient.length === 0 ? (
                  <EmptyState icon="people-outline" title="Немає даних по клієнтах" />
                ) : (
                  <>
                    {groupBySalesType
                      ? groupArrayBySalesType(salesByClient).map((grp) => {
                          const gDocs = grp.items.reduce((s, r) => s + Number(r.documentsCount), 0);
                          const gAmt = grp.items.reduce((s, r) => s + Number(r.totalAmount), 0);
                          const gClean = grp.items.reduce((s, r) => s + getClientCosts(r).cleanCost, 0);
                          const gVat = grp.items.reduce((s, r) => s + getClientCosts(r).costWithVat, 0);
                          const gProf = grp.items.reduce((s, r) => s + Number(r.totalProfit), 0);
                          const gMargin = gAmt !== 0 ? `${((gProf / gAmt) * 100).toFixed(2)} %` : '-';
                          return (
                            <View key={grp.salesType} style={{ gap: 8 }}>
                              {renderGroupHeader(grp.salesType, `${grp.items.length} клієнтів`)}
                              {grp.items.map((row, idx) => renderClientRow(row, idx))}
                              {renderTotalsCard(`Підсумок [${grp.salesType}]`, {
                                docsOrQtyLabel: 'Документів',
                                docsOrQtyValue: String(gDocs),
                                amount: gAmt,
                                cleanCost: gClean,
                                costWithVat: gVat,
                                profit: gProf,
                                marginLabel: 'Рентабельність',
                                marginValue: gMargin,
                              })}
                            </View>
                          );
                        })
                      : salesByClient.map((row, idx) => renderClientRow(row, idx))}

                    {(() => {
                      const tDocs = salesByClient.reduce((s, r) => s + Number(r.documentsCount), 0);
                      const tAmt = salesByClient.reduce((s, r) => s + Number(r.totalAmount), 0);
                      const tClean = salesByClient.reduce((s, r) => s + getClientCosts(r).cleanCost, 0);
                      const tVat = salesByClient.reduce((s, r) => s + getClientCosts(r).costWithVat, 0);
                      const tProf = salesByClient.reduce((s, r) => s + Number(r.totalProfit), 0);
                      const tMargin = tAmt !== 0 ? `${((tProf / tAmt) * 100).toFixed(2)} %` : '-';
                      return renderTotalsCard(
                        `Всього (${salesByClient.length} клієнтів)`,
                        {
                          docsOrQtyLabel: 'Документів',
                          docsOrQtyValue: String(tDocs),
                          amount: tAmt,
                          cleanCost: tClean,
                          costWithVat: tVat,
                          profit: tProf,
                          marginLabel: 'Рентабельність',
                          marginValue: tMargin,
                        },
                        true
                      );
                    })()}
                  </>
                )}
              </View>
            )}

            {/* BY PRODUCT TAB */}
            {activeTab === 'byProduct' && (
              <View style={{ gap: 8 }}>
                {salesByProduct.length === 0 ? (
                  <EmptyState icon="cube-outline" title="Немає даних по товарах" />
                ) : (
                  <>
                    {groupBySalesType
                      ? groupArrayBySalesType(salesByProduct).map((grp) => {
                          const gQty = grp.items.reduce((s, r) => s + Number(r.totalQuantity), 0);
                          const gAmt = grp.items.reduce((s, r) => s + Number(r.totalAmount), 0);
                          const gClean = grp.items.reduce((s, r) => s + getProductCosts(r).cleanCost, 0);
                          const gVat = grp.items.reduce((s, r) => s + getProductCosts(r).costWithVat, 0);
                          const gProf = grp.items.reduce((s, r) => s + Number(r.totalProfit), 0);
                          const gMargin = gAmt !== 0 ? `${((gProf / gAmt) * 100).toFixed(2)} %` : '-';
                          return (
                            <View key={grp.salesType} style={{ gap: 8 }}>
                              {renderGroupHeader(grp.salesType, `${grp.items.length} позицій`)}
                              {grp.items.map((row, idx) => renderProductRow(row, idx))}
                              {renderTotalsCard(`Підсумок [${grp.salesType}]`, {
                                docsOrQtyLabel: 'Заг. к-сть',
                                docsOrQtyValue: fmtNum(gQty),
                                amount: gAmt,
                                cleanCost: gClean,
                                costWithVat: gVat,
                                profit: gProf,
                                marginLabel: 'Маржинальність',
                                marginValue: gMargin,
                              })}
                            </View>
                          );
                        })
                      : salesByProduct.map((row, idx) => renderProductRow(row, idx))}

                    {(() => {
                      const tQty = salesByProduct.reduce((s, r) => s + Number(r.totalQuantity), 0);
                      const tAmt = salesByProduct.reduce((s, r) => s + Number(r.totalAmount), 0);
                      const tClean = salesByProduct.reduce((s, r) => s + getProductCosts(r).cleanCost, 0);
                      const tVat = salesByProduct.reduce((s, r) => s + getProductCosts(r).costWithVat, 0);
                      const tProf = salesByProduct.reduce((s, r) => s + Number(r.totalProfit), 0);
                      const tMargin = tAmt !== 0 ? `${((tProf / tAmt) * 100).toFixed(2)} %` : '-';
                      return renderTotalsCard(
                        `Всього (${salesByProduct.length} товарів)`,
                        {
                          docsOrQtyLabel: 'Заг. к-сть',
                          docsOrQtyValue: fmtNum(tQty),
                          amount: tAmt,
                          cleanCost: tClean,
                          costWithVat: tVat,
                          profit: tProf,
                          marginLabel: 'Маржинальність',
                          marginValue: tMargin,
                        },
                        true
                      );
                    })()}
                  </>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Pickers */}
      <PickerModal
        visible={pickerModal === 'groupMode'}
        title="Групування"
        searchable={false}
        selectedValue={groupMode}
        options={[
          { value: 'none', label: 'Без групування' },
          { value: 'group', label: 'Група' },
          { value: 'group_from_list', label: 'Група із списку' },
        ]}
        onSelect={(val) => {
          const next = val as GroupMode;
          setGroupMode(next);
          setSelectedGroupIds([]);
          setSelectedCounterpartyIds([]);
          setSelectedProductCategories([]);
          setSelectedProductIds([]);
          saveAllPreferences({
            salesGroupMode: next,
            salesSelectedGroupIds: [],
            salesSelectedCounterpartyIds: [],
            salesSelectedProductCategories: [],
            salesSelectedProductIds: [],
          });
        }}
        onClose={() => setPickerModal(null)}
      />

      <PickerModal
        visible={pickerModal === 'salesTypes'}
        title="Вид продажу"
        multiSelect
        searchable={false}
        selectedValues={selectedSalesTypes}
        options={SALES_TYPES.map((st) => ({ value: st, label: st }))}
        onSelectMultiple={(ids) => {
          setSelectedSalesTypes(ids);
          saveAllPreferences({ salesSelectedSalesTypes: ids, salesSalesType: ids.join(',') });
        }}
        onClose={() => setPickerModal(null)}
      />

      <PickerModal
        visible={pickerModal === 'cpGroups'}
        title="Групи контрагентів"
        multiSelect
        selectedValues={selectedGroupIds}
        options={groupsList.map((g) => ({ value: g.id, label: g.name }))}
        onSelectMultiple={(ids) => {
          setSelectedGroupIds(ids);
          saveAllPreferences({ salesSelectedGroupIds: ids });
        }}
        onClose={() => setPickerModal(null)}
      />

      <PickerModal
        visible={pickerModal === 'cpList'}
        title="Контрагенти зі списку"
        multiSelect
        selectedValues={selectedCounterpartyIds}
        options={counterpartiesList.map((c) => ({ value: c.id, label: c.name, subtitle: c.phone }))}
        onSelectMultiple={(ids) => {
          setSelectedCounterpartyIds(ids);
          saveAllPreferences({ salesSelectedCounterpartyIds: ids });
        }}
        onClose={() => setPickerModal(null)}
      />

      <PickerModal
        visible={pickerModal === 'prodCats'}
        title="Групи товарів"
        multiSelect
        selectedValues={selectedProductCategories}
        options={productCategoriesList.map((c) => ({ value: c.id, label: c.name }))}
        onSelectMultiple={(ids) => {
          setSelectedProductCategories(ids);
          saveAllPreferences({ salesSelectedProductCategories: ids });
        }}
        onClose={() => setPickerModal(null)}
      />

      <PickerModal
        visible={pickerModal === 'prodList'}
        title="Товари зі списку"
        multiSelect
        selectedValues={selectedProductIds}
        options={productsList.map((p) => ({ value: p.id, label: p.name, subtitle: p.category }))}
        onSelectMultiple={(ids) => {
          setSelectedProductIds(ids);
          saveAllPreferences({ salesSelectedProductIds: ids });
        }}
        onClose={() => setPickerModal(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabsBar: { flexGrow: 0, borderBottomWidth: 1 },
  tabsContent: { paddingHorizontal: 10, gap: 6 },
  tabItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  scrollContent: { padding: 12, paddingBottom: 36, gap: 10 },
  filtersCard: { padding: 12, borderRadius: 12, borderWidth: 1, gap: 10 },
  presetChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16 },
  rowGap: { flexDirection: 'row', gap: 8 },
  fLabel: { fontSize: 11, fontWeight: '600', color: '#6B7280', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
    fontSize: 13,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 2,
  },
  filterBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  errorBox: { backgroundColor: '#FEE2E2', padding: 12, borderRadius: 10 },
  card: { padding: 12, borderRadius: 12, borderWidth: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  rowIdx: { fontSize: 12, color: '#6B7280', fontWeight: '600' },
  cardTitle: { fontSize: 14, fontWeight: '700', flex: 1 },
  metaText: { fontSize: 11, color: '#6B7280' },
  stBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  stBadgeText: { fontSize: 11, fontWeight: '700' },
  metricsGrid4: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metricCell: { width: '47%' },
  mLabel: { fontSize: 10, color: '#6B7280', textTransform: 'uppercase' },
  mVal: { fontSize: 13, fontWeight: '600', marginTop: 1 },
  mValBold: { fontSize: 14, fontWeight: '800', marginTop: 1 },
  mValSm: { fontSize: 12, fontWeight: '600' },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 4,
  },
  groupHeaderText: { fontSize: 12, fontWeight: '700' },
  groupHeaderCount: { fontSize: 12, color: '#6B7280' },
  totalsCard: { padding: 12, borderRadius: 12, borderWidth: 1.5, gap: 8 },
  totalsTitle: { fontSize: 13, fontWeight: '800', textTransform: 'uppercase' },
  drillDownBox: {
    marginTop: 10,
    paddingTop: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderTopWidth: 1,
  },
  detailItem: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  detailProdName: { fontSize: 13, fontWeight: '600', flex: 1, marginRight: 8 },
  chartKpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chartKpi: { width: '48.5%', padding: 12, borderRadius: 12, borderWidth: 1 },
  chartKpiLabel: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  chartKpiVal: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  segmentedRow: { flexDirection: 'row', gap: 6 },
  segBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 8 },
  legendToggle: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  tooltipBanner: {
    backgroundColor: '#111827',
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
    gap: 4,
  },
  tooltipTitle: { color: '#F9FAFB', fontSize: 13, fontWeight: '700' },
  tooltipRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  yAxis: {
    justifyContent: 'space-between',
    paddingRight: 6,
    alignItems: 'flex-end',
    width: 52,
  },
  yLabel: { fontSize: 9, color: '#9CA3AF' },
  plotArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderLeftWidth: 1,
  },
  barSlot: {
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
    borderRadius: 6,
  },
  barsPair: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  barRect: { width: 14, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  pointColumn: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  areaFill: { position: 'absolute', bottom: 0, width: '75%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  pointDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  xAxisRow: { flexDirection: 'row', marginTop: 6 },
  xLabel: { fontSize: 10, textAlign: 'center', fontWeight: '600' },
  chartHint: { fontSize: 11, color: '#9CA3AF', textAlign: 'center', marginTop: 8 },
});
