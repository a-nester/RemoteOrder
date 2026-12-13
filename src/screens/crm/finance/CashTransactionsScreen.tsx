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
  FinanceService,
  Cashbox,
  TransactionCategory,
  CashTransaction,
} from '../../../services/finance.service';
import { CounterpartyService } from '../../../services/counterparty.service';
import { getErrorMessage } from '../../../services/api.client';
import { Counterparty } from '../../../types/counterparty';
import { formatDateTime, formatMoney, toIsoDate } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SearchBar } from '../../../components/crm/SearchBar';
import { DateQuickFilter, getPresetDates } from '../../../components/crm/DateQuickFilter';
import {
  EmptyState,
  LoadingState,
  FloatingButton,
  SelectField,
  KpiCard,
  ActionSheetModal,
} from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';

interface Props {
  showBack?: boolean;
  prefillCounterpartyId?: string;
  prefillAmount?: number;
  prefillType?: 'INCOME' | 'OUTCOME';
}

export default function CashTransactionsScreen({
  showBack = false,
  prefillCounterpartyId,
  prefillAmount,
  prefillType,
}: Props) {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const defaultMonth = useMemo(() => getPresetDates('month'), []);
  const [startDate, setStartDate] = useState(defaultMonth.start);
  const [endDate, setEndDate] = useState(defaultMonth.end);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'INCOME' | 'OUTCOME'>('ALL');
  const [cashboxFilter, setCashboxFilter] = useState('');
  const [cpFilter, setCpFilter] = useState<{ id: string; name: string } | null>(null);

  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [cashboxes, setCashboxes] = useState<Cashbox[]>([]);
  const [categories, setCategories] = useState<TransactionCategory[]>([]);
  const [counterparties, setCounterparties] = useState<Counterparty[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [cbFilterModal, setCbFilterModal] = useState(false);
  const [actionItem, setActionItem] = useState<CashTransaction | null>(null);

  // Create/Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [txType, setTxType] = useState<'INCOME' | 'OUTCOME'>('INCOME');
  const [txDate, setTxDate] = useState(toIsoDate());
  const [txCashboxId, setTxCashboxId] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txCategoryId, setTxCategoryId] = useState('');
  const [txCpId, setTxCpId] = useState('');
  const [txComment, setTxComment] = useState('');
  const [saving, setSaving] = useState(false);

  const [formCbModal, setFormCbModal] = useState(false);
  const [formCatModal, setFormCatModal] = useState(false);
  const [formCpModal, setFormCpModal] = useState(false);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [txs, cbs, cats, cps] = await Promise.all([
        FinanceService.getTransactions(),
        FinanceService.getCashboxes(),
        FinanceService.getCategories(),
        CounterpartyService.getAll().catch(() => []),
      ]);
      setTransactions((txs || []).filter((t) => !t.isDeleted));
      setCashboxes(cbs || []);
      setCategories(cats || []);
      setCounterparties(cps || []);
      if (cbs?.length && !txCashboxId) {
        setTxCashboxId(cbs[0].id);
      }
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Handle deep-link prefill (e.g. Payment from Realization)
  useEffect(() => {
    if (prefillCounterpartyId && cashboxes.length > 0) {
      setEditingId(null);
      setTxType(prefillType || 'INCOME');
      setTxDate(toIsoDate());
      setTxCashboxId(cashboxes[0].id);
      setTxAmount(prefillAmount ? String(prefillAmount) : '');
      setTxCategoryId('');
      setTxCpId(prefillCounterpartyId);
      setTxComment('Оплата від клієнта');
      setFormOpen(true);
    }
  }, [prefillCounterpartyId, prefillAmount, prefillType, cashboxes.length]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
        if (cashboxFilter && tx.cashboxId !== cashboxFilter) return false;
        if (cpFilter && tx.counterpartyId !== cpFilter.id) return false;
        if (startDate) {
          if (tx.date.slice(0, 10) < startDate) return false;
        }
        if (endDate) {
          if (tx.date.slice(0, 10) > endDate) return false;
        }
        if (q) {
          const hay = `${tx.number || ''} ${tx.counterpartyName || ''} ${tx.categoryName || ''} ${tx.comment || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, typeFilter, cashboxFilter, cpFilter, startDate, endDate, search]);

  const totals = useMemo(() => {
    let income = 0;
    let outcome = 0;
    filtered.forEach((t) => {
      if (t.type === 'INCOME') income += Number(t.amount || 0);
      else outcome += Number(t.amount || 0);
    });
    return { income, outcome, net: income - outcome };
  }, [filtered]);

  const openCreate = () => {
    setEditingId(null);
    setTxType('INCOME');
    setTxDate(toIsoDate());
    setTxCashboxId(cashboxes[0]?.id || '');
    setTxAmount('');
    setTxCategoryId('');
    setTxCpId('');
    setTxComment('');
    setFormOpen(true);
  };

  const openEdit = (tx: CashTransaction, asCopy = false) => {
    setEditingId(asCopy ? null : tx.id);
    setTxType(tx.type);
    setTxDate(asCopy ? toIsoDate() : tx.date ? tx.date.slice(0, 10) : toIsoDate());
    setTxCashboxId(tx.cashboxId);
    setTxAmount(String(tx.amount));
    setTxCategoryId(tx.categoryId || '');
    setTxCpId(tx.counterpartyId || '');
    setTxComment(tx.comment || '');
    setFormOpen(true);
  };

  const handleSave = async () => {
    const amountNum = parseFloat(txAmount.replace(',', '.'));
    if (!txCashboxId) {
      Alert.alert('Помилка', 'Оберіть касу');
      return;
    }
    if (!amountNum || amountNum <= 0) {
      Alert.alert('Помилка', 'Введіть коректну суму');
      return;
    }
    setSaving(true);
    try {
      const payload: Partial<CashTransaction> = {
        type: txType,
        date: txDate ? new Date(txDate).toISOString() : new Date().toISOString(),
        cashboxId: txCashboxId,
        amount: amountNum,
        categoryId: txCategoryId || null,
        counterpartyId: txCpId || null,
        comment: txComment,
      };
      if (editingId) {
        await FinanceService.updateTransaction(editingId, payload);
      } else {
        await FinanceService.createTransaction(payload);
      }
      setFormOpen(false);
      loadAll(true);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (tx: CashTransaction) => {
    Alert.alert('Видалення ордера', `Видалити ордер №${tx.number}? Борги будуть перераховані.`, [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Видалити',
        style: 'destructive',
        onPress: async () => {
          try {
            await FinanceService.deleteTransaction(tx.id);
            loadAll(true);
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      },
    ]);
  };

  const compatibleCategories = categories.filter((c) => c.type === 'BOTH' || c.type === txType);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Каса"
        subtitle={`${filtered.length} операцій`}
        onBack={showBack ? nav.pop : undefined}
        actions={[
          {
            icon: 'settings-outline',
            onPress: () => nav.push({ name: 'Cashboxes' }),
          },
        ]}
      />

      <View style={styles.topSection}>
        <View style={styles.kpiRow}>
          <KpiCard label="Прихід" value={`+${formatMoney(totals.income)}`} accentColor="#059669" />
          <KpiCard label="Витрата" value={`-${formatMoney(totals.outcome)}`} accentColor="#DC2626" />
        </View>

        <SearchBar value={search} onChangeText={setSearch} placeholder="Номер, клієнт, стаття..." />

        <DateQuickFilter
          startDate={startDate}
          endDate={endDate}
          onChange={(s, e) => {
            setStartDate(s);
            setEndDate(e);
          }}
        />

        <View style={styles.filterRow}>
          {(['ALL', 'INCOME', 'OUTCOME'] as const).map((tp) => {
            const active = typeFilter === tp;
            return (
              <TouchableOpacity
                key={tp}
                onPress={() => setTypeFilter(tp)}
                style={[
                  styles.chip,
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
                  {tp === 'ALL' ? 'Всі' : tp === 'INCOME' ? 'Прихід' : 'Витрата'}
                </Text>
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={[styles.cbChip, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => setCbFilterModal(true)}
          >
            <Text style={{ color: colors.text, fontSize: 12 }} numberOfLines={1}>
              {cashboxes.find((c) => c.id === cashboxFilter)?.name || 'Всі каси'}
            </Text>
            <Ionicons name="chevron-down" size={14} color="#6B7280" />
          </TouchableOpacity>
        </View>

        {cpFilter && (
          <View style={styles.activeCpChip}>
            <Text style={{ color: '#4338CA', fontSize: 12, fontWeight: '600' }}>
              Клієнт: {cpFilter.name}
            </Text>
            <TouchableOpacity onPress={() => setCpFilter(null)}>
              <Ionicons name="close-circle" size={16} color="#4338CA" />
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
                loadAll(true);
              }}
            />
          }
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<EmptyState icon="wallet-outline" title="Касових операцій немає" />}
          renderItem={({ item }) => {
            const isIncome = item.type === 'INCOME';
            return (
              <TouchableOpacity
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => setActionItem(item)}
              >
                <View style={styles.cardRow}>
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: isIncome ? '#D1FAE5' : '#FEE2E2' },
                    ]}
                  >
                    <Ionicons
                      name={isIncome ? 'arrow-down-outline' : 'arrow-up-outline'}
                      size={18}
                      color={isIncome ? '#059669' : '#DC2626'}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.txTitle, { color: colors.text }]} numberOfLines={1}>
                      {item.counterpartyName || item.categoryName || `Ордер №${item.number}`}
                    </Text>
                    <Text style={styles.metaText} numberOfLines={1}>
                      №{item.number} • {item.cashboxName || 'Каса'} • {formatDateTime(item.date)}
                    </Text>
                    {item.categoryName && item.counterpartyName ? (
                      <Text style={styles.catSub}>{item.categoryName}</Text>
                    ) : null}
                    {item.comment ? (
                      <Text style={styles.commentText} numberOfLines={2}>
                        {item.comment}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.amount,
                      { color: isIncome ? '#059669' : '#DC2626' },
                    ]}
                  >
                    {isIncome ? '+' : '-'}
                    {formatMoney(item.amount)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      <FloatingButton onPress={openCreate} />

      <PickerModal
        visible={cbFilterModal}
        title="Фільтр по касі"
        selectedValue={cashboxFilter}
        allowClear
        clearLabel="Всі каси"
        searchable={false}
        options={cashboxes.map((c) => ({ value: c.id, label: `${c.name} (${c.currency})` }))}
        onSelect={setCashboxFilter}
        onClose={() => setCbFilterModal(false)}
      />

      <ActionSheetModal
        visible={!!actionItem}
        title={actionItem ? `Ордер №${actionItem.number}` : ''}
        actions={
          actionItem
            ? [
                {
                  label: 'Редагувати',
                  icon: 'create-outline',
                  onPress: () => openEdit(actionItem, false),
                },
                {
                  label: 'Копіювати',
                  icon: 'copy-outline',
                  onPress: () => openEdit(actionItem, true),
                },
                ...(actionItem.counterpartyId
                  ? [
                      {
                        label: 'Фільтр за контрагентом',
                        icon: 'funnel-outline' as const,
                        onPress: () =>
                          setCpFilter({
                            id: actionItem.counterpartyId!,
                            name: actionItem.counterpartyName || 'Клієнт',
                          }),
                      },
                    ]
                  : []),
                {
                  label: 'Видалити',
                  icon: 'trash-outline',
                  destructive: true,
                  onPress: () => handleDelete(actionItem),
                },
              ]
            : []
        }
        onClose={() => setActionItem(null)}
      />

      {/* Create / Edit Modal */}
      <Modal visible={formOpen} animationType="slide" onRequestClose={() => setFormOpen(false)}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <ScreenHeader
            title={editingId ? 'Редагування ордера' : 'Новий касовий ордер'}
            onBack={() => setFormOpen(false)}
          />
          <View style={styles.formBody}>
            <View style={styles.typeToggleRow}>
              <TouchableOpacity
                style={[
                  styles.typeBtn,
                  txType === 'INCOME' && { backgroundColor: '#059669', borderColor: '#059669' },
                ]}
                onPress={() => setTxType('INCOME')}
              >
                <Text
                  style={{
                    color: txType === 'INCOME' ? '#FFF' : colors.text,
                    fontWeight: '700',
                  }}
                >
                  Прихід (+)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.typeBtn,
                  txType === 'OUTCOME' && { backgroundColor: '#DC2626', borderColor: '#DC2626' },
                ]}
                onPress={() => setTxType('OUTCOME')}
              >
                <Text
                  style={{
                    color: txType === 'OUTCOME' ? '#FFF' : colors.text,
                    fontWeight: '700',
                  }}
                >
                  Витрата (-)
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.label, { color: colors.text }]}>Сума (₴) *</Text>
            <TextInput
              value={txAmount}
              onChangeText={setTxAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor="#9CA3AF"
              style={[
                styles.amountInput,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                },
              ]}
            />

            <SelectField
              label="Каса / Рахунок"
              required
              value={cashboxes.find((c) => c.id === txCashboxId)?.name}
              onPress={() => setFormCbModal(true)}
            />

            <SelectField
              label="Контрагент"
              value={counterparties.find((c) => c.id === txCpId)?.name}
              placeholder="Не вказано"
              onPress={() => setFormCpModal(true)}
            />

            <SelectField
              label="Стаття руху коштів"
              value={categories.find((c) => c.id === txCategoryId)?.name}
              placeholder="Не вказано"
              onPress={() => setFormCatModal(true)}
            />

            <Text style={[styles.label, { color: colors.text }]}>Дата</Text>
            <TextInput
              value={txDate}
              onChangeText={setTxDate}
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.card },
              ]}
            />

            <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>Коментар</Text>
            <TextInput
              value={txComment}
              onChangeText={setTxComment}
              placeholder="Призначення платежу..."
              placeholderTextColor="#9CA3AF"
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.card },
              ]}
            />

            <TouchableOpacity
              style={[
                styles.saveBtn,
                { backgroundColor: txType === 'INCOME' ? '#059669' : '#DC2626' },
              ]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>
                {saving ? 'Збереження...' : 'Зберегти операцію'}
              </Text>
            </TouchableOpacity>
          </View>

          <PickerModal
            visible={formCbModal}
            title="Каса / Рахунок"
            selectedValue={txCashboxId}
            searchable={false}
            options={cashboxes.map((c) => ({ value: c.id, label: `${c.name} (${c.currency})` }))}
            onSelect={setTxCashboxId}
            onClose={() => setFormCbModal(false)}
          />
          <PickerModal
            visible={formCatModal}
            title="Стаття"
            selectedValue={txCategoryId}
            allowClear
            clearLabel="Без статті"
            options={compatibleCategories.map((c) => ({ value: c.id, label: c.name }))}
            onSelect={setTxCategoryId}
            onClose={() => setFormCatModal(false)}
          />
          <PickerModal
            visible={formCpModal}
            title="Контрагент"
            selectedValue={txCpId}
            allowClear
            clearLabel="Без контрагента"
            options={counterparties.map((c) => ({ value: c.id, label: c.name, subtitle: c.phone }))}
            onSelect={setTxCpId}
            onClose={() => setFormCpModal(false)}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topSection: { padding: 12, gap: 8 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 16 },
  cbChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
  },
  activeCpChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: '#E0E7FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  listContent: { paddingHorizontal: 12, paddingBottom: 90, gap: 8 },
  card: { padding: 12, borderRadius: 12, borderWidth: 1 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontSize: 15, fontWeight: '600' },
  metaText: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  catSub: { fontSize: 12, color: '#4F46E5', marginTop: 2 },
  commentText: { fontSize: 12, color: '#6B7280', fontStyle: 'italic', marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '800' },
  formBody: { padding: 16 },
  typeToggleRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  typeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
  amountInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 12,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  saveBtn: {
    marginTop: 18,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
