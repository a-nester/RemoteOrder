import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useAuthStore, hasUserAccess } from '../../../store/auth.store';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { RealizationService } from '../../../services/realization.service';
import { getErrorMessage } from '../../../services/api.client';
import { Realization } from '../../../types/realization';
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

const STATUS_OPTIONS = [
  { key: 'ALL', label: 'Всі' },
  { key: 'DRAFT', label: 'Чернетка' },
  { key: 'POSTED', label: 'Проведено' },
  { key: 'CANCELED', label: 'Скасовано' },
];

export default function RealizationsListScreen() {
  const { colors, isDark } = useTheme();
  const user = useAuthStore((s) => s.user);
  const nav = useCrmNav();

  const defaultMonth = useMemo(() => getPresetDates('month'), []);
  const [startDate, setStartDate] = useState(defaultMonth.start);
  const [endDate, setEndDate] = useState(defaultMonth.end);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [cpFilter, setCpFilter] = useState<{ id: string; name: string } | null>(null);
  const [sortAsc, setSortAsc] = useState(false);

  const [items, setItems] = useState<Realization[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionItem, setActionItem] = useState<Realization | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkPosting, setBulkPosting] = useState(false);

  const canUnpost =
    user?.role === 'admin' || !!user?.permissions?.canUnpostRealization;

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await RealizationService.getAll({
          dateFrom: startDate || undefined,
          dateTo: endDate || undefined,
        });
        setItems((data || []).filter((r) => !r.isDeleted));
      } catch (err) {
        Alert.alert('Помилка', getErrorMessage(err, 'Не вдалося завантажити реалізації'));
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
    const list = items.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (cpFilter && r.counterpartyId !== cpFilter.id) return false;
      if (q) {
        const num = (r.number || '').toLowerCase();
        const cp = (r.counterpartyName || '').toLowerCase();
        if (!num.includes(q) && !cp.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const da = new Date(a.date).getTime();
      const db = new Date(b.date).getTime();
      return sortAsc ? da - db : db - da;
    });
  }, [items, statusFilter, cpFilter, search, sortAsc]);

  const totalSum = useMemo(
    () => filtered.reduce((acc, r) => acc + Number(r.amount || 0), 0),
    [filtered]
  );

  const draftItems = useMemo(
    () => filtered.filter((r) => r.status !== 'POSTED' && r.status !== 'CANCELED'),
    [filtered]
  );

  const selectedDrafts = useMemo(
    () => draftItems.filter((r) => selectedIds.has(r.id)),
    [draftItems, selectedIds]
  );

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllDrafts = () => {
    if (selectedDrafts.length === draftItems.length && draftItems.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(draftItems.map((d) => d.id)));
    }
  };

  const handleBulkPost = () => {
    const ids = selectedDrafts.map((d) => d.id);
    if (ids.length === 0 || bulkPosting) return;
    Alert.alert(
      'Масове проведення',
      `Провести ${ids.length} обраних накладних? Це спише товари зі складу.`,
      [
        { text: 'Скасувати', style: 'cancel' },
        {
          text: 'Провести',
          onPress: async () => {
            setBulkPosting(true);
            try {
              const res = await RealizationService.bulkPostRealizations(ids);
              setSelectedIds(new Set());
              setSelectMode(false);
              await loadData(true);
              if (res.failed.length === 0) {
                Alert.alert('Готово', `Успішно проведено накладних: ${res.posted.length}`);
              } else {
                const errLines = res.failed
                  .slice(0, 6)
                  .map((f) => `• №${f.number} (${f.counterpartyName}): ${f.error}`)
                  .join('\n');
                Alert.alert(
                  `Проведено: ${res.posted.length}, помилок: ${res.failed.length}`,
                  errLines
                );
              }
            } catch (err) {
              Alert.alert('Помилка', getErrorMessage(err, 'Не вдалося провести накладні'));
            } finally {
              setBulkPosting(false);
            }
          },
        },
      ]
    );
  };

  const handlePost = async (item: Realization) => {
    try {
      await RealizationService.postRealization(item.id);
      Alert.alert('Успіх', `Реалізацію №${item.number} проведено`);
      loadData(true);
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.code === 'INSUFFICIENT_STOCK' && Array.isArray(data?.details)) {
        const msg = data.details
          .map((d: any) => `• ${d.productName}: потрібно ${d.needed}, не вистачає ${d.missing}`)
          .join('\n');
        Alert.alert('Недостатньо залишків на складі', msg);
      } else {
        Alert.alert('Помилка проведення', getErrorMessage(err));
      }
    }
  };

  const handleUnpost = async (item: Realization) => {
    try {
      await RealizationService.unpostRealization(item.id);
      Alert.alert('Успіх', `Проведення №${item.number} скасовано`);
      loadData(true);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    }
  };

  const handleDelete = (item: Realization) => {
    Alert.alert('Видалення реалізації', `Видалити реалізацію №${item.number}?`, [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Видалити',
        style: 'destructive',
        onPress: async () => {
          try {
            await RealizationService.deleteRealization(item.id);
            loadData(true);
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      },
    ]);
  };

  const getSheetActions = (item: Realization): SheetAction[] => {
    const actions: SheetAction[] = [
      {
        label: 'Переглянути деталі',
        icon: 'eye-outline',
        onPress: () => nav.push({ name: 'RealizationDetails', id: item.id }),
      },
    ];
    if (item.status !== 'POSTED') {
      actions.push({
        label: 'Редагувати',
        icon: 'create-outline',
        onPress: () => nav.push({ name: 'RealizationForm', id: item.id }),
      });
      actions.push({
        label: 'Провести документ',
        icon: 'checkmark-circle-outline',
        color: '#059669',
        onPress: () => handlePost(item),
      });
    } else if (canUnpost) {
      actions.push({
        label: 'Скасувати проведення',
        icon: 'return-up-back-outline',
        color: '#D97706',
        onPress: () => handleUnpost(item),
      });
    }
    if (hasUserAccess(user, 'finance', 'transactions')) {
      actions.push({
        label: 'Внести оплату',
        icon: 'cash-outline',
        color: '#059669',
        onPress: () =>
          nav.push({
            name: 'CashTransactions',
            prefillCounterpartyId: item.counterpartyId,
            prefillAmount: Number(item.amount || 0),
            prefillType: 'INCOME',
          }),
      });
    }
    actions.push({
      label: 'Копіювати реалізацію',
      icon: 'copy-outline',
      onPress: () => nav.push({ name: 'RealizationForm', copyFromId: item.id }),
    });
    if (hasUserAccess(user, 'documents', 'buyerReturns')) {
      actions.push({
        label: 'Створити повернення покупця',
        icon: 'return-down-back-outline',
        onPress: () => nav.push({ name: 'BuyerReturnForm', fromRealizationId: item.id }),
      });
    }
    actions.push({
      label: 'Фільтр за цим контрагентом',
      icon: 'funnel-outline',
      onPress: () =>
        setCpFilter({ id: item.counterpartyId, name: item.counterpartyName || 'Клієнт' }),
    });
    if (item.status !== 'POSTED') {
      actions.push({
        label: 'Видалити',
        icon: 'trash-outline',
        destructive: true,
        onPress: () => handleDelete(item),
      });
    }
    return actions;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Реалізації"
        subtitle={`${filtered.length} док. • ${formatMoney(totalSum)}`}
        onBack={nav.pop}
        actions={[
          {
            icon: selectMode ? 'close-outline' : 'checkbox-outline',
            onPress: () => {
              if (selectMode) {
                setSelectMode(false);
                setSelectedIds(new Set());
              } else {
                setSelectMode(true);
              }
            },
          },
          {
            icon: sortAsc ? 'arrow-up-outline' : 'arrow-down-outline',
            onPress: () => setSortAsc((v) => !v),
          },
          {
            icon: 'map-outline',
            onPress: () => nav.push({ name: 'RouteSheets' }),
          },
        ]}
      />

      <View style={styles.filtersWrap}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Номер або клієнт..." />
        <DateQuickFilter
          startDate={startDate}
          endDate={endDate}
          onChange={(s, e) => {
            setStartDate(s);
            setEndDate(e);
          }}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statusRow}
        >
          {STATUS_OPTIONS.map((opt) => {
            const active = statusFilter === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                onPress={() => setStatusFilter(opt.key)}
                style={[
                  styles.statusChip,
                  {
                    backgroundColor: active
                      ? colors.primary
                      : isDark
                      ? '#374151'
                      : '#E5E7EB',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusChipText,
                    { color: active ? '#FFFFFF' : colors.text },
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {cpFilter && (
          <View style={styles.activeFilterChip}>
            <Text style={styles.activeFilterText} numberOfLines={1}>
              Клієнт: {cpFilter.name}
            </Text>
            <TouchableOpacity onPress={() => setCpFilter(null)}>
              <Ionicons name="close-circle" size={18} color="#4338CA" />
            </TouchableOpacity>
          </View>
        )}

        {selectMode && (
          <View style={styles.bulkBar}>
            <TouchableOpacity onPress={toggleSelectAllDrafts} style={styles.bulkSelectAllBtn}>
              <Ionicons
                name={
                  draftItems.length > 0 && selectedDrafts.length === draftItems.length
                    ? 'checkbox'
                    : 'square-outline'
                }
                size={20}
                color="#059669"
              />
              <Text style={styles.bulkSelectAllText}>
                Всі чернетки ({selectedDrafts.length}/{draftItems.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={selectedDrafts.length === 0 || bulkPosting}
              onPress={handleBulkPost}
              style={[
                styles.bulkPostBtn,
                (selectedDrafts.length === 0 || bulkPosting) && { opacity: 0.5 },
              ]}
            >
              <Text style={styles.bulkPostBtnText}>
                {bulkPosting ? 'Проведення...' : `Провести (${selectedDrafts.length})`}
              </Text>
            </TouchableOpacity>
          </View>
        )}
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
            <EmptyState
              icon="receipt-outline"
              title="Реалізацій не знайдено"
              subtitle="Спробуйте змінити період або створити новий документ"
            />
          }
          renderItem={({ item }) => {
            const isDraft = item.status !== 'POSTED' && item.status !== 'CANCELED';
            const isSelected = isDraft && selectedIds.has(item.id);
            return (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => {
                if (selectMode) {
                  if (isDraft) toggleSelectItem(item.id);
                } else {
                  nav.push({ name: 'RealizationDetails', id: item.id });
                }
              }}
              onLongPress={() => setActionItem(item)}
              style={[
                styles.card,
                {
                  backgroundColor: isSelected ? (isDark ? '#064E3B' : '#ECFDF5') : colors.card,
                  borderColor: isSelected ? '#059669' : colors.border,
                  opacity: selectMode && !isDraft ? 0.55 : 1,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <View style={styles.docNumRow}>
                  {selectMode && isDraft && (
                    <Ionicons
                      name={isSelected ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={isSelected ? '#059669' : '#9CA3AF'}
                    />
                  )}
                  <Text style={[styles.docNum, { color: colors.text }]}>
                    № {item.number || item.id.slice(0, 8)}
                  </Text>
                  <StatusBadge status={item.status} />
                </View>
                <TouchableOpacity
                  onPress={() => setActionItem(item)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="ellipsis-vertical" size={18} color="#6B7280" />
                </TouchableOpacity>
              </View>

              <Text style={[styles.cpName, { color: colors.text }]} numberOfLines={1}>
                {item.counterpartyName || 'Без контрагента'}
              </Text>

              <View style={styles.cardBottom}>
                <View style={styles.metaLeft}>
                  <Text style={styles.metaText}>{formatDate(item.date)}</Text>
                  {item.salesType ? (
                    <Text style={styles.salesTypeTag}>{item.salesType}</Text>
                  ) : null}
                </View>
                <Text style={[styles.amount, { color: colors.primary }]}>
                  {formatMoney(item.amount, item.currency === 'UAH' || !item.currency ? '₴' : item.currency)}
                </Text>
              </View>
            </TouchableOpacity>
            );
          }}
        />
      )}

      <FloatingButton onPress={() => nav.push({ name: 'RealizationForm' })} />

      <ActionSheetModal
        visible={!!actionItem}
        title={actionItem ? `Реалізація №${actionItem.number}` : ''}
        actions={actionItem ? getSheetActions(actionItem) : []}
        onClose={() => setActionItem(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filtersWrap: { padding: 12, gap: 8 },
  statusRow: { gap: 6 },
  statusChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  statusChipText: { fontSize: 12, fontWeight: '600' },
  activeFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: '#E0E7FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  activeFilterText: { fontSize: 12, fontWeight: '600', color: '#4338CA' },
  listContent: { paddingHorizontal: 12, paddingBottom: 90, gap: 10 },
  card: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  docNumRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  docNum: { fontSize: 15, fontWeight: '700' },
  cpName: { fontSize: 15, fontWeight: '500' },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  metaLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: { fontSize: 12, color: '#6B7280' },
  salesTypeTag: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4F46E5',
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  amount: { fontSize: 16, fontWeight: '800' },
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  bulkSelectAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bulkSelectAllText: { fontSize: 13, fontWeight: '600', color: '#065F46' },
  bulkPostBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  bulkPostBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
