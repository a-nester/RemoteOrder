import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { RealizationService } from '../../../services/realization.service';
import { CounterpartyService } from '../../../services/counterparty.service';
import { OrganizationService } from '../../../services/organization.service';
import { ProductsService } from '../../../services/products.service';
import { PriceTypesService } from '../../../services/priceTypes.service';
import { ClientPriceDocumentsService } from '../../../services/clientPriceDocuments.service';
import { ReportsService } from '../../../services/reports.service';
import { getErrorMessage } from '../../../services/api.client';
import { Counterparty } from '../../../types/counterparty';
import { Warehouse } from '../../../types/warehouse';
import { Product } from '../../../types/product';
import { PriceType } from '../../../types/priceType';
import { ActiveClientDiscount } from '../../../types/clientPriceDocument';
import {
  getEffectiveProductPrice,
  formatMoney,
  toIsoDate,
} from '../../../utils/price.utils';
import {
  calculateVatDocumentTotals,
  priceNoVatToWithVat,
  round2,
} from '../../../utils/vat.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SelectField, LoadingState } from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';
import { ProductPickerModal } from '../../../components/crm/ProductPickerModal';

interface LineItem {
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  price: number;
  total: number;
  isPriceMissing?: boolean;
}

const SALES_TYPES = ['Готівковий', 'р/р ФОП', 'з ПДВ'];

interface Props {
  id?: string;
  copyFromId?: string;
}

export default function RealizationFormScreen({ id, copyFromId }: Props) {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [counterparties, setCounterparties] = useState<Counterparty[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [priceTypes, setPriceTypes] = useState<PriceType[]>([]);
  const [discountsMap, setDiscountsMap] = useState<Record<string, ActiveClientDiscount>>({});
  const [stockMap, setStockMap] = useState<Record<string, number>>({});

  // Form fields
  const [date, setDate] = useState(toIsoDate());
  const [counterpartyId, setCounterpartyId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [salesType, setSalesType] = useState('Готівковий');
  const [priceIncludesVat, setPriceIncludesVat] = useState(true);
  const [comment, setComment] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);

  // Modals
  const [cpModal, setCpModal] = useState(false);
  const [whModal, setWhModal] = useState(false);
  const [prodModal, setProdModal] = useState(false);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const [cps, whs, prodRes, pts] = await Promise.all([
          CounterpartyService.getAll().catch(() => []),
          OrganizationService.getWarehouses().catch(() => []),
          ProductsService.fetchProducts().catch(() => ({ products: [] })),
          PriceTypesService.fetchPriceTypes().catch(() => []),
        ]);
        if (!mounted) return;
        setCounterparties(cps);
        setWarehouses(whs);
        setProducts(prodRes.products || []);
        setPriceTypes(pts);

        const sourceId = id || copyFromId;
        if (sourceId) {
          const doc = await RealizationService.getById(sourceId);
          if (!mounted) return;
          setCounterpartyId(doc.counterpartyId || '');
          setWarehouseId(doc.warehouseId || whs[0]?.id || '');
          setSalesType(doc.salesType || 'Готівковий');
          const docPriceIncludesVat = doc.priceIncludesVat !== false;
          setPriceIncludesVat(docPriceIncludesVat);
          setComment(copyFromId ? '' : doc.comment || '');
          setDate(copyFromId ? toIsoDate() : (doc.date ? doc.date.slice(0, 10) : toIsoDate()));
          setItems(
            (doc.items || []).map((it) => {
              const qty = Number(it.quantity || 0);
              const price = !docPriceIncludesVat
                ? Number(it.priceNoVat ?? it.price ?? 0)
                : Number(it.price || 0);
              const total = !docPriceIncludesVat
                ? Number(it.totalNoVat ?? round2(qty * price))
                : Number(it.total || 0);
              return {
                productId: it.productId,
                productName: it.productName || it.productId,
                unit: it.unit || 'шт',
                quantity: qty,
                price,
                total,
              };
            })
          );
        } else if (whs.length > 0) {
          setWarehouseId(whs[0].id);
        }
      } catch (err) {
        Alert.alert('Помилка', getErrorMessage(err));
      } finally {
        if (mounted) setLoading(false);
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [id, copyFromId]);

  const selectedCp = useMemo(
    () => counterparties.find((c) => c.id === counterpartyId),
    [counterparties, counterpartyId]
  );

  const selectedWh = useMemo(
    () => warehouses.find((w) => w.id === warehouseId),
    [warehouses, warehouseId]
  );

  const selectedPriceType = useMemo(() => {
    if (!selectedCp?.priceTypeId) return undefined;
    return priceTypes.find((p) => String(p.id) === String(selectedCp.priceTypeId));
  }, [selectedCp, priceTypes]);

  const priceSlug = useMemo(() => {
    return selectedPriceType?.slug || 'standard';
  }, [selectedPriceType]);

  // Load client discounts when counterparty changes (SQLite first, then live refresh)
  useEffect(() => {
    if (!counterpartyId) {
      setDiscountsMap({});
      return;
    }
    setDiscountsMap(ClientPriceDocumentsService.getCachedDiscountsMap(counterpartyId));
    ClientPriceDocumentsService.fetchActiveDiscounts(counterpartyId)
      .then((list) => {
        const map: Record<string, ActiveClientDiscount> = {};
        (list || []).forEach((d) => {
          if (d.productId) {
            const key = String(d.productId);
            map[key] = d;
            map[key.toLowerCase()] = d;
          }
        });
        setDiscountsMap(map);
      })
      .catch(() => {});
  }, [counterpartyId]);

  // Load stock map for warehouse
  useEffect(() => {
    if (!warehouseId) return;
    ReportsService.getStockBalances(toIsoDate(), warehouseId)
      .then((rows) => {
        const map: Record<string, number> = {};
        (rows || []).forEach((r) => {
          map[String(r.productId)] = Number(r.balance || 0);
        });
        setStockMap(map);
      })
      .catch(() => {});
  }, [warehouseId]);

  const handleSelectCounterparty = (cpId: string) => {
    setCounterpartyId(cpId);
    const cp = counterparties.find((c) => c.id === cpId);
    if (cp) {
      if (cp.defaultSalesType) setSalesType(cp.defaultSalesType);
      if (cp.warehouseId) setWarehouseId(cp.warehouseId);
      const pt = cp.priceTypeId
        ? priceTypes.find((p) => String(p.id) === String(cp.priceTypeId))
        : undefined;
      setPriceIncludesVat(!pt?.isVat);
    }
  };

  const recalculatePrices = () => {
    const nextPriceIncludesVat = !selectedPriceType?.isVat;
    setPriceIncludesVat(nextPriceIncludesVat);
    if (items.length === 0) return;
    setItems((prev) =>
      prev.map((it) => {
        const prod = products.find((p) => p.id === it.productId);
        if (!prod) return it;
        const eff = getEffectiveProductPrice(prod, priceSlug, discountsMap);
        return {
          ...it,
          price: eff.price,
          total: round2(it.quantity * eff.price),
          isPriceMissing: eff.isPriceMissing,
        };
      })
    );
    Alert.alert('Готово', 'Ціни оновлено згідно типу ціни та знижок клієнта');
  };

  const handleAddProduct = (prod: Product, quantity: number, price: number) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id);
      if (idx >= 0) {
        const updated = [...prev];
        const newQty = updated[idx].quantity + quantity;
        updated[idx] = {
          ...updated[idx],
          quantity: newQty,
          price,
          total: Math.round(newQty * price * 100) / 100,
        };
        return updated;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          unit: prod.unit || 'шт',
          quantity,
          price,
          total: Math.round(quantity * price * 100) / 100,
        },
      ];
    });
  };

  const updateItemField = (index: number, field: 'quantity' | 'price', raw: string) => {
    const val = parseFloat(raw.replace(',', '.')) || 0;
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== index) return it;
        const nextQty = field === 'quantity' ? val : it.quantity;
        const nextPrice = field === 'price' ? val : it.price;
        return {
          ...it,
          quantity: nextQty,
          price: nextPrice,
          total: Math.round(nextQty * nextPrice * 100) / 100,
          isPriceMissing: false,
        };
      })
    );
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const isNetVatMode = !priceIncludesVat;

  const vatTotals = useMemo(
    () => (isNetVatMode ? calculateVatDocumentTotals(items) : null),
    [isNetVatMode, items]
  );

  const totalAmount = useMemo(
    () =>
      isNetVatMode && vatTotals
        ? vatTotals.totalWithVat
        : round2(items.reduce((sum, it) => sum + Number(it.total || 0), 0)),
    [isNetVatMode, vatTotals, items]
  );

  const handleSave = async (andPost: boolean) => {
    if (!counterpartyId) {
      Alert.alert('Помилка', 'Оберіть контрагента');
      return;
    }
    if (!warehouseId) {
      Alert.alert('Помилка', 'Оберіть склад');
      return;
    }
    if (andPost && items.some((it) => it.isPriceMissing)) {
      Alert.alert('Помилка', 'Неможливо провести документ: є товари без ціни');
      return;
    }

    const doSubmit = async () => {
      setSaving(true);
      try {
        const payloadItems =
          isNetVatMode && vatTotals
            ? vatTotals.items.map((it) => ({
                productId: it.productId,
                quantity: it.quantity,
                price: it.priceNoVat,
                priceNoVat: it.priceNoVat,
                totalNoVat: it.totalNoVat,
                total: it.totalWithVat,
              }))
            : items.map((it) => ({
                productId: it.productId,
                quantity: it.quantity,
                price: it.price,
                total: it.total,
              }));

        const payload: any = {
          date: date ? new Date(date).toISOString() : new Date().toISOString(),
          counterpartyId,
          warehouseId,
          salesType,
          priceIncludesVat,
          comment,
          currency: 'UAH',
          amount: totalAmount,
          items: payloadItems,
        };

        let docId = id;
        if (id) {
          await RealizationService.update(id, payload);
        } else {
          const res = await RealizationService.create(payload);
          docId = res.id;
        }

        if (andPost && docId) {
          try {
            await RealizationService.postRealization(docId);
            Alert.alert('Успіх', 'Реалізацію збережено та проведено');
            nav.replace({ name: 'RealizationDetails', id: docId });
            return;
          } catch (postErr: any) {
            const data = postErr?.response?.data;
            if (data?.code === 'INSUFFICIENT_STOCK' && Array.isArray(data?.details)) {
              const msg = data.details
                .map((d: any) => `• ${d.productName}: потрібно ${d.needed}, не вистачає ${d.missing}`)
                .join('\n');
              Alert.alert('Збережено як чернетку (недостатньо залишків)', msg);
            } else {
              Alert.alert('Збережено як чернетку', getErrorMessage(postErr));
            }
            nav.replace({ name: 'RealizationDetails', id: docId });
            return;
          }
        }

        Alert.alert('Успіх', 'Реалізацію збережено');
        if (docId) {
          nav.replace({ name: 'RealizationDetails', id: docId });
        } else {
          nav.pop();
        }
      } catch (err) {
        Alert.alert('Помилка', getErrorMessage(err));
      } finally {
        setSaving(false);
      }
    };

    if (items.length === 0) {
      Alert.alert('Увага', 'У документі немає товарів. Все одно зберегти?', [
        { text: 'Скасувати', style: 'cancel' },
        { text: 'Зберегти', onPress: doSubmit },
      ]);
      return;
    }

    doSubmit();
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title={id ? 'Редагування реалізації' : 'Нова реалізація'} onBack={nav.pop} />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={id ? 'Редагування реалізації' : 'Нова реалізація'}
        subtitle={formatMoney(totalAmount)}
        onBack={nav.pop}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SelectField
            label="Контрагент"
            required
            value={selectedCp?.name}
            placeholder="Оберіть покупця..."
            onPress={() => setCpModal(true)}
          />

          <SelectField
            label="Склад"
            required
            value={selectedWh?.name}
            placeholder="Оберіть склад..."
            onPress={() => setWhModal(true)}
          />

          <View style={styles.fieldWrap}>
            <Text style={[styles.fieldLabel, { color: colors.text }]}>Дата (РРРР-ММ-ДД)</Text>
            <TextInput
              value={date}
              onChangeText={setDate}
              placeholder="2026-12-13"
              placeholderTextColor="#9CA3AF"
              style={[
                styles.input,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: isDark ? '#374151' : '#FFFFFF',
                },
              ]}
            />
          </View>

          <View style={styles.fieldWrap}>
            <Text style={[styles.fieldLabel, { color: colors.text }]}>Вид продажу</Text>
            <View style={styles.pillsRow}>
              {SALES_TYPES.map((st) => {
                const active = salesType === st;
                return (
                  <TouchableOpacity
                    key={st}
                    onPress={() => setSalesType(st)}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: active
                          ? colors.primary
                          : isDark
                          ? '#374151'
                          : '#E5E7EB',
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFF' : colors.text, fontWeight: '600', fontSize: 13 }}>
                      {st}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.fieldWrap}>
            <Text style={[styles.fieldLabel, { color: colors.text }]}>Коментар</Text>
            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder="Примітка до документа..."
              placeholderTextColor="#9CA3AF"
              multiline
              style={[
                styles.input,
                {
                  minHeight: 60,
                  textAlignVertical: 'top',
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: isDark ? '#374151' : '#FFFFFF',
                },
              ]}
            />
          </View>
        </View>

        {/* Items Header */}
        <View style={styles.itemsHeader}>
          <Text style={[styles.itemsTitle, { color: colors.text }]}>
            Товари ({items.length})
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {items.length > 0 && (
              <TouchableOpacity
                style={[styles.smallActionBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
                onPress={recalculatePrices}
              >
                <Ionicons name="refresh-outline" size={16} color={colors.primary} />
                <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>Ціни</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.smallActionBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
              onPress={() => setProdModal(true)}
            >
              <Ionicons name="add" size={18} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>Додати товар</Text>
            </TouchableOpacity>
          </View>
        </View>

        {items.length === 0 ? (
          <View style={[styles.emptyItems, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ color: '#6B7280' }}>Натисніть «Додати товар», щоб сформувати накладну</Text>
          </View>
        ) : (
          items.map((it, idx) => (
            <View
              key={`${it.productId}-${idx}`}
              style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={styles.itemTop}>
                <Text style={[styles.itemName, { color: colors.text }]} numberOfLines={2}>
                  {idx + 1}. {it.productName}
                </Text>
                <TouchableOpacity onPress={() => removeItem(idx)}>
                  <Ionicons name="trash-outline" size={18} color="#EF4444" />
                </TouchableOpacity>
              </View>

              <View style={styles.itemInputsRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>К-сть ({it.unit})</Text>
                  <TextInput
                    value={String(it.quantity)}
                    onChangeText={(v) => updateItemField(idx, 'quantity', v)}
                    keyboardType="decimal-pad"
                    style={[
                      styles.miniInput,
                      {
                        color: colors.text,
                        borderColor: colors.border,
                        backgroundColor: isDark ? '#374151' : '#F9FAFB',
                      },
                    ]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.miniLabel}>
                    {isNetVatMode ? 'Ціна без ПДВ (₴)' : 'Ціна (₴)'}
                  </Text>
                  <TextInput
                    value={String(it.price)}
                    onChangeText={(v) => updateItemField(idx, 'price', v)}
                    keyboardType="decimal-pad"
                    style={[
                      styles.miniInput,
                      {
                        color: colors.text,
                        borderColor: colors.border,
                        backgroundColor: isDark ? '#374151' : '#F9FAFB',
                      },
                    ]}
                  />
                  {isNetVatMode && (
                    <Text style={styles.vatHelperText}>
                      з ПДВ: {formatMoney(priceNoVatToWithVat(it.price))}
                    </Text>
                  )}
                </View>
                <View style={{ alignItems: 'flex-end', justifyContent: 'flex-end', minWidth: 80 }}>
                  <Text style={styles.miniLabel}>{isNetVatMode ? 'Сума без ПДВ' : 'Сума'}</Text>
                  <Text style={[styles.itemTotalText, { color: colors.primary }]}>
                    {formatMoney(it.total)}
                  </Text>
                </View>
              </View>
            </View>
          ))
        )}

        {isNetVatMode && vatTotals && items.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, gap: 6 }]}>
            <View style={styles.vatSummaryRow}>
              <Text style={styles.vatSummaryLabel}>Разом без ПДВ</Text>
              <Text style={[styles.vatSummaryVal, { color: colors.text }]}>
                {formatMoney(vatTotals.totalWithoutVat)}
              </Text>
            </View>
            <View style={styles.vatSummaryRow}>
              <Text style={styles.vatSummaryLabel}>ПДВ (20%)</Text>
              <Text style={[styles.vatSummaryVal, { color: colors.text }]}>
                {formatMoney(vatTotals.vatAmount)}
              </Text>
            </View>
            <View style={[styles.vatSummaryRow, styles.vatSummaryTotalRow, { borderTopColor: colors.border }]}>
              <Text style={[styles.vatSummaryTotalLabel, { color: colors.text }]}>Всього з ПДВ</Text>
              <Text style={[styles.vatSummaryTotalVal, { color: colors.primary }]}>
                {formatMoney(vatTotals.totalWithVat)}
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom Save Bar */}
      <View
        style={[
          styles.footerBar,
          { backgroundColor: colors.card, borderTopColor: colors.border },
        ]}
      >
        <TouchableOpacity
          style={[styles.footerBtnOutline, { borderColor: colors.primary }]}
          onPress={() => handleSave(false)}
          disabled={saving}
        >
          <Text style={{ color: colors.primary, fontWeight: '700' }}>
            {saving ? '...' : 'Зберегти'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.footerBtnPrimary, { backgroundColor: '#059669' }]}
          onPress={() => handleSave(true)}
          disabled={saving}
        >
          <Ionicons name="checkmark-done" size={18} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
            {saving ? 'Збереження...' : 'Зберегти і провести'}
          </Text>
        </TouchableOpacity>
      </View>

      <PickerModal
        visible={cpModal}
        title="Оберіть контрагента"
        selectedValue={counterpartyId}
        options={counterparties.map((c) => ({
          value: c.id,
          label: c.name,
          subtitle: c.address || c.phone,
          badge: c.territoryName,
        }))}
        onSelect={handleSelectCounterparty}
        onClose={() => setCpModal(false)}
      />

      <PickerModal
        visible={whModal}
        title="Оберіть склад"
        selectedValue={warehouseId}
        searchable={false}
        options={warehouses.map((w) => ({
          value: w.id,
          label: w.name,
          subtitle: w.address,
        }))}
        onSelect={setWarehouseId}
        onClose={() => setWhModal(false)}
      />

      <ProductPickerModal
        visible={prodModal}
        products={products}
        priceSlug={priceSlug}
        isNetVatMode={isNetVatMode}
        discountsMap={discountsMap}
        stockMap={stockMap}
        onAddProduct={handleAddProduct}
        onClose={() => setProdModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 12, paddingBottom: 100, gap: 12 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1 },
  fieldWrap: { marginBottom: 12 },
  fieldLabel: { fontSize: 13, fontWeight: '600', marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  pillsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18 },
  itemsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  itemsTitle: { fontSize: 16, fontWeight: '700' },
  smallActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  emptyItems: {
    padding: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  itemCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  itemName: { fontSize: 14, fontWeight: '600', flex: 1 },
  itemInputsRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  miniLabel: { fontSize: 11, color: '#6B7280', marginBottom: 3 },
  miniInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '600',
  },
  itemTotalText: { fontSize: 15, fontWeight: '800', paddingVertical: 6 },
  vatHelperText: { fontSize: 11, color: '#6B7280', marginTop: 3 },
  vatSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  vatSummaryLabel: { fontSize: 13, color: '#6B7280', fontWeight: '600' },
  vatSummaryVal: { fontSize: 14, fontWeight: '700' },
  vatSummaryTotalRow: {
    paddingTop: 8,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  vatSummaryTotalLabel: { fontSize: 15, fontWeight: '700' },
  vatSummaryTotalVal: { fontSize: 18, fontWeight: '800' },
  footerBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    paddingBottom: 22,
    borderTopWidth: 1,
  },
  footerBtnOutline: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  footerBtnPrimary: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
  },
});
