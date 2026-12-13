import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  Modal,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { RouteSheetService } from '../../../services/routeSheet.service';
import { RealizationService } from '../../../services/realization.service';
import { getErrorMessage } from '../../../services/api.client';
import { RouteSheet } from '../../../types/routeSheet';
import { Realization } from '../../../types/realization';
import { formatDate, formatMoney, toIsoDate } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SearchBar } from '../../../components/crm/SearchBar';
import { DateQuickFilter, getPresetDates } from '../../../components/crm/DateQuickFilter';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import { EmptyState, LoadingState, FloatingButton } from '../../../components/crm/CrmUI';

export default function RouteSheetsScreen() {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const defaultMonth = useMemo(() => getPresetDates('month'), []);
  const [startDate, setStartDate] = useState(defaultMonth.start);
  const [endDate, setEndDate] = useState(defaultMonth.end);
  const [search, setSearch] = useState('');
  const [sheets, setSheets] = useState<RouteSheet[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal Create/Edit
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [routeDate, setRouteDate] = useState(toIsoDate());
  const [driverName, setDriverName] = useState('');
  const [comment, setComment] = useState('');
  const [realStart, setRealStart] = useState(toIsoDate());
  const [realEnd, setRealEnd] = useState(toIsoDate());
  const [realSearch, setRealSearch] = useState('');
  const [availableReals, setAvailableReals] = useState<Realization[]>([]);
  const [selectedMap, setSelectedMap] = useState<Record<string, number>>({});
  const [loadingReals, setLoadingReals] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadSheets = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await RouteSheetService.getAll({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          search: search.trim() || undefined,
        });
        setSheets(data || []);
      } catch (err) {
        Alert.alert('Помилка', getErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [startDate, endDate, search]
  );

  useEffect(() => {
    loadSheets();
  }, [loadSheets]);

  const loadAvailableReals = useCallback(async (from: string, to: string) => {
    setLoadingReals(true);
    try {
      const data = await RealizationService.getAll({
        dateFrom: from || undefined,
        dateTo: to || undefined,
      });
      setAvailableReals((data || []).filter((r) => !r.isDeleted));
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoadingReals(false);
    }
  }, []);

  const openCreateModal = () => {
    const today = toIsoDate();
    setEditingId(null);
    setRouteDate(today);
    setDriverName('');
    setComment('');
    setSelectedMap({});
    setRealStart(today);
    setRealEnd(today);
    setRealSearch('');
    setModalVisible(true);
    loadAvailableReals(today, today);
  };

  const openEditModal = async (sheet: RouteSheet) => {
    try {
      const full = await RouteSheetService.getById(sheet.id);
      setEditingId(full.id);
      const d = full.date ? full.date.slice(0, 10) : toIsoDate();
      setRouteDate(d);
      setDriverName(full.driverName || '');
      setComment(full.comment || '');
      const map: Record<string, number> = {};
      (full.items || []).forEach((it) => {
        map[it.realizationId] = Number(it.clientPayment ?? it.realizationAmount ?? 0);
      });
      setSelectedMap(map);
      setRealStart(d);
      setRealEnd(d);
      setRealSearch('');
      setModalVisible(true);
      loadAvailableReals(d, d);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    }
  };

  const filteredReals = useMemo(() => {
    const q = realSearch.trim().toLowerCase();
    if (!q) return availableReals;
    return availableReals.filter(
      (r) =>
        (r.number || '').toLowerCase().includes(q) ||
        (r.counterpartyName || '').toLowerCase().includes(q) ||
        (r.counterpartyGroupName || '').toLowerCase().includes(q)
    );
  }, [availableReals, realSearch]);

  const toggleReal = (r: Realization) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[r.id] !== undefined) {
        delete next[r.id];
      } else {
        next[r.id] = Number(r.amount || 0);
      }
      return next;
    });
  };

  const handleSave = async () => {
    const ids = Object.keys(selectedMap);
    if (ids.length === 0) {
      Alert.alert('Помилка', 'Оберіть хоча б одну накладну');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        date: routeDate,
        driverName: driverName.trim() || undefined,
        comment: comment.trim() || undefined,
        status: 'SAVED',
        items: ids.map((realizationId, idx) => ({
          realizationId,
          clientPayment: Number(selectedMap[realizationId] || 0),
          sortOrder: idx,
        })),
      };
      if (editingId) {
        await RouteSheetService.update(editingId, payload);
      } else {
        await RouteSheetService.create(payload);
      }
      setModalVisible(false);
      loadSheets(true);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (sheet: RouteSheet) => {
    Alert.alert('Видалення', `Видалити маршрутний лист №${sheet.number}?`, [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Видалити',
        style: 'destructive',
        onPress: async () => {
          try {
            await RouteSheetService.delete(sheet.id);
            loadSheets(true);
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      },
    ]);
  };

  const selectedCount = Object.keys(selectedMap).length;
  const selectedPaymentTotal = Object.values(selectedMap).reduce((s, v) => s + Number(v || 0), 0);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Маршрутні листи" subtitle={`${sheets.length} док.`} onBack={nav.pop} />

      <View style={styles.filters}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Номер, водій, коментар..." />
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
          data={sheets}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadSheets(true);
              }}
            />
          }
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState icon="map-outline" title="Маршрутних листів немає" />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => openEditModal(item)}
            >
              <View style={styles.cardTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.docNum, { color: colors.text }]}>№ {item.number}</Text>
                  <StatusBadge status={item.status} />
                </View>
                <TouchableOpacity onPress={() => handleDelete(item)}>
                  <Ionicons name="trash-outline" size={18} color="#EF4444" />
                </TouchableOpacity>
              </View>

              <Text style={styles.metaText}>
                {formatDate(item.date)} • Водій: {item.driverName || 'Не вказано'} • Накладних:{' '}
                {item.itemCount ?? item.items?.length ?? 0}
              </Text>

              {item.comment ? <Text style={styles.commentText}>{item.comment}</Text> : null}

              <View style={styles.amountsRow}>
                <View>
                  <Text style={styles.miniLabel}>Сума накладних</Text>
                  <Text style={[styles.amountVal, { color: colors.text }]}>
                    {formatMoney(item.totalAmount)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.miniLabel}>Оплати клієнтів</Text>
                  <Text style={[styles.amountVal, { color: '#059669' }]}>
                    {formatMoney(item.totalPayment)}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      <FloatingButton onPress={openCreateModal} />

      {/* Create/Edit Route Sheet Modal */}
      <Modal visible={modalVisible} animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <ScreenHeader
            title={editingId ? 'Редагування маршруту' : 'Новий маршрутний лист'}
            subtitle={`Обрано: ${selectedCount} • Оплати: ${formatMoney(selectedPaymentTotal)}`}
            onBack={() => setModalVisible(false)}
          />

          <View style={styles.modalForm}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>Дата</Text>
                <TextInput
                  value={routeDate}
                  onChangeText={setRouteDate}
                  style={[
                    styles.input,
                    { color: colors.text, borderColor: colors.border, backgroundColor: colors.card },
                  ]}
                />
              </View>
              <View style={{ flex: 1.4 }}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>Водій</Text>
                <TextInput
                  value={driverName}
                  onChangeText={setDriverName}
                  placeholder="ПІБ водія"
                  placeholderTextColor="#9CA3AF"
                  style={[
                    styles.input,
                    { color: colors.text, borderColor: colors.border, backgroundColor: colors.card },
                  ]}
                />
              </View>
            </View>

            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder="Коментар до маршруту..."
              placeholderTextColor="#9CA3AF"
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.card },
              ]}
            />

            <DateQuickFilter
              startDate={realStart}
              endDate={realEnd}
              onChange={(s, e) => {
                setRealStart(s);
                setRealEnd(e);
                loadAvailableReals(s, e);
              }}
            />

            <SearchBar
              value={realSearch}
              onChangeText={setRealSearch}
              placeholder="Пошук накладної або клієнта..."
            />
          </View>

          {loadingReals ? (
            <LoadingState />
          ) : (
            <FlatList
              data={filteredReals}
              keyExtractor={(r) => r.id}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                const isSelected = selectedMap[item.id] !== undefined;
                return (
                  <View
                    style={[
                      styles.realRow,
                      {
                        backgroundColor: colors.card,
                        borderColor: isSelected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <TouchableOpacity
                      style={styles.realCheckArea}
                      onPress={() => toggleReal(item)}
                    >
                      <Ionicons
                        name={isSelected ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={isSelected ? colors.primary : '#9CA3AF'}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.realTitle, { color: colors.text }]}>
                          №{item.number} — {item.counterpartyName}
                        </Text>
                        <Text style={styles.metaText}>
                          {formatDate(item.date)} • Сума: {formatMoney(item.amount)}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    {isSelected && (
                      <View style={styles.paymentRow}>
                        <Text style={styles.miniLabel}>Оплата клієнта (₴):</Text>
                        <TextInput
                          value={String(selectedMap[item.id])}
                          onChangeText={(txt) =>
                            setSelectedMap((prev) => ({
                              ...prev,
                              [item.id]: parseFloat(txt.replace(',', '.')) || 0,
                            }))
                          }
                          keyboardType="decimal-pad"
                          style={[
                            styles.payInput,
                            {
                              color: colors.text,
                              borderColor: colors.border,
                              backgroundColor: isDark ? '#374151' : '#F9FAFB',
                            },
                          ]}
                        />
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}

          <View
            style={[
              styles.footerBar,
              { backgroundColor: colors.card, borderTopColor: colors.border },
            ]}
          >
            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.primary }]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>
                {saving ? 'Збереження...' : `Зберегти маршрутний лист (${selectedCount})`}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  metaText: { fontSize: 12, color: '#6B7280' },
  commentText: { fontSize: 12, color: '#6B7280', fontStyle: 'italic' },
  amountsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E7EB',
  },
  miniLabel: { fontSize: 11, color: '#6B7280' },
  amountVal: { fontSize: 15, fontWeight: '800' },
  modalForm: { padding: 12, gap: 8 },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  realRow: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.2,
    gap: 8,
  },
  realCheckArea: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  realTitle: { fontSize: 14, fontWeight: '600' },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 32,
  },
  payInput: {
    width: 120,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    textAlign: 'right',
    fontWeight: '700',
  },
  footerBar: {
    padding: 12,
    paddingBottom: 22,
    borderTopWidth: 1,
  },
  saveBtn: {
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
