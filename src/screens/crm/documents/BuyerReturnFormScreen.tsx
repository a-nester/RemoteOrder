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
import { buyerReturnService } from '../../../services/buyerReturn.service';
import { RealizationService } from '../../../services/realization.service';
import { CounterpartyService } from '../../../services/counterparty.service';
import { OrganizationService } from '../../../services/organization.service';
import { ProductsService } from '../../../services/products.service';
import { PriceTypesService } from '../../../services/priceTypes.service';
import { ClientPriceDocumentsService } from '../../../services/clientPriceDocuments.service';
import { getErrorMessage } from '../../../services/api.client';
import { Counterparty } from '../../../types/counterparty';
import { Warehouse } from '../../../types/warehouse';
import { Product } from '../../../types/product';
import { PriceType } from '../../../types/priceType';
import { ActiveClientDiscount } from '../../../types/clientPriceDocument';
import { formatMoney, toIsoDate } from '../../../utils/price.utils';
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

interface Props {
  id?: string;
  copyFromId?: string;
  fromRealizationId?: string;
}

export default function BuyerReturnFormScreen({ id, copyFromId, fromRealizationId }: Props) {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [counterparties, setCounterparties] = useState<Counterparty[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [priceTypes, setPriceTypes] = useState<PriceType[]>([]);
  const [discountsMap, setDiscountsMap] = useState<Record<string, ActiveClientDiscount>>({});

  const [date, setDate] = useState(toIsoDate());
  const [counterpartyId, setCounterpartyId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [comment, setComment] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);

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

        if (id || copyFromId) {
          const doc = await buyerReturnService.getById((id || copyFromId)!);
          if (!mounted) return;
          setCounterpartyId(doc.counterpartyId || '');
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
        } else if (fromRealizationId) {
          const real = await RealizationService.getById(fromRealizationId);
          if (!mounted) return;
          setCounterpartyId(real.counterpartyId || '');
          setWarehouseId(real.warehouseId || whs[0]?.id || '');
          setComment(`Повернення по реалізації №${real.number}`);
          setItems(
            (real.items || []).map((it) => ({
              productId: it.productId,
              productName: it.productName || it.productId,
              unit: it.unit || 'шт',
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
  }, [id, copyFromId, fromRealizationId]);

  const selectedCp = counterparties.find((c) => c.id === counterpartyId);
  const selectedWh = warehouses.find((w) => w.id === warehouseId);

  const priceSlug = useMemo(() => {
    if (!selectedCp?.priceTypeId) return 'standard';
    return (
      priceTypes.find((p) => String(p.id) === String(selectedCp.priceTypeId))?.slug || 'standard'
    );
  }, [selectedCp, priceTypes]);

  useEffect(() => {
    if (!counterpartyId) {
      setDiscountsMap({});
      return;
    }
    setDiscountsMap(ClientPriceDocumentsService.getCachedDiscountsMap(counterpartyId));
    ClientPriceDocumentsService.fetchActiveDiscounts(counterpartyId)
      .then((list) => {
        const m: Record<string, ActiveClientDiscount> = {};
        (list || []).forEach((d) => {
          if (d.productId) {
            const key = String(d.productId);
            m[key] = d;
            m[key.toLowerCase()] = d;
          }
        });
        setDiscountsMap(m);
      })
      .catch(() => {});
  }, [counterpartyId]);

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
    if (!counterpartyId || !warehouseId) {
      Alert.alert('Помилка', 'Оберіть контрагента та склад');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        date: date ? new Date(date).toISOString() : new Date().toISOString(),
        counterpartyId,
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
        await buyerReturnService.update(id, payload);
      } else {
        const res = await buyerReturnService.create(payload);
        docId = res.id;
      }
      if (andPost && docId) {
        await buyerReturnService.postDocument(docId);
      }
      Alert.alert('Успіх', andPost ? 'Повернення збережено і проведено' : 'Повернення збережено');
      if (docId) nav.replace({ name: 'BuyerReturnDetails', id: docId });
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
        <ScreenHeader title="Повернення покупця" onBack={nav.pop} />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={id ? 'Редагування повернення' : 'Нове повернення покупця'}
        subtitle={formatMoney(totalAmount)}
        onBack={nav.pop}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SelectField
            label="Контрагент"
            required
            value={selectedCp?.name}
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
            placeholder="Причина повернення..."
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
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: colors.primary }]}
            onPress={() => setProdModal(true)}
          >
            <Ionicons name="add" size={18} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>Додати товар</Text>
          </TouchableOpacity>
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
                  style={[
                    styles.miniInput,
                    { color: colors.text, borderColor: colors.border },
                  ]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.miniLabel}>Ціна</Text>
                <TextInput
                  value={String(it.price)}
                  onChangeText={(v) => updateItem(idx, 'price', v)}
                  keyboardType="decimal-pad"
                  style={[
                    styles.miniInput,
                    { color: colors.text, borderColor: colors.border },
                  ]}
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
        title="Контрагент"
        selectedValue={counterpartyId}
        options={counterparties.map((c) => ({ value: c.id, label: c.name, subtitle: c.phone }))}
        onSelect={setCounterpartyId}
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
        priceSlug={priceSlug}
        discountsMap={discountsMap}
        onAddProduct={handleAddProduct}
        onClose={() => setProdModal(false)}
      />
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
