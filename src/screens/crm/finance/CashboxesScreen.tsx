import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  Modal,
  TouchableOpacity,
  TextInput,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import {
  FinanceService,
  Cashbox,
  TransactionCategory,
} from '../../../services/finance.service';
import { getErrorMessage } from '../../../services/api.client';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import { EmptyState, LoadingState, FloatingButton } from '../../../components/crm/CrmUI';

export default function CashboxesScreen() {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [tab, setTab] = useState<'cashboxes' | 'categories'>('cashboxes');
  const [cashboxes, setCashboxes] = useState<Cashbox[]>([]);
  const [categories, setCategories] = useState<TransactionCategory[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [cbType, setCbType] = useState<'CASH' | 'BANK_ACCOUNT' | 'MANAGER'>('CASH');
  const [currency, setCurrency] = useState('UAH');
  const [catType, setCatType] = useState<'INCOME' | 'OUTCOME' | 'BOTH'>('BOTH');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cbs, cats] = await Promise.all([
        FinanceService.getCashboxes(),
        FinanceService.getCategories(),
      ]);
      setCashboxes(cbs || []);
      setCategories(cats || []);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setCbType('CASH');
    setCurrency('UAH');
    setCatType('BOTH');
    setModalOpen(true);
  };

  const openEditCashbox = (cb: Cashbox) => {
    setEditingId(cb.id);
    setName(cb.name);
    setCbType(cb.type);
    setCurrency(cb.currency || 'UAH');
    setModalOpen(true);
  };

  const openEditCategory = (cat: TransactionCategory) => {
    setEditingId(cat.id);
    setName(cat.name);
    setCatType(cat.type);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Помилка', 'Введіть назву');
      return;
    }
    setSaving(true);
    try {
      if (tab === 'cashboxes') {
        if (editingId) {
          await FinanceService.updateCashbox(editingId, { name: name.trim(), type: cbType, currency });
        } else {
          await FinanceService.createCashbox({ name: name.trim(), type: cbType, currency });
        }
      } else {
        if (editingId) {
          await FinanceService.updateCategory(editingId, { name: name.trim(), type: catType });
        } else {
          await FinanceService.createCategory({ name: name.trim(), type: catType });
        }
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Налаштування каси" onBack={nav.pop} />

      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[
            styles.tabBtn,
            { backgroundColor: tab === 'cashboxes' ? colors.primary : colors.card, borderColor: colors.border },
          ]}
          onPress={() => setTab('cashboxes')}
        >
          <Text style={{ color: tab === 'cashboxes' ? '#FFF' : colors.text, fontWeight: '700' }}>
            Каси ({cashboxes.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tabBtn,
            { backgroundColor: tab === 'categories' ? colors.primary : colors.card, borderColor: colors.border },
          ]}
          onPress={() => setTab('categories')}
        >
          <Text style={{ color: tab === 'categories' ? '#FFF' : colors.text, fontWeight: '700' }}>
            Статті ({categories.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <LoadingState />
      ) : tab === 'cashboxes' ? (
        <FlatList
          data={cashboxes}
          keyExtractor={(c) => c.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<EmptyState title="Кас поки немає" />}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => openEditCashbox(item)}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: colors.text }]}>{item.name}</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' }}>
                  <StatusBadge status={item.type} />
                  <Text style={styles.currency}>{item.currency}</Text>
                </View>
              </View>
              <Ionicons name="create-outline" size={20} color="#6B7280" />
            </TouchableOpacity>
          )}
        />
      ) : (
        <FlatList
          data={categories}
          keyExtractor={(c) => c.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<EmptyState title="Статей поки немає" />}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => openEditCategory(item)}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: colors.text }]}>{item.name}</Text>
                <View style={{ marginTop: 6 }}>
                  <StatusBadge status={item.type} />
                </View>
              </View>
              <Ionicons name="create-outline" size={20} color="#6B7280" />
            </TouchableOpacity>
          )}
        />
      )}

      <FloatingButton onPress={openCreate} />

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.overlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {editingId ? 'Редагування' : 'Додати'}{' '}
              {tab === 'cashboxes' ? 'касу' : 'статтю руху коштів'}
            </Text>

            <Text style={[styles.label, { color: colors.text }]}>Назва *</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Назва..."
              placeholderTextColor="#9CA3AF"
              style={[
                styles.input,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: isDark ? '#374151' : '#F9FAFB',
                },
              ]}
            />

            {tab === 'cashboxes' ? (
              <>
                <Text style={[styles.label, { color: colors.text, marginTop: 12 }]}>Тип каси</Text>
                <View style={styles.pillsRow}>
                  {(
                    [
                      { k: 'CASH', l: 'Готівка' },
                      { k: 'BANK_ACCOUNT', l: 'Банк' },
                      { k: 'MANAGER', l: 'Менеджер' },
                    ] as const
                  ).map((o) => (
                    <TouchableOpacity
                      key={o.k}
                      onPress={() => setCbType(o.k)}
                      style={[
                        styles.pill,
                        { backgroundColor: cbType === o.k ? colors.primary : '#E5E7EB' },
                      ]}
                    >
                      <Text style={{ color: cbType === o.k ? '#FFF' : '#111827', fontWeight: '600', fontSize: 12 }}>
                        {o.l}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.label, { color: colors.text, marginTop: 12 }]}>Валюта</Text>
                <View style={styles.pillsRow}>
                  {['UAH', 'USD', 'EUR'].map((cur) => (
                    <TouchableOpacity
                      key={cur}
                      onPress={() => setCurrency(cur)}
                      style={[
                        styles.pill,
                        { backgroundColor: currency === cur ? colors.primary : '#E5E7EB' },
                      ]}
                    >
                      <Text style={{ color: currency === cur ? '#FFF' : '#111827', fontWeight: '600', fontSize: 12 }}>
                        {cur}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : (
              <>
                <Text style={[styles.label, { color: colors.text, marginTop: 12 }]}>Тип операцій</Text>
                <View style={styles.pillsRow}>
                  {(
                    [
                      { k: 'INCOME', l: 'Прихід' },
                      { k: 'OUTCOME', l: 'Витрата' },
                      { k: 'BOTH', l: 'Обидва' },
                    ] as const
                  ).map((o) => (
                    <TouchableOpacity
                      key={o.k}
                      onPress={() => setCatType(o.k)}
                      style={[
                        styles.pill,
                        { backgroundColor: catType === o.k ? colors.primary : '#E5E7EB' },
                      ]}
                    >
                      <Text style={{ color: catType === o.k ? '#FFF' : '#111827', fontWeight: '600', fontSize: 12 }}>
                        {o.l}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                <Text style={{ color: '#6B7280', fontWeight: '700' }}>Скасувати</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                onPress={handleSave}
                disabled={saving}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>
                  {saving ? '...' : 'Зберегти'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabsRow: { flexDirection: 'row', padding: 12, gap: 8 },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  listContent: { paddingHorizontal: 12, paddingBottom: 90, gap: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  name: { fontSize: 16, fontWeight: '600' },
  currency: { fontSize: 12, fontWeight: '700', color: '#6B7280' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  modalBox: { borderRadius: 14, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '700', marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  pillsRow: { flexDirection: 'row', gap: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 20 },
  cancelBtn: { paddingVertical: 10, paddingHorizontal: 14 },
  saveBtn: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 8 },
});
