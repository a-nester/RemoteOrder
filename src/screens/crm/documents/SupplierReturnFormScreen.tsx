import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  FlatList,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { supplierReturnService } from '../../../services/supplierReturn.service';
import { buyerReturnService, BuyerReturn } from '../../../services/buyerReturn.service';
import { CounterpartyService } from '../../../services/counterparty.service';
import { OrganizationService } from '../../../services/organization.service';
import { ProductsService } from '../../../services/products.service';
import { PriceTypesService } from '../../../services/priceTypes.service';
import { getErrorMessage } from '../../../services/api.client';
import { Counterparty } from '../../../types/counterparty';
import { Warehouse } from '../../../types/warehouse';
import { Product } from '../../../types/product';
import { PriceType } from '../../../types/priceType';
import { formatDate, formatMoney, toIsoDate } from '../../../utils/price.utils';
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
}

export default function SupplierReturnFormScreen({
  id,
  copyFromId,
}: {
  id?: string;
  copyFromId?: string;
}) {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [counterparties, setCounterparties] = useState<Counterparty[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [priceTypes, setPriceTypes] = useState<PriceType[]>([]);

  const [date, setDate] = useState(toIsoDate());
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [comment, setComment] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);

  const [cpModal, setCpModal] = useState(false);
  const [whModal, setWhModal] = useState(false);
  const [prodModal, setProdModal] = useState(false);

  // Import from Buyer Returns Modal
  const [importModal, setImportModal] = useState(false);
  const [buyerReturns, setBuyerReturns] = useState<BuyerReturn[]>([]);
  const [selectedBrIds, setSelectedBrIds] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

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

        if (id || copyFromId) {
          const doc = await supplierReturnService.getById((id || copyFromId)!);
          if (!mounted) return;
          setSupplierId(doc.supplierId || '');
          setWarehouseId(doc.warehouseId || whs[0]?.id || '');
          setComment(copyFromId ? '' : doc.comment || '');
          setDate(copyFromId ? toIsoDate() : doc.date ? doc.date.slice(0, 10) : toIsoDate());
          setItems(
            (doc.items || []).map((it) => ({
              productId: it.productId,
              productName: it.productName || it.productId,
              unit: 'шт',
              quantity: Number(it.quantity || 0),
              price: Number(it.price || 0),
              total: Number(it.total || 0),
            }))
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

  const selectedSupplier = counterparties.find((c) => c.id === supplierId);
  const selectedWh = warehouses.find((w) => w.id === warehouseId);

  const purchaseSlug = useMemo(() => {
    if (selectedSupplier?.priceTypeId) {
      const pt = priceTypes.find((p) => String(p.id) === String(selectedSupplier.priceTypeId));
      if (pt?.slug) return pt.slug;
    }
    const enterPt = priceTypes.find(
      (p) =>
        p.slug.toLowerCase().includes('enter') ||
        p.slug.toLowerCase().includes('buy') ||
        p.name.toLowerCase().includes('вхід') ||
        p.name.toLowerCase().includes('закуп')
    );
    return enterPt?.slug || 'standard';
  }, [selectedSupplier, priceTypes]);

  const openImportModal = async () => {
    setImportModal(true);
    setSelectedBrIds([]);
    try {
      const all = await buyerReturnService.getAll();
      setBuyerReturns((all || []).filter((r) => r.status === 'POSTED'));
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    }
  };

  const handleConfirmImport = async () => {
    if (selectedBrIds.length === 0) return;
    setImporting(true);
    try {
      const fullDocs = await Promise.all(selectedBrIds.map((bid) => buyerReturnService.getById(bid)));
      const aggregated: Record<string, { name: string; qty: number; fallbackPrice: number }> = {};
      fullDocs.forEach((d) => {
        (d.items || []).forEach((it) => {
          if (!aggregated[it.productId]) {
            aggregated[it.productId] = {
              name: it.productName || it.productId,
              qty: 0,
              fallbackPrice: Number(it.price || 0),
            };
          }
          aggregated[it.productId].qty += Number(it.quantity || 0);
        });
      });

      setItems((prev) => {
        const next = [...prev];
        Object.entries(aggregated).forEach(([pid, info]) => {
          const prod = products.find((p) => p.id === pid);
          const price = Number(prod?.prices?.[purchaseSlug] ?? info.fallbackPrice ?? 0);
          const existingIdx = next.findIndex((x) => x.productId === pid);
          if (existingIdx >= 0) {
            const q = next[existingIdx].quantity + info.qty;
            next[existingIdx] = {
              ...next[existingIdx],
              quantity: q,
              total: Math.round(q * next[existingIdx].price * 100) / 100,
            };
          } else {
            next.push({
              productId: pid,
              productName: prod?.name || info.name,
              unit: prod?.unit || 'шт',
              quantity: info.qty,
              price,
              total: Math.round(info.qty * price * 100) / 100,
            });
          }
        });
        return next;
      });
      setImportModal(false);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setImporting(false);
    }
  };

  const totalAmount = items.reduce((s, it) => s + Number(it.total || 0), 0);

  const handleAddProduct = (prod: Product, quantity: number, price: number) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id);
      if (idx >= 0) {
        const copy = [...prev];
        const q = copy[idx].quantity + quantity;
        copy[idx] = { ...copy[idx], quantity: q, price, total: Math.round(q * price * 100) / 100 };
        return copy;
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

  const updateItem = (idx: number, field: 'quantity' | 'price', raw: string) => {
    const val = parseFloat(raw.replace(',', '.')) || 0;
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const q = field === 'quantity' ? val : it.quantity;
        const p = field === 'price' ? val : it.price;
        return { ...it, quantity: q, price: p, total: Math.round(q * p * 100) / 100 };
      })
    );
  };

  const handleSave = async (andPost: boolean) => {
    if (!supplierId || !warehouseId) {
      Alert.alert('Помилка', 'Оберіть постачальника та склад');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        date: date ? new Date(date).toISOString() : new Date().toISOString(),
        supplierId,
        warehouseId,
        comment,
        totalAmount,
        items: items.map((it, i) => ({
          productId: it.productId,
          quantity: it.quantity,
          price: it.price,
          total: it.total,
          sortOrder: i,
        })),
      };
      let docId = id;
      if (id) {
        await supplierReturnService.update(id, payload);
      } else {
        const res = await supplierReturnService.create(payload);
        docId = res.id;
      }
      if (andPost && docId) {
        try {
          await supplierReturnService.postDocument(docId);
          Alert.alert('Успіх', 'Повернення збережено і проведено');
        } catch (postErr) {
          Alert.alert('Збережено як чернетку', getErrorMessage(postErr));
        }
      } else {
        Alert.alert('Успіх', 'Повернення збережено');
      }
      if (docId) nav.replace({ name: 'SupplierReturnDetails', id: docId });
      else nav.pop();
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Повернення постачальнику" onBack={nav.pop} />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={id ? 'Редагування повернення' : 'Нове повернення постачальнику'}
        subtitle={formatMoney(totalAmount)}
        onBack={nav.pop}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SelectField
            label="Постачальник"
            required
            value={selectedSupplier?.name}
            onPress={() => setCpModal(true)}
          />
          <SelectField
            label="Склад"
            required
            value={selectedWh?.name}
            onPress={() => setWhModal(true)}
          />
          <Text style={[styles.label, { color: colors.text }]}>Дата</Text>
          <TextInput
            value={date}
            onChangeText={setDate}
            style={[
              styles.input,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: isDark ? '#374151' : '#FFFFFF',
              },
            ]}
          />
          <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>Коментар</Text>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="Коментар..."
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

        <View style={styles.itemsHeader}>
          <Text style={[styles.itemsTitle, { color: colors.text }]}>Товари ({items.length})</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity
              style={[styles.importBtn, { borderColor: colors.primary, backgroundColor: colors.card }]}
              onPress={openImportModal}
            >
              <Ionicons name="download-outline" size={16} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>Імпорт</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.addBtn, { backgroundColor: colors.primary }]}
              onPress={() => setProdModal(true)}
            >
              <Ionicons name="add" size={18} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>Товар</Text>
            </TouchableOpacity>
          </View>
        </View>

        {items.map((it, idx) => (
          <View
            key={`${it.productId}-${idx}`}
            style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.itemName, { color: colors.text }]}>{it.productName}</Text>
              <TouchableOpacity onPress={() => setItems((p) => p.filter((_, i) => i !== idx))}>
                <Ionicons name="trash-outline" size={18} color="#EF4444" />
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.miniLabel}>К-сть</Text>
                <TextInput
                  value={String(it.quantity)}
                  onChangeText={(v) => updateItem(idx, 'quantity', v)}
                  keyboardType="decimal-pad"
                  style={[styles.miniInput, { color: colors.text, borderColor: colors.border }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.miniLabel}>Ціна</Text>
                <TextInput
                  value={String(it.price)}
                  onChangeText={(v) => updateItem(idx, 'price', v)}
                  keyboardType="decimal-pad"
                  style={[styles.miniInput, { color: colors.text, borderColor: colors.border }]}
                />
              </View>
              <Text style={[styles.itemTotal, { color: colors.primary }]}>
                {formatMoney(it.total)}
              </Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.btnOutline, { borderColor: colors.primary }]}
          onPress={() => handleSave(false)}
          disabled={saving}
        >
          <Text style={{ color: colors.primary, fontWeight: '700' }}>Зберегти</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btnPrimary, { backgroundColor: '#059669' }]}
          onPress={() => handleSave(true)}
          disabled={saving}
        >
          <Text style={{ color: '#FFF', fontWeight: '700' }}>
            {saving ? 'Збереження...' : 'Зберегти і провести'}
          </Text>
        </TouchableOpacity>
      </View>

      <PickerModal
        visible={cpModal}
        title="Постачальник"
        selectedValue={supplierId}
        options={counterparties.map((c) => ({
          value: c.id,
          label: c.name,
          badge: c.isSeller ? 'Постачальник' : undefined,
        }))}
        onSelect={setSupplierId}
        onClose={() => setCpModal(false)}
      />
      <PickerModal
        visible={whModal}
        title="Склад"
        selectedValue={warehouseId}
        searchable={false}
        options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
        onSelect={setWarehouseId}
        onClose={() => setWhModal(false)}
      />
      <ProductPickerModal
        visible={prodModal}
        products={products}
        priceSlug={purchaseSlug}
        onAddProduct={handleAddProduct}
        onClose={() => setProdModal(false)}
      />

      {/* Import from Posted Buyer Returns Modal */}
      <Modal visible={importModal} animationType="slide" onRequestClose={() => setImportModal(false)}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <ScreenHeader
            title="Імпорт з повернень покупців"
            subtitle={`Обрано: ${selectedBrIds.length}`}
            onBack={() => setImportModal(false)}
          />
          <FlatList
            data={buyerReturns}
            keyExtractor={(b) => b.id}
            contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: 90 }}
            renderItem={({ item }) => {
              const checked = selectedBrIds.includes(item.id);
              return (
                <TouchableOpacity
                  style={[
                    styles.itemCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: checked ? colors.primary : colors.border,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                    },
                  ]}
                  onPress={() =>
                    setSelectedBrIds((prev) =>
                      prev.includes(item.id)
                        ? prev.filter((x) => x !== item.id)
                        : [...prev, item.id]
                    )
                  }
                >
                  <Ionicons
                    name={checked ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={checked ? colors.primary : '#9CA3AF'}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemName, { color: colors.text }]}>
                      №{item.number} — {item.counterpartyName}
                    </Text>
                    <Text style={styles.miniLabel}>
                      {formatDate(item.date)} • {formatMoney(item.totalAmount)}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
          <View style={[styles.footer, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
            <TouchableOpacity
              style={[
                styles.btnPrimary,
                { backgroundColor: selectedBrIds.length ? colors.primary : '#9CA3AF' },
              ]}
              disabled={!selectedBrIds.length || importing}
              onPress={handleConfirmImport}
            >
              <Text style={{ color: '#FFF', fontWeight: '700' }}>
                {importing ? 'Імпорт...' : `Імпортувати товари (${selectedBrIds.length})`}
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
  content: { padding: 12, paddingBottom: 100, gap: 10 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  itemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemsTitle: { fontSize: 16, fontWeight: '700' },
  importBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  itemCard: { padding: 12, borderRadius: 10, borderWidth: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemName: { fontSize: 14, fontWeight: '600', flex: 1 },
  miniLabel: { fontSize: 11, color: '#6B7280', marginBottom: 2 },
  miniInput: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, fontWeight: '600' },
  itemTotal: { fontSize: 15, fontWeight: '800', minWidth: 80, textAlign: 'right' },
  footer: {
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
  btnOutline: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 10, borderWidth: 1.5 },
  btnPrimary: { flex: 1.4, alignItems: 'center', paddingVertical: 12, borderRadius: 10 },
});
