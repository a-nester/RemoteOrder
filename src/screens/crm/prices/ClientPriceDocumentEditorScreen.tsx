import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  Alert,
  StyleSheet,
} from 'react-native';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { ClientPriceDocumentsService } from '../../../services/clientPriceDocuments.service';
import { CounterpartyService } from '../../../services/counterparty.service';
import { getErrorMessage } from '../../../services/api.client';
import {
  ClientPriceDocument,
  ClientPriceDocumentItem,
} from '../../../types/clientPriceDocument';
import { Counterparty } from '../../../types/counterparty';
import { formatMoney, toIsoDate } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SearchBar } from '../../../components/crm/SearchBar';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import { SelectField, LoadingState } from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';

function computeFinalPrice(
  basePrice: number,
  discountPercent: number,
  method: 'UP' | 'DOWN',
  step: number
): number {
  const raw = basePrice * ((100 - discountPercent) / 100);
  let res = raw;
  if (step > 0) {
    res = method === 'DOWN' ? Math.floor(raw / step) * step : Math.ceil(raw / step) * step;
  } else {
    res = method === 'DOWN' ? Math.floor(raw * 100) / 100 : Math.ceil(raw * 100) / 100;
  }
  return Math.round(res * 100) / 100;
}

export default function ClientPriceDocumentEditorScreen({ id }: { id?: string }) {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [counterparties, setCounterparties] = useState<Counterparty[]>([]);
  const [doc, setDoc] = useState<ClientPriceDocument | null>(null);
  const [counterpartyId, setCounterpartyId] = useState('');
  const [priceTypeName, setPriceTypeName] = useState('');
  const [docDate, setDocDate] = useState(toIsoDate());
  const [comment, setComment] = useState('');
  const [roundingMethod, setRoundingMethod] = useState<'UP' | 'DOWN'>('UP');
  const [roundingValue, setRoundingValue] = useState('0');
  const [bulkDiscount, setBulkDiscount] = useState('');
  const [items, setItems] = useState<ClientPriceDocumentItem[]>([]);
  const [search, setSearch] = useState('');
  const [cpModal, setCpModal] = useState(false);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const cps = await CounterpartyService.getAll().catch(() => []);
        if (!mounted) return;
        setCounterparties(cps);

        if (id) {
          const loaded = await ClientPriceDocumentsService.fetchDocument(id);
          if (!mounted) return;
          setDoc(loaded);
          setCounterpartyId(loaded.counterpartyId);
          setPriceTypeName(loaded.priceTypeName || '');
          setDocDate(loaded.date ? loaded.date.slice(0, 10) : toIsoDate());
          setComment(loaded.comment || '');
          setRoundingMethod(loaded.roundingMethod === 'DOWN' ? 'DOWN' : 'UP');
          setRoundingValue(String(loaded.roundingValue ?? 0));
          setItems(loaded.items || []);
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
  }, [id]);

  const handleSelectClient = async (cpId: string) => {
    setCounterpartyId(cpId);
    if (!cpId) return;
    setLoading(true);
    try {
      const prepared = await ClientPriceDocumentsService.prepareItems(cpId);
      setPriceTypeName(prepared.priceTypeName || '');
      const step = parseFloat(roundingValue) || 0;
      setItems(
        (prepared.items || []).map((it) => ({
          ...it,
          finalPrice: computeFinalPrice(
            Number(it.basePrice || 0),
            Number(it.discountPercent || 0),
            roundingMethod,
            step
          ),
        }))
      );
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const recalculateAll = (method: 'UP' | 'DOWN', stepVal: number, forceDiscount?: number) => {
    setItems((prev) =>
      prev.map((it) => {
        const disc = forceDiscount !== undefined ? forceDiscount : Number(it.discountPercent || 0);
        return {
          ...it,
          discountPercent: disc,
          finalPrice: computeFinalPrice(Number(it.basePrice || 0), disc, method, stepVal),
        };
      })
    );
  };

  const applyBulkDiscount = () => {
    const val = Math.min(100, parseFloat(bulkDiscount.replace(',', '.')) || 0);
    const step = parseFloat(roundingValue) || 0;
    recalculateAll(roundingMethod, step, val);
  };

  const updateItemDiscount = (productId: string, raw: string) => {
    const disc = Math.min(100, parseFloat(raw.replace(',', '.')) || 0);
    const step = parseFloat(roundingValue) || 0;
    setItems((prev) =>
      prev.map((it) =>
        it.productId === productId
          ? {
              ...it,
              discountPercent: disc,
              finalPrice: computeFinalPrice(
                Number(it.basePrice || 0),
                disc,
                roundingMethod,
                step
              ),
            }
          : it
      )
    );
  };

  const isReadOnly = doc?.status === 'APPLIED';

  const handleSave = async (andApply: boolean) => {
    if (!counterpartyId) {
      Alert.alert('Помилка', 'Оберіть контрагента');
      return;
    }
    setSaving(true);
    try {
      const step = parseFloat(roundingValue) || 0;
      let docId = doc?.id;
      if (docId) {
        await ClientPriceDocumentsService.updateDocument(docId, {
          date: docDate,
          comment,
          roundingMethod,
          roundingValue: step,
          items,
        });
      } else {
        const created = await ClientPriceDocumentsService.createDocument({
          counterpartyId,
          date: docDate,
          comment,
          roundingMethod,
          roundingValue: step,
          items,
        });
        docId = created.id;
      }
      if (andApply && docId) {
        await ClientPriceDocumentsService.applyDocument(docId);
      }
      Alert.alert('Успіх', andApply ? 'Ціни застосовано' : 'Документ збережено');
      nav.pop();
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUnpost = async () => {
    if (!doc?.id) return;
    setSaving(true);
    try {
      const updated = await ClientPriceDocumentsService.unpostDocument(doc.id);
      setDoc(updated);
      Alert.alert('Готово', 'Проведення скасовано, документ доступний для редагування');
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        (i.productName || '').toLowerCase().includes(q) ||
        (i.productCode || '').toLowerCase().includes(q)
    );
  }, [items, search]);

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Ціни клієнта" onBack={nav.pop} />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={doc ? `Ціни клієнта №${doc.number}` : 'Нові ціни клієнта'}
        subtitle={priceTypeName ? `Базовий прайс: ${priceTypeName}` : undefined}
        onBack={nav.pop}
      />

      <FlatList
        data={filteredItems}
        keyExtractor={(it) => it.productId}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {doc && (
                <View style={{ marginBottom: 8 }}>
                  <StatusBadge status={doc.status} size="md" />
                </View>
              )}

              <SelectField
                label="Контрагент"
                required
                disabled={!!doc || isReadOnly}
                value={counterparties.find((c) => c.id === counterpartyId)?.name || doc?.counterpartyName}
                onPress={() => setCpModal(true)}
              />

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.text }]}>Дата</Text>
                  <TextInput
                    value={docDate}
                    editable={!isReadOnly}
                    onChangeText={setDocDate}
                    style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.text }]}>Крок округлення</Text>
                  <TextInput
                    value={roundingValue}
                    editable={!isReadOnly}
                    onChangeText={(txt) => {
                      setRoundingValue(txt);
                      recalculateAll(roundingMethod, parseFloat(txt) || 0);
                    }}
                    keyboardType="decimal-pad"
                    style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  />
                </View>
              </View>

              {!isReadOnly && (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' }}>
                  {(['UP', 'DOWN'] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      onPress={() => {
                        setRoundingMethod(m);
                        recalculateAll(m, parseFloat(roundingValue) || 0);
                      }}
                      style={[
                        styles.chip,
                        { backgroundColor: roundingMethod === m ? colors.primary : '#E5E7EB' },
                      ]}
                    >
                      <Text style={{ color: roundingMethod === m ? '#FFF' : '#111827', fontWeight: '700', fontSize: 12 }}>
                        {m === 'UP' ? 'Округл. ↑' : 'Округл. ↓'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  <TextInput
                    value={bulkDiscount}
                    onChangeText={setBulkDiscount}
                    placeholder="Знижка всім %"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="decimal-pad"
                    style={[
                      styles.input,
                      { flex: 1, color: colors.text, borderColor: colors.border, height: 36, paddingVertical: 4 },
                    ]}
                  />
                  <TouchableOpacity
                    style={[styles.chip, { backgroundColor: '#059669' }]}
                    onPress={applyBulkDiscount}
                  >
                    <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>OK</Text>
                  </TouchableOpacity>
                </View>
              )}

              <TextInput
                value={comment}
                editable={!isReadOnly}
                onChangeText={setComment}
                placeholder="Коментар..."
                placeholderTextColor="#9CA3AF"
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border, marginTop: 10 },
                ]}
              />
            </View>

            <SearchBar value={search} onChangeText={setSearch} placeholder="Пошук товару..." />
          </View>
        }
        renderItem={({ item, index }) => (
          <View
            style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemName, { color: colors.text }]}>{index + 1}. {item.productName}</Text>
              <Text style={styles.meta}>
                Вхід: {formatMoney(item.costPrice)} • База: {formatMoney(item.basePrice)}
              </Text>
              <Text style={[styles.finalPrice, { color: colors.primary }]}>
                Фінальна: {formatMoney(item.finalPrice)}
              </Text>
            </View>
            <View style={{ width: 76 }}>
              <Text style={styles.miniLabel}>Знижка %</Text>
              <TextInput
                value={String(item.discountPercent ?? 0)}
                editable={!isReadOnly}
                onChangeText={(v) => updateItemDiscount(item.productId, v)}
                keyboardType="decimal-pad"
                style={[
                  styles.discInput,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: isDark ? '#374151' : '#F9FAFB',
                  },
                ]}
              />
            </View>
          </View>
        )}
      />

      <View style={[styles.footer, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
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
                {saving ? '...' : 'Зберегти і застосувати'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      <PickerModal
        visible={cpModal}
        title="Оберіть клієнта"
        selectedValue={counterpartyId}
        options={counterparties.map((c) => ({ value: c.id, label: c.name, subtitle: c.phone }))}
        onSelect={handleSelectClient}
        onClose={() => setCpModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { padding: 12, paddingBottom: 100, gap: 8 },
  headerBlock: { gap: 10, marginBottom: 4 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  chip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  itemName: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  finalPrice: { fontSize: 14, fontWeight: '800', marginTop: 3 },
  miniLabel: { fontSize: 10, color: '#6B7280', textAlign: 'center', marginBottom: 2 },
  discInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 6,
    textAlign: 'center',
    fontWeight: '700',
  },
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
