import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { ReportsService, GroupedReconciliation, ReconciliationLedgerRow } from '../../../services/reports.service';
import { CounterpartyService } from '../../../services/counterparty.service';
import { getErrorMessage } from '../../../services/api.client';
import { Counterparty, CounterpartyGroup } from '../../../types/counterparty';
import { formatDate, formatMoney } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { DateQuickFilter, getPresetDates } from '../../../components/crm/DateQuickFilter';
import { EmptyState, LoadingState, SelectField, KpiCard } from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';

const getDocLabel = (r: ReconciliationLedgerRow) => {
  if (r.type === 'REALIZATION') return `Реалізація №${r.docNumber}`;
  if (r.type === 'GOODS_RECEIPT') return `Надходження №${r.docNumber}`;
  if (r.type === 'INCOME') return `Прибутковий ордер №${r.docNumber}`;
  if (r.type === 'OUTCOME') return `Видатковий ордер №${r.docNumber}`;
  if (r.type === 'BUYER_RETURN') return `Повернення покупця №${r.docNumber}`;
  if (r.type === 'SUPPLIER_RETURN') return `Повернення постач. №${r.docNumber}`;
  return `Документ №${r.docNumber}`;
};

export default function ReconciliationReportScreen() {
  const { colors } = useTheme();
  const nav = useCrmNav();

  const defaultMonth = useMemo(() => getPresetDates('month'), []);
  const [startDate, setStartDate] = useState(defaultMonth.start);
  const [endDate, setEndDate] = useState(defaultMonth.end);
  const [counterpartyId, setCounterpartyId] = useState('');
  const [groupId, setGroupId] = useState('');

  const [counterparties, setCounterparties] = useState<Counterparty[]>([]);
  const [groups, setGroups] = useState<CounterpartyGroup[]>([]);
  const [data, setData] = useState<GroupedReconciliation[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [hasData, setHasData] = useState(false);

  const [cpModal, setCpModal] = useState(false);
  const [grpModal, setGrpModal] = useState(false);

  useEffect(() => {
    Promise.all([
      CounterpartyService.getAll().catch(() => []),
      CounterpartyService.getGroups().catch(() => []),
    ]).then(([cps, grps]) => {
      setCounterparties(cps);
      setGroups(grps);
    });
  }, []);

  const generate = async () => {
    if (!counterpartyId && !groupId) {
      Alert.alert('Увага', 'Оберіть контрагента або групу контрагентів');
      return;
    }
    setLoading(true);
    try {
      const grouped = await ReportsService.getReconciliation({
        counterpartyId: counterpartyId || undefined,
        groupId: groupId || undefined,
        dateFrom: startDate || undefined,
        dateTo: endDate || undefined,
      });
      setData(grouped);
      setHasData(true);
      if (grouped.length === 1) {
        setExpanded({ [grouped[0].counterpartyId]: true });
      }
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const getCpName = (id: string) =>
    counterparties.find((c) => c.id === id)?.name || 'Контрагент';

  const globals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    let endBal = 0;
    data.forEach((g) => {
      endBal += Number(g.endBalance || 0);
      g.ledger.forEach((r) => {
        debit += parseFloat(r.debit) || 0;
        credit += parseFloat(r.credit) || 0;
      });
    });
    return { debit, credit, endBal };
  }, [data]);

  const openLinkedDoc = (row: ReconciliationLedgerRow) => {
    if (row.type === 'REALIZATION') nav.push({ name: 'RealizationDetails', id: row.documentId });
    else if (row.type === 'GOODS_RECEIPT') nav.push({ name: 'GoodsReceiptEdit', id: row.documentId });
    else if (row.type === 'BUYER_RETURN') nav.push({ name: 'BuyerReturnDetails', id: row.documentId });
    else if (row.type === 'SUPPLIER_RETURN') nav.push({ name: 'SupplierReturnDetails', id: row.documentId });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Акт звірки" onBack={nav.pop} />

      <View style={styles.controls}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <SelectField
              label="Контрагент"
              value={counterparties.find((c) => c.id === counterpartyId)?.name}
              placeholder="Оберіть..."
              onPress={() => setCpModal(true)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <SelectField
              label="Або група"
              value={groups.find((g) => g.id === groupId)?.name}
              placeholder="Оберіть..."
              onPress={() => setGrpModal(true)}
            />
          </View>
        </View>

        <DateQuickFilter
          startDate={startDate}
          endDate={endDate}
          onChange={(s, e) => {
            setStartDate(s);
            setEndDate(e);
          }}
        />

        <TouchableOpacity
          style={[styles.genBtn, { backgroundColor: colors.primary }]}
          onPress={generate}
          disabled={loading}
        >
          <Ionicons name="search-outline" size={18} color="#FFF" />
          <Text style={{ color: '#FFF', fontWeight: '700' }}>Сформувати акт звірки</Text>
        </TouchableOpacity>

        {hasData && (
          <View style={styles.kpiRow}>
            <KpiCard label="Дебет (+)" value={formatMoney(globals.debit)} />
            <KpiCard label="Кредит (-)" value={formatMoney(globals.credit)} accentColor="#059669" />
            <KpiCard
              label={globals.endBal >= 0 ? 'Нам винні' : 'Ми винні'}
              value={formatMoney(Math.abs(globals.endBal))}
              accentColor={globals.endBal > 0 ? '#DC2626' : '#059669'}
            />
          </View>
        )}
      </View>

      {loading ? (
        <LoadingState />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => item.counterpartyId}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="document-text-outline"
              title={
                hasData
                  ? 'Операцій за обраним фільтром немає'
                  : 'Оберіть контрагента або групу та натисніть «Сформувати»'
              }
            />
          }
          renderItem={({ item }) => {
            const isExp = !!expanded[item.counterpartyId];
            return (
              <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <TouchableOpacity
                  style={styles.rowBetween}
                  onPress={() =>
                    setExpanded((p) => ({ ...p, [item.counterpartyId]: !p[item.counterpartyId] }))
                  }
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cpName, { color: colors.text }]}>
                      {getCpName(item.counterpartyId)}
                    </Text>
                    <Text style={styles.meta}>
                      Поч. сальдо: {formatMoney(item.startBalance)} • Операцій: {item.ledger.length}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', marginRight: 8 }}>
                    <Text
                      style={[
                        styles.endBal,
                        { color: item.endBalance > 0 ? '#DC2626' : '#059669' },
                      ]}
                    >
                      {formatMoney(item.endBalance)}
                    </Text>
                  </View>
                  <Ionicons
                    name={isExp ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color="#6B7280"
                  />
                </TouchableOpacity>

                {isExp && (
                  <View style={[styles.ledgerBox, { borderTopColor: colors.border }]}>
                    {item.ledger.map((row, idx) => {
                      const deb = parseFloat(row.debit) || 0;
                      const cred = parseFloat(row.credit) || 0;
                      return (
                        <TouchableOpacity
                          key={`${row.documentId}-${idx}`}
                          style={[styles.ledgerRow, { borderBottomColor: colors.border }]}
                          onPress={() => openLinkedDoc(row)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.docLabel, { color: colors.primary }]}>
                              {getDocLabel(row)}
                            </Text>
                            <Text style={styles.meta}>{formatDate(row.date)}</Text>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            {deb !== 0 && (
                              <Text style={{ fontSize: 13, fontWeight: '700', color: '#DC2626' }}>
                                Дт +{formatMoney(deb)}
                              </Text>
                            )}
                            {cred !== 0 && (
                              <Text style={{ fontSize: 13, fontWeight: '700', color: '#059669' }}>
                                Кт -{formatMoney(cred)}
                              </Text>
                            )}
                            <Text style={styles.meta}>
                              Борг: {formatMoney(row.runningBalance)}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          }}
        />
      )}

      <PickerModal
        visible={cpModal}
        title="Оберіть контрагента"
        selectedValue={counterpartyId}
        allowClear
        clearLabel="Не вибрано"
        options={counterparties.map((c) => ({ value: c.id, label: c.name, subtitle: c.phone }))}
        onSelect={(v) => {
          setCounterpartyId(v);
          if (v) setGroupId('');
        }}
        onClose={() => setCpModal(false)}
      />

      <PickerModal
        visible={grpModal}
        title="Оберіть групу"
        selectedValue={groupId}
        allowClear
        clearLabel="Не вибрано"
        options={groups.map((g) => ({ value: g.id, label: g.name }))}
        onSelect={(v) => {
          setGroupId(v);
          if (v) setCounterpartyId('');
        }}
        onClose={() => setGrpModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  controls: { padding: 12, gap: 8 },
  genBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
  },
  kpiRow: { flexDirection: 'row', gap: 6 },
  list: { paddingHorizontal: 12, paddingBottom: 32, gap: 10 },
  card: { padding: 12, borderRadius: 12, borderWidth: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center' },
  cpName: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  endBal: { fontSize: 15, fontWeight: '800' },
  ledgerBox: { marginTop: 10, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth },
  ledgerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  docLabel: { fontSize: 13, fontWeight: '600' },
});
