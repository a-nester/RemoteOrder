import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { buyerReturnService, BuyerReturn } from '../../../services/buyerReturn.service';
import { getErrorMessage } from '../../../services/api.client';
import { formatDate, formatMoney } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SearchBar } from '../../../components/crm/SearchBar';
import { DateQuickFilter, getPresetDates } from '../../../components/crm/DateQuickFilter';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import {
  EmptyState,
  LoadingState,
  FloatingButton,
  ActionSheetModal,
  SheetAction,
} from '../../../components/crm/CrmUI';

export default function BuyerReturnsScreen() {
  const { colors } = useTheme();
  const nav = useCrmNav();

  const defaultMonth = useMemo(() => getPresetDates('month'), []);
  const [startDate, setStartDate] = useState(defaultMonth.start);
  const [endDate, setEndDate] = useState(defaultMonth.end);
  const [search, setSearch] = useState('');
  const [sortAsc, setSortAsc] = useState(false);

  const [items, setItems] = useState<BuyerReturn[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionItem, setActionItem] = useState<BuyerReturn | null>(null);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await buyerReturnService.getAll({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        });
        setItems(data || []);
      } catch (err) {
        Alert.alert('Помилка', getErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [startDate, endDate]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = items.filter((it) => {
      if (!q) return true;
      return (
        (it.number || '').toLowerCase().includes(q) ||
        (it.counterpartyName || '').toLowerCase().includes(q)
      );
    });
    return list.sort((a, b) => {
      const da = new Date(a.date).getTime();
      const db = new Date(b.date).getTime();
      return sortAsc ? da - db : db - da;
    });
  }, [items, search, sortAsc]);

  const totalSum = useMemo(
    () => filtered.reduce((s, i) => s + Number(i.totalAmount || 0), 0),
    [filtered]
  );

  const getActions = (item: BuyerReturn): SheetAction[] => {
    const actions: SheetAction[] = [
      {
        label: 'Переглянути',
        icon: 'eye-outline',
        onPress: () => nav.push({ name: 'BuyerReturnDetails', id: item.id }),
      },
    ];
    if (item.status !== 'POSTED') {
      actions.push({
        label: 'Редагувати',
        icon: 'create-outline',
        onPress: () => nav.push({ name: 'BuyerReturnForm', id: item.id }),
      });
      actions.push({
        label: 'Провести',
        icon: 'checkmark-circle-outline',
        color: '#059669',
        onPress: async () => {
          try {
            await buyerReturnService.postDocument(item.id);
            loadData(true);
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      });
    } else {
      actions.push({
        label: 'Скасувати проведення',
        icon: 'return-up-back-outline',
        color: '#D97706',
        onPress: async () => {
          try {
            await buyerReturnService.unpostDocument(item.id);
            loadData(true);
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      });
    }
    actions.push({
      label: 'Копіювати',
      icon: 'copy-outline',
      onPress: () => nav.push({ name: 'BuyerReturnForm', copyFromId: item.id }),
    });
    if (item.status !== 'POSTED') {
      actions.push({
        label: 'Видалити',
        icon: 'trash-outline',
        destructive: true,
        onPress: () =>
          Alert.alert('Видалення', `Видалити повернення №${item.number}?`, [
            { text: 'Скасувати', style: 'cancel' },
            {
              text: 'Видалити',
              style: 'destructive',
              onPress: async () => {
                try {
                  await buyerReturnService.delete(item.id);
                  loadData(true);
                } catch (err) {
                  Alert.alert('Помилка', getErrorMessage(err));
                }
              },
            },
          ]),
      });
    }
    return actions;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Повернення покупців"
        subtitle={`${filtered.length} док. • ${formatMoney(totalSum)}`}
        onBack={nav.pop}
        actions={[
          {
            icon: sortAsc ? 'arrow-up-outline' : 'arrow-down-outline',
            onPress: () => setSortAsc((v) => !v),
          },
        ]}
      />

      <View style={styles.filters}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Номер або клієнт..." />
        <DateQuickFilter
          startDate={startDate}
          endDate={endDate}
          onChange={(s, e) => {
            setStartDate(s);
            setEndDate(e);
          }}
        />
      </View>

      {loading ? (
        <LoadingState />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData(true);
              }}
            />
          }
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState icon="return-down-back-outline" title="Повернень від покупців немає" />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => nav.push({ name: 'BuyerReturnDetails', id: item.id })}
              onLongPress={() => setActionItem(item)}
            >
              <View style={styles.cardTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.docNum, { color: colors.text }]}>№ {item.number}</Text>
                  <StatusBadge status={item.status} />
                </View>
                <TouchableOpacity onPress={() => setActionItem(item)}>
                  <Ionicons name="ellipsis-vertical" size={18} color="#6B7280" />
                </TouchableOpacity>
              </View>
              <Text style={[styles.cpName, { color: colors.text }]}>
                {item.counterpartyName || 'Без контрагента'}
              </Text>
              <View style={styles.cardBottom}>
                <Text style={styles.metaText}>
                  {formatDate(item.date)} • {item.warehouseName || 'Склад'}
                </Text>
                <Text style={[styles.amount, { color: '#DC2626' }]}>
                  {formatMoney(item.totalAmount)}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      <FloatingButton onPress={() => nav.push({ name: 'BuyerReturnForm' })} />

      <ActionSheetModal
        visible={!!actionItem}
        title={actionItem ? `Повернення №${actionItem.number}` : ''}
        actions={actionItem ? getActions(actionItem) : []}
        onClose={() => setActionItem(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filters: { padding: 12, gap: 8 },
  listContent: { paddingHorizontal: 12, paddingBottom: 90, gap: 10 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 6 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  docNum: { fontSize: 15, fontWeight: '700' },
  cpName: { fontSize: 15, fontWeight: '500' },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaText: { fontSize: 12, color: '#6B7280' },
  amount: { fontSize: 16, fontWeight: '800' },
});
