import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { ReportsService, StockBalance } from '../../../services/reports.service';
import { OrganizationService } from '../../../services/organization.service';
import { getErrorMessage } from '../../../services/api.client';
import { Warehouse } from '../../../types/warehouse';
import { formatMoney, toIsoDate } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SearchBar } from '../../../components/crm/SearchBar';
import { EmptyState, LoadingState, KpiCard } from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';

export default function StockBalancesReportScreen() {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [date, setDate] = useState(toIsoDate());
  const [warehouseId, setWarehouseId] = useState('');
  const [sortBy, setSortBy] = useState<'category' | 'name'>('category');
  const [search, setSearch] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [rows, setRows] = useState<StockBalance[]>([]);
  const [loading, setLoading] = useState(true);

  const [whModal, setWhModal] = useState(false);
  const [catModal, setCatModal] = useState(false);

  useEffect(() => {
    OrganizationService.getWarehouses().then(setWarehouses).catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const data = await ReportsService.getStockBalances(
        date || toIsoDate(),
        warehouseId || undefined,
        sortBy
      );
      setRows(data || []);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [date, warehouseId, sortBy]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const categories = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => s.add(r.productCategory || 'Без категорії'));
    return Array.from(s).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const cat = r.productCategory || 'Без категорії';
      if (selectedCategories.length > 0 && !selectedCategories.includes(cat)) return false;
      if (q && !r.productName.toLowerCase().includes(q) && !cat.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rows, search, selectedCategories]);

  const totals = useMemo(() => {
    let qty = 0;
    let val = 0;
    filtered.forEach((r) => {
      qty += parseFloat(r.balance || '0') || 0;
      val += parseFloat(r.totalValue || '0') || 0;
    });
    return { qty, val };
  }, [filtered]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Залишки на складах"
        subtitle={`${filtered.length} позицій`}
        onBack={nav.pop}
        actions={[{ icon: 'refresh-outline', onPress: loadReport }]}
      />

      <View style={styles.controls}>
        <View style={styles.kpiRow}>
          <KpiCard label="Кількість" value={totals.qty.toFixed(2)} />
          <KpiCard label="Загальна вартість" value={formatMoney(totals.val)} accentColor="#059669" />
        </View>

        <View style={styles.rowGap}>
          <TextInput
            value={date}
            onChangeText={setDate}
            placeholder="РРРР-ММ-ДД"
            style={[
              styles.dateInput,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: colors.card,
              },
            ]}
          />
          <TouchableOpacity
            style={[styles.selectChip, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => setWhModal(true)}
          >
            <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={1}>
              {warehouses.find((w) => w.id === warehouseId)?.name || 'Всі склади'}
            </Text>
            <Ionicons name="chevron-down" size={16} color="#6B7280" />
          </TouchableOpacity>
        </View>

        <View style={styles.rowGap}>
          <TouchableOpacity
            style={[styles.selectChip, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => setCatModal(true)}
          >
            <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={1}>
              Категорії: {selectedCategories.length ? `${selectedCategories.length} обр.` : 'Всі'}
            </Text>
            <Ionicons name="funnel-outline" size={15} color="#6B7280" />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.sortBtn,
              { backgroundColor: isDark ? '#374151' : '#E5E7EB' },
            ]}
            onPress={() => setSortBy((s) => (s === 'category' ? 'name' : 'category'))}
          >
            <Ionicons name="swap-vertical-outline" size={16} color={colors.text} />
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>
              {sortBy === 'category' ? 'Категорія' : 'Назва'}
            </Text>
          </TouchableOpacity>
        </View>

        <SearchBar value={search} onChangeText={setSearch} placeholder="Пошук товару..." />
      </View>

      {loading ? (
        <LoadingState />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item, i) => `${item.productId}-${item.warehouseName}-${i}`}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<EmptyState icon="cube-outline" title="Залишків не знайдено" />}
          renderItem={({ item }) => {
            const bal = parseFloat(item.balance || '0');
            return (
              <View
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, { color: colors.text }]}>{item.productName}</Text>
                  <Text style={styles.meta}>
                    {item.productCategory || 'Без категорії'} • {item.warehouseName || '—'}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text
                    style={[
                      styles.balVal,
                      { color: bal < 0 ? '#DC2626' : colors.primary },
                    ]}
                  >
                    {bal.toFixed(3).replace(/\.?0+$/, '')}
                  </Text>
                  <Text style={styles.moneySub}>{formatMoney(item.totalValue)}</Text>
                </View>
              </View>
            );
          }}
        />
      )}

      <PickerModal
        visible={whModal}
        title="Склад"
        selectedValue={warehouseId}
        allowClear
        clearLabel="Всі склади"
        searchable={false}
        options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
        onSelect={setWarehouseId}
        onClose={() => setWhModal(false)}
      />

      <PickerModal
        visible={catModal}
        title="Категорії товарів"
        multiSelect
        selectedValues={selectedCategories}
        options={categories.map((c) => ({ value: c, label: c }))}
        onSelectMultiple={setSelectedCategories}
        onClose={() => setCatModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  controls: { padding: 12, gap: 8 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dateInput: {
    width: 122,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
    fontSize: 13,
    fontWeight: '600',
  },
  selectChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 10,
  },
  list: { paddingHorizontal: 12, paddingBottom: 32, gap: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  name: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  balVal: { fontSize: 16, fontWeight: '800' },
  moneySub: { fontSize: 12, color: '#059669', fontWeight: '600', marginTop: 2 },
});
