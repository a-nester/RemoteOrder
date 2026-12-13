import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from 'react-native';
import { useTheme } from '../../../context/ThemeContext';
import { CrmOrderService } from '../../../services/crmOrder.service';
import { ProductsService } from '../../../services/products.service';
import { getErrorMessage } from '../../../services/api.client';
import { Order } from '../../../models/Order';
import { Product } from '../../../types/product';
import { formatMoney } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SearchBar } from '../../../components/crm/SearchBar';
import { DateQuickFilter, getPresetDates } from '../../../components/crm/DateQuickFilter';
import { KpiCard, LoadingState, EmptyState } from '../../../components/crm/CrmUI';

interface ClientRow {
  counterpartyId: string;
  counterpartyName: string;
  ordersCount: number;
  totalWeight: number;
  totalAmount: number;
  avgPricePerKg: number;
}

export const OrderAnalysisModal: React.FC<{ visible: boolean; onClose: () => void }> = ({
  visible,
  onClose,
}) => {
  const { colors, isDark } = useTheme();
  const defaultMonth = useMemo(() => getPresetDates('month'), []);
  const [startDate, setStartDate] = useState(defaultMonth.start);
  const [endDate, setEndDate] = useState(defaultMonth.end);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<'amount' | 'weight' | 'ordersCount'>('amount');

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [ords, prods] = await Promise.all([
        CrmOrderService.getOrders({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
        ProductsService.fetchProducts().catch(() => ({ products: [] })),
      ]);
      setOrders((ords || []).filter((o) => !o.isDeleted));
      setProducts(prods.products || []);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) loadData();
  }, [visible, startDate, endDate]);

  const weightMap = useMemo(() => {
    const m: Record<string, number> = {};
    products.forEach((p) => {
      m[p.id] = p.unit === 'кг' ? 1 : Number(p.weight || 0);
    });
    return m;
  }, [products]);

  const rows = useMemo<ClientRow[]>(() => {
    const map: Record<string, ClientRow> = {};
    orders.forEach((o) => {
      const key = o.counterpartyId || o.counterpartyName;
      if (!map[key]) {
        map[key] = {
          counterpartyId: key,
          counterpartyName: o.counterpartyName || 'Невідомий',
          ordersCount: 0,
          totalWeight: 0,
          totalAmount: 0,
          avgPricePerKg: 0,
        };
      }
      map[key].ordersCount += 1;
      map[key].totalAmount += Number(o.amount || 0);
      (o.items || []).forEach((it) => {
        const w = weightMap[it.productId] ?? (it.unit === 'кг' ? 1 : 0);
        map[key].totalWeight += Number(it.quantity || 0) * w;
      });
    });

    const q = search.trim().toLowerCase();
    return Object.values(map)
      .map((r) => ({
        ...r,
        avgPricePerKg: r.totalWeight > 0 ? r.totalAmount / r.totalWeight : 0,
      }))
      .filter((r) => !q || r.counterpartyName.toLowerCase().includes(q))
      .sort((a, b) => {
        if (sortKey === 'weight') return b.totalWeight - a.totalWeight;
        if (sortKey === 'ordersCount') return b.ordersCount - a.ordersCount;
        return b.totalAmount - a.totalAmount;
      });
  }, [orders, weightMap, search, sortKey]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        clients: acc.clients + 1,
        orders: acc.orders + r.ordersCount,
        weight: acc.weight + r.totalWeight,
        amount: acc.amount + r.totalAmount,
      }),
      { clients: 0, orders: 0, weight: 0, amount: 0 }
    );
  }, [rows]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader
          title="Аналіз замовлень"
          onBack={onClose}
          actions={[{ icon: 'refresh-outline', onPress: loadData }]}
        />

        <View style={styles.controls}>
          <DateQuickFilter
            startDate={startDate}
            endDate={endDate}
            onChange={(s, e) => {
              setStartDate(s);
              setEndDate(e);
            }}
          />

          <View style={styles.kpiRow}>
            <KpiCard label="Клієнтів" value={totals.clients} />
            <KpiCard label="Замовлень" value={totals.orders} />
          </View>
          <View style={styles.kpiRow}>
            <KpiCard label="Вага (кг)" value={`${totals.weight.toFixed(1)} кг`} accentColor="#0284C7" />
            <KpiCard label="Сума" value={formatMoney(totals.amount)} accentColor="#059669" />
          </View>

          <SearchBar value={search} onChangeText={setSearch} placeholder="Пошук клієнта..." />

          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(
              [
                { k: 'amount', l: 'За сумою' },
                { k: 'weight', l: 'За вагою' },
                { k: 'ordersCount', l: 'За к-стю' },
              ] as const
            ).map((s) => (
              <TouchableOpacity
                key={s.k}
                onPress={() => setSortKey(s.k)}
                style={[
                  styles.chip,
                  {
                    backgroundColor:
                      sortKey === s.k ? colors.primary : isDark ? '#374151' : '#E5E7EB',
                  },
                ]}
              >
                <Text
                  style={{
                    color: sortKey === s.k ? '#FFF' : colors.text,
                    fontSize: 12,
                    fontWeight: '600',
                  }}
                >
                  {s.l}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {loading ? (
          <LoadingState />
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(r) => r.counterpartyId}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<EmptyState title="Замовлень за період немає" />}
            renderItem={({ item, index }) => (
              <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.name, { color: colors.text }]}>
                  {index + 1}. {item.counterpartyName}
                </Text>
                <View style={styles.statsRow}>
                  <Text style={styles.meta}>Зам: {item.ordersCount}</Text>
                  <Text style={styles.meta}>Вага: {item.totalWeight.toFixed(1)} кг</Text>
                  <Text style={styles.meta}>Сер: {formatMoney(item.avgPricePerKg)}/кг</Text>
                </View>
                <Text style={[styles.amount, { color: colors.primary }]}>
                  {formatMoney(item.totalAmount)}
                </Text>
              </View>
            )}
          />
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  controls: { padding: 12, gap: 8 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 14 },
  list: { paddingHorizontal: 12, paddingBottom: 32, gap: 8 },
  card: { padding: 12, borderRadius: 12, borderWidth: 1, gap: 4 },
  name: { fontSize: 14, fontWeight: '700' },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  meta: { fontSize: 12, color: '#6B7280' },
  amount: { fontSize: 16, fontWeight: '800', marginTop: 2 },
});
