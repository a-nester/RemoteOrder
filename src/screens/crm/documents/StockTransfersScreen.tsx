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
  StockTransferService,
  StockTransferDocument,
  StockTransferItem,
} from '../../../services/stockTransfer.service';
import { OrganizationService } from '../../../services/organization.service';
import { ProductsService } from '../../../services/products.service';
import { getErrorMessage } from '../../../services/api.client';
import { Warehouse } from '../../../types/warehouse';
import { Product } from '../../../types/product';
import { formatDate, formatMoney, toIsoDate } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { DateQuickFilter, getPresetDates } from '../../../components/crm/DateQuickFilter';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import {
  EmptyState,
  LoadingState,
  FloatingButton,
  SelectField,
} from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';
import { ProductPickerModal } from '../../../components/crm/ProductPickerModal';

export default function StockTransfersScreen() {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const defaultMonth = useMemo(() => getPresetDates('month'), []);
  const [startDate, setStartDate] = useState(defaultMonth.start);
  const [endDate, setEndDate] = useState(defaultMonth.end);
  const [statusFilter, setStatusFilter] = useState('');

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [docs, setDocs] = useState<StockTransferDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<StockTransferDocument | null>(null);
  const [docDate, setDocDate] = useState(toIsoDate());
  const [fromWhId, setFromWhId] = useState('');
  const [toWhId, setToWhId] = useState('');
  const [comment, setComment] = useState('');
  const [items, setItems] = useState<StockTransferItem[]>([]);
  const [stockMap, setStockMap] = useState<Record<string, number>>({});

  const [fromPicker, setFromPicker] = useState(false);
  const [toPicker, setToPicker] = useState(false);
  const [prodPicker, setProdPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await StockTransferService.getAll({
          status: statusFilter || undefined,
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
    [statusFilter, startDate, endDate]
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

  const loadStockForSource = async (whId: string) => {
    if (!whId) {
      setStockMap({});
      return;
    }
    try {
      const stock = await StockTransferService.getStockFill(whId);
      const map: Record<string, number> = {};
      (stock || []).forEach((s) => {
        map[s.productId] = Number(s.availableQty ?? s.quantity ?? 0);
      });
      setStockMap(map);
    } catch {
      setStockMap({});
    }
  };

  const openCreate = () => {
    setEditingDoc(null);
    setDocDate(toIsoDate());
    setFromWhId('');
    setToWhId('');
    setComment('');
    setItems([]);
    setStockMap({});
    setModalOpen(true);
  };

  const openEdit = async (doc: StockTransferDocument) => {
    if (!doc.id) return;
    try {
      const full = await StockTransferService.getById(doc.id);
      setEditingDoc(full);
      setDocDate(full.date ? full.date.slice(0, 10) : toIsoDate());
      setFromWhId(full.fromWarehouseId);
      setToWhId(full.toWarehouseId);
      setComment(full.comment || '');
      setItems(full.items || []);
      setModalOpen(true);
      loadStockForSource(full.fromWarehouseId);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    }
  };

  const handleAddProduct = (prod: Product, quantity: number, price: number) => {
    const avail = stockMap[prod.id];
    setItems((prev) => {
      const idx = prev.findIndex((x) => x.productId === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        const q = next[idx].quantity + quantity;
        next[idx] = { ...next[idx], quantity: q, price, total: Math.round(q * price * 100) / 100 };
        return next;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          unit: prod.unit || 'шт',
          quantity,
          availableQty: avail,
          price,
          total: Math.round(quantity * price * 100) / 100,
        },
      ];
    });
  };

  const handleSave = async (andPost: boolean) => {
    if (!fromWhId || !toWhId) {
      Alert.alert('Помилка', 'Оберіть склад відправник та склад отримувач');
      return;
    }
    if (fromWhId === toWhId) {
      Alert.alert('Помилка', 'Склади відправник та отримувач повинні відрізнятися');
      return;
    }
    const validItems = items.filter((i) => Number(i.quantity) > 0);
    if (validItems.length === 0) {
      Alert.alert('Помилка', 'Додайте хоча б один товар з кількістю > 0');
      return;
    }

    setSaving(true);
    try {
      const payload: Partial<StockTransferDocument> = {
        date: docDate ? new Date(docDate).toISOString() : new Date().toISOString(),
        fromWarehouseId: fromWhId,
        toWarehouseId: toWhId,
        comment,
        items: validItems.map((it) => ({
          productId: it.productId,
          quantity: Number(it.quantity),
          price: Number(it.price || 0),
        })),
      };
      let docId = editingDoc?.id;
      if (docId) {
        await StockTransferService.update(docId, payload);
      } else {
        const res = await StockTransferService.create(payload);
        docId = res.id;
      }
      if (andPost && docId) {
        await StockTransferService.postDocument(docId);
      }
      setModalOpen(false);
      loadData(true);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (doc: StockTransferDocument) => {
    if (!doc.id) return;
    Alert.alert('Видалення', `Видалити переміщення №${doc.number || ''}?`, [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Видалити',
        style: 'destructive',
        onPress: async () => {
          try {
            await StockTransferService.deleteDocument(doc.id!);
            loadData(true);
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      },
    ]);
  };

  const isReadOnly = editingDoc?.status === 'POSTED';
  const totalSum = items.reduce((s, it) => s + Number(it.quantity || 0) * Number(it.price || 0), 0);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Переміщення товарів" subtitle={`${docs.length} док.`} onBack={nav.pop} />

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
          {['', 'DRAFT', 'POSTED'].map((st) => {
            const active = statusFilter === st;
            return (
              <TouchableOpacity
                key={st || 'ALL'}
                onPress={() => setStatusFilter(st)}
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
            <EmptyState icon="swap-horizontal-outline" title="Переміщень не знайдено" />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => openEdit(item)}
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
              <Text style={[styles.routeText, { color: colors.text }]}>
                {item.fromWarehouseName || '—'} → {item.toWarehouseName || '—'}
              </Text>
              <View style={styles.rowBetween}>
                <Text style={styles.metaText}>{formatDate(item.date)}</Text>
                <Text style={[styles.amountVal, { color: colors.primary }]}>
                  {formatMoney(item.totalAmount)}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      <FloatingButton onPress={openCreate} />

      {/* Editor Modal */}
      <Modal visible={modalOpen} animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <ScreenHeader
            title={editingDoc ? `Переміщення №${editingDoc.number || ''}` : 'Нове переміщення'}
            subtitle={formatMoney(totalSum)}
            onBack={() => setModalOpen(false)}
            actions={
              !isReadOnly
                ? [{ icon: 'add-circle-outline', onPress: () => setProdPicker(true) }]
                : []
            }
          />

          <View style={styles.modalForm}>
            <SelectField
              label="Зі складу (відправник)"
              required
              disabled={!!editingDoc || isReadOnly}
              value={warehouses.find((w) => w.id === fromWhId)?.name}
              onPress={() => setFromPicker(true)}
            />
            <SelectField
              label="На склад (отримувач)"
              required
              disabled={isReadOnly}
              value={warehouses.find((w) => w.id === toWhId)?.name}
              onPress={() => setToPicker(true)}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={docDate}
                editable={!isReadOnly}
                onChangeText={setDocDate}
                placeholder="Дата"
                style={[
                  styles.input,
                  { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.card },
                ]}
              />
              <TextInput
                value={comment}
                editable={!isReadOnly}
                onChangeText={setComment}
                placeholder="Коментар"
                placeholderTextColor="#9CA3AF"
                style={[
                  styles.input,
                  { flex: 1.5, color: colors.text, borderColor: colors.border, backgroundColor: colors.card },
                ]}
              />
            </View>
          </View>

          <FlatList
            data={items}
            keyExtractor={(it, idx) => `${it.productId}-${idx}`}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <EmptyState title="Натисніть «+» зверху, щоб додати товари до переміщення" />
            }
            renderItem={({ item, index }) => {
              const avail = stockMap[item.productId] ?? item.availableQty;
              const overStock = avail !== undefined && item.quantity > avail;
              return (
                <View
                  style={[
                    styles.itemRow,
                    {
                      backgroundColor: colors.card,
                      borderColor: overStock ? '#EF4444' : colors.border,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemName, { color: colors.text }]}>
                      {item.productName || item.productId}
                    </Text>
                    <Text style={[styles.metaText, overStock && { color: '#EF4444' }]}>
                      {avail !== undefined ? `Доступно: ${avail} • ` : ''}
                      Собівартість: {formatMoney(item.price)}
                    </Text>
                  </View>
                  <TextInput
                    value={String(item.quantity)}
                    editable={!isReadOnly}
                    onChangeText={(txt) => {
                      const q = parseFloat(txt.replace(',', '.')) || 0;
                      setItems((prev) =>
                        prev.map((x, i) =>
                          i === index ? { ...x, quantity: q, total: q * Number(x.price || 0) } : x
                        )
                      );
                    }}
                    keyboardType="decimal-pad"
                    style={[
                      styles.qtyInput,
                      {
                        color: overStock ? '#EF4444' : colors.text,
                        borderColor: overStock ? '#EF4444' : colors.border,
                      },
                    ]}
                  />
                  {!isReadOnly && (
                    <TouchableOpacity onPress={() => setItems((p) => p.filter((_, i) => i !== index))}>
                      <Ionicons name="trash-outline" size={18} color="#EF4444" />
                    </TouchableOpacity>
                  )}
                </View>
              );
            }}
          />

          {!isReadOnly && (
            <View
              style={[
                styles.footerBar,
                { backgroundColor: colors.card, borderTopColor: colors.border },
              ]}
            >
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
                  {saving ? '...' : 'Провести переміщення'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <PickerModal
            visible={fromPicker}
            title="Зі складу"
            selectedValue={fromWhId}
            searchable={false}
            options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
            onSelect={(id) => {
              setFromWhId(id);
              if (toWhId === id) setToWhId('');
              loadStockForSource(id);
            }}
            onClose={() => setFromPicker(false)}
          />
          <PickerModal
            visible={toPicker}
            title="На склад"
            selectedValue={toWhId}
            searchable={false}
            options={warehouses
              .filter((w) => w.id !== fromWhId)
              .map((w) => ({ value: w.id, label: w.name }))}
            onSelect={setToWhId}
            onClose={() => setToPicker(false)}
          />
          <ProductPickerModal
            visible={prodPicker}
            products={products}
            stockMap={stockMap}
            onAddProduct={handleAddProduct}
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
  statusBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 },
  listContent: { paddingHorizontal: 12, paddingBottom: 90, gap: 10 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  docNum: { fontSize: 15, fontWeight: '700' },
  routeText: { fontSize: 15, fontWeight: '600' },
  metaText: { fontSize: 12, color: '#6B7280' },
  amountVal: { fontSize: 15, fontWeight: '800' },
  modalForm: { padding: 12, gap: 6 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  itemName: { fontSize: 14, fontWeight: '600' },
  qtyInput: {
    width: 72,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    textAlign: 'center',
    fontWeight: '700',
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
