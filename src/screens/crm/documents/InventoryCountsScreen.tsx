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
import {
  InventoryCountService,
  InventoryCountDocument,
  InventoryCountItem,
} from '../../../services/inventoryCount.service';
import { OrganizationService } from '../../../services/organization.service';
import { ProductsService } from '../../../services/products.service';
import { getErrorMessage } from '../../../services/api.client';
import { Warehouse } from '../../../types/warehouse';
import { Product } from '../../../types/product';
import { formatDate, formatMoney, toIsoDate } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SearchBar } from '../../../components/crm/SearchBar';
import { DateQuickFilter, getPresetDates } from '../../../components/crm/DateQuickFilter';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import {
  EmptyState,
  LoadingState,
  FloatingButton,
  SelectField,
  KpiCard,
} from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';
import { ProductPickerModal } from '../../../components/crm/ProductPickerModal';

export default function InventoryCountsScreen() {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const defaultMonth = useMemo(() => getPresetDates('month'), []);
  const [startDate, setStartDate] = useState(defaultMonth.start);
  const [endDate, setEndDate] = useState(defaultMonth.end);
  const [filterWhId, setFilterWhId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [docs, setDocs] = useState<InventoryCountDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [whFilterModal, setWhFilterModal] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<InventoryCountDocument | null>(null);
  const [docWhId, setDocWhId] = useState('');
  const [docComment, setDocComment] = useState('');
  const [docItems, setDocItems] = useState<InventoryCountItem[]>([]);
  const [itemSearch, setItemSearch] = useState('');
  const [modalWhPicker, setModalWhPicker] = useState(false);
  const [prodPicker, setProdPicker] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await InventoryCountService.getAll({
          warehouseId: filterWhId || undefined,
          status: filterStatus || undefined,
          dateFrom: startDate || undefined,
          dateTo: endDate || undefined,
        });
        setDocs(data || []);
      } catch (err) {
        Alert.alert('Помилка', getErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filterWhId, filterStatus, startDate, endDate]
  );

  useEffect(() => {
    OrganizationService.getWarehouses().then(setWarehouses).catch(() => {});
    ProductsService.fetchProducts()
      .then((r) => setProducts(r.products || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingDoc(null);
    setDocWhId('');
    setDocComment('');
    setDocItems([]);
    setItemSearch('');
    setModalOpen(true);
  };

  const openDoc = async (doc: InventoryCountDocument) => {
    if (!doc.id) return;
    setModalOpen(true);
    setLoadingItems(true);
    setItemSearch('');
    try {
      const full = await InventoryCountService.getById(doc.id);
      setEditingDoc(full);
      setDocWhId(full.warehouseId);
      setDocComment(full.comment || '');
      setDocItems(full.items || []);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
      setModalOpen(false);
    } finally {
      setLoadingItems(false);
    }
  };

  const handleSelectWarehouse = async (whId: string) => {
    setDocWhId(whId);
    if (!editingDoc && whId) {
      setLoadingItems(true);
      try {
        const stock = await InventoryCountService.getStockFill(whId);
        setDocItems(
          (stock || []).map((s) => ({
            ...s,
            accountingQty: Number(s.accountingQty || 0),
            actualQty: Number(s.accountingQty || 0),
            price: Number(s.price || 0),
          }))
        );
      } catch (err) {
        Alert.alert('Помилка', getErrorMessage(err));
      } finally {
        setLoadingItems(false);
      }
    }
  };

  const handleAddManualProduct = (prod: Product, qty: number, price: number) => {
    if (docItems.some((i) => i.productId === prod.id)) {
      Alert.alert('Увага', 'Цей товар вже є у списку інвентаризації');
      return;
    }
    setDocItems((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        unit: prod.unit || 'шт',
        accountingQty: 0,
        actualQty: qty,
        price,
      },
    ]);
  };

  const updateActualQty = (productId: string, raw: string) => {
    const val = Math.max(0, parseFloat(raw.replace(',', '.')) || 0);
    setDocItems((prev) =>
      prev.map((it) => (it.productId === productId ? { ...it, actualQty: val } : it))
    );
  };

  const totals = useMemo(() => {
    let accounting = 0;
    let actual = 0;
    let surplus = 0;
    let shortage = 0;
    docItems.forEach((it) => {
      const acc = Number(it.accountingQty || 0);
      const act = Number(it.actualQty || 0);
      const p = Number(it.price || 0);
      accounting += acc * p;
      actual += act * p;
      const diff = (act - acc) * p;
      if (diff > 0) surplus += diff;
      else if (diff < 0) shortage += Math.abs(diff);
    });
    return { accounting, actual, surplus, shortage };
  }, [docItems]);

  const filteredModalItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return docItems;
    return docItems.filter(
      (i) =>
        (i.productName || '').toLowerCase().includes(q) ||
        (i.productCode || '').toLowerCase().includes(q)
    );
  }, [docItems, itemSearch]);

  const isReadOnly = editingDoc?.status === 'POSTED';

  const handleSave = async (andPost: boolean) => {
    if (!docWhId) {
      Alert.alert('Помилка', 'Оберіть склад');
      return;
    }
    setSaving(true);
    try {
      const payload: Partial<InventoryCountDocument> = {
        date: editingDoc?.date || toIsoDate(),
        warehouseId: docWhId,
        comment: docComment,
        items: docItems.map((it) => ({
          productId: it.productId,
          accountingQty: Number(it.accountingQty || 0),
          actualQty: Number(it.actualQty || 0),
          price: Number(it.price || 0),
        })),
      };
      let docId = editingDoc?.id;
      if (docId) {
        await InventoryCountService.update(docId, payload);
      } else {
        const created = await InventoryCountService.create(payload);
        docId = created.id;
      }
      if (andPost && docId) {
        await InventoryCountService.postDocument(docId);
      }
      setModalOpen(false);
      loadData(true);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUnpost = async () => {
    if (!editingDoc?.id) return;
    setSaving(true);
    try {
      await InventoryCountService.unpostDocument(editingDoc.id);
      setModalOpen(false);
      loadData(true);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (doc: InventoryCountDocument) => {
    if (!doc.id) return;
    Alert.alert('Видалення', `Видалити інвентаризацію №${doc.number || ''}?`, [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Видалити',
        style: 'destructive',
        onPress: async () => {
          try {
            await InventoryCountService.deleteDocument(doc.id!);
            loadData(true);
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Інвентаризація складу"
        subtitle={`${docs.length} док.`}
        onBack={nav.pop}
        actions={[{ icon: 'refresh-outline', onPress: () => loadData() }]}
      />

      <View style={styles.filters}>
        <DateQuickFilter
          startDate={startDate}
          endDate={endDate}
          onChange={(s, e) => {
            setStartDate(s);
            setEndDate(e);
          }}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            style={[styles.filterPill, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => setWhFilterModal(true)}
          >
            <Text style={{ color: colors.text, fontSize: 13 }} numberOfLines={1}>
              Склад: {warehouses.find((w) => w.id === filterWhId)?.name || 'Всі'}
            </Text>
            <Ionicons name="chevron-down" size={16} color="#6B7280" />
          </TouchableOpacity>
          {['', 'DRAFT', 'POSTED'].map((st) => {
            const active = filterStatus === st;
            return (
              <TouchableOpacity
                key={st || 'ALL'}
                onPress={() => setFilterStatus(st)}
                style={[
                  styles.statusBtn,
                  {
                    backgroundColor: active
                      ? colors.primary
                      : isDark
                      ? '#374151'
                      : '#E5E7EB',
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFF' : colors.text, fontSize: 12, fontWeight: '600' }}>
                  {st === '' ? 'Всі' : st === 'DRAFT' ? 'Чернетка' : 'Проведено'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {loading ? (
        <LoadingState />
      ) : (
        <FlatList
          data={docs}
          keyExtractor={(d, i) => d.id || String(i)}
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
            <EmptyState icon="clipboard-outline" title="Документів інвентаризації немає" />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => openDoc(item)}
            >
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.docNum, { color: colors.text }]}>№ {item.number || '—'}</Text>
                  <StatusBadge status={item.status} />
                </View>
                {item.status !== 'POSTED' && (
                  <TouchableOpacity onPress={() => handleDelete(item)}>
                    <Ionicons name="trash-outline" size={18} color="#EF4444" />
                  </TouchableOpacity>
                )}
              </View>
              <Text style={styles.metaText}>
                {formatDate(item.date)} • {item.warehouseName || 'Склад'}
              </Text>
              <View style={styles.metricsGrid}>
                <Text style={styles.miniMetric}>Облік: {formatMoney(item.totalAccountingAmount)}</Text>
                <Text style={styles.miniMetric}>Факт: {formatMoney(item.totalActualAmount)}</Text>
                <Text style={[styles.miniMetric, { color: '#059669' }]}>
                  Лишок: +{formatMoney(item.totalSurplusAmount)}
                </Text>
                <Text style={[styles.miniMetric, { color: '#DC2626' }]}>
                  Нестача: -{formatMoney(item.totalShortageAmount)}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      <FloatingButton onPress={openCreate} />

      <PickerModal
        visible={whFilterModal}
        title="Фільтр по складу"
        selectedValue={filterWhId}
        allowClear
        clearLabel="Всі склади"
        searchable={false}
        options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
        onSelect={setFilterWhId}
        onClose={() => setWhFilterModal(false)}
      />

      {/* Editor Modal */}
      <Modal visible={modalOpen} animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <ScreenHeader
            title={
              editingDoc ? `Інвентаризація №${editingDoc.number || ''}` : 'Нова інвентаризація'
            }
            onBack={() => setModalOpen(false)}
            actions={
              !isReadOnly
                ? [{ icon: 'add-circle-outline', onPress: () => setProdPicker(true) }]
                : []
            }
          />

          <View style={styles.modalTop}>
            <SelectField
              label="Склад"
              required
              disabled={!!editingDoc || isReadOnly}
              value={warehouses.find((w) => w.id === docWhId)?.name}
              onPress={() => setModalWhPicker(true)}
            />

            <View style={styles.kpiGrid}>
              <KpiCard label="Облік" value={formatMoney(totals.accounting)} />
              <KpiCard label="Факт" value={formatMoney(totals.actual)} />
            </View>
            <View style={styles.kpiGrid}>
              <KpiCard label="Лишки" value={`+${formatMoney(totals.surplus)}`} accentColor="#059669" />
              <KpiCard label="Нестачі" value={`-${formatMoney(totals.shortage)}`} accentColor="#DC2626" />
            </View>

            <SearchBar value={itemSearch} onChangeText={setItemSearch} placeholder="Пошук товару..." />
          </View>

          {loadingItems ? (
            <LoadingState />
          ) : (
            <FlatList
              data={filteredModalItems}
              keyExtractor={(it) => it.productId}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <EmptyState title="Оберіть склад для завантаження залишків" />
              }
              renderItem={({ item }) => {
                const diff = Number(item.actualQty || 0) - Number(item.accountingQty || 0);
                const diffColor = diff > 0 ? '#059669' : diff < 0 ? '#DC2626' : '#6B7280';
                return (
                  <View
                    style={[
                      styles.itemRow,
                      { backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemName, { color: colors.text }]}>
                        {item.productName || item.productId}
                      </Text>
                      <Text style={styles.metaText}>
                        Облік: {item.accountingQty} {item.unit || 'шт'} • Ціна:{' '}
                        {formatMoney(item.price)}
                      </Text>
                      <Text style={[styles.diffText, { color: diffColor }]}>
                        Різниця: {diff > 0 ? '+' : ''}
                        {diff.toFixed(3).replace(/\.?0+$/, '')} (
                        {formatMoney(diff * Number(item.price || 0))})
                      </Text>
                    </View>
                    <View style={{ width: 92 }}>
                      <Text style={styles.miniLabel}>Факт</Text>
                      <TextInput
                        value={String(item.actualQty)}
                        editable={!isReadOnly}
                        onChangeText={(v) => updateActualQty(item.productId, v)}
                        keyboardType="decimal-pad"
                        style={[
                          styles.qtyInput,
                          {
                            color: colors.text,
                            borderColor: colors.border,
                            backgroundColor: isDark ? '#374151' : '#F9FAFB',
                          },
                        ]}
                      />
                    </View>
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
            {isReadOnly ? (
              <TouchableOpacity
                style={[styles.btnPrimary, { backgroundColor: '#D97706' }]}
                onPress={handleUnpost}
                disabled={saving}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>Скасувати проведення</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={[styles.btnOutline, { borderColor: colors.primary }]}
                  onPress={() => handleSave(false)}
                  disabled={saving}
                >
                  <Text style={{ color: colors.primary, fontWeight: '700' }}>Чернетка</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btnPrimary, { backgroundColor: '#059669' }]}
                  onPress={() => handleSave(true)}
                  disabled={saving}
                >
                  <Text style={{ color: '#FFF', fontWeight: '700' }}>
                    {saving ? '...' : 'Провести інвентаризацію'}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          <PickerModal
            visible={modalWhPicker}
            title="Оберіть склад"
            selectedValue={docWhId}
            searchable={false}
            options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
            onSelect={handleSelectWarehouse}
            onClose={() => setModalWhPicker(false)}
          />
          <ProductPickerModal
            visible={prodPicker}
            products={products}
            onAddProduct={handleAddManualProduct}
            onClose={() => setProdPicker(false)}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filters: { padding: 12, gap: 8 },
  filterPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  statusBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, justifyContent: 'center' },
  listContent: { paddingHorizontal: 12, paddingBottom: 90, gap: 10 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  docNum: { fontSize: 15, fontWeight: '700' },
  metaText: { fontSize: 12, color: '#6B7280' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  miniMetric: { fontSize: 12, fontWeight: '600', color: '#4B5563' },
  modalTop: { padding: 12, gap: 8 },
  kpiGrid: { flexDirection: 'row', gap: 8 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  itemName: { fontSize: 14, fontWeight: '600' },
  diffText: { fontSize: 12, fontWeight: '700', marginTop: 3 },
  miniLabel: { fontSize: 11, color: '#6B7280', marginBottom: 3, textAlign: 'center' },
  qtyInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: 15,
  },
  footerBar: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    paddingBottom: 22,
    borderTopWidth: 1,
  },
  btnOutline: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 10, borderWidth: 1.5 },
  btnPrimary: { flex: 1.4, alignItems: 'center', paddingVertical: 12, borderRadius: 10 },
});
