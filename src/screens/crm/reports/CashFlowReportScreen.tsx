import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { ReportsService, CashFlowReportResponse } from '../../../services/reports.service';
import { FinanceService, Cashbox } from '../../../services/finance.service';
import { getErrorMessage } from '../../../services/api.client';
import { formatDateTime, formatMoney } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { DateQuickFilter, getPresetDates } from '../../../components/crm/DateQuickFilter';
import { EmptyState, LoadingState, SelectField, KpiCard } from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';

export default function CashFlowReportScreen() {
  const { colors } = useTheme();
  const nav = useCrmNav();

  const defaultMonth = useMemo(() => getPresetDates('month'), []);
  const [startDate, setStartDate] = useState(defaultMonth.start);
  const [endDate, setEndDate] = useState(defaultMonth.end);
  const [cashboxId, setCashboxId] = useState('');
  const [cashboxes, setCashboxes] = useState<Cashbox[]>([]);

  const [report, setReport] = useState<CashFlowReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [cbModal, setCbModal] = useState(false);

  useEffect(() => {
    FinanceService.getCashboxes().then(setCashboxes).catch(() => {});
  }, []);

  const generate = async () => {
    setLoading(true);
    try {
      const res = await ReportsService.getCashFlow({
        cashboxId: cashboxId || undefined,
        dateFrom: startDate || undefined,
        dateTo: endDate || undefined,
      });
      setReport(res);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Рух коштів" onBack={nav.pop} />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SelectField
            label="Каса / Рахунок"
            value={cashboxes.find((c) => c.id === cashboxId)?.name}
            placeholder="Всі каси"
            onPress={() => setCbModal(true)}
          />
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
            <Ionicons name="analytics-outline" size={18} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '700' }}>Сформувати звіт</Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <LoadingState />
        ) : !report ? (
          <EmptyState
            icon="cash-outline"
            title="Натисніть «Сформувати звіт» для отримання даних"
          />
        ) : (
          <>
            <View style={styles.kpiGrid}>
              <KpiCard label="Початковий" value={formatMoney(report.startBalance)} />
              <KpiCard
                label="Надходження"
                value={`+${formatMoney(report.totalIncome)}`}
                accentColor="#059669"
              />
            </View>
            <View style={styles.kpiGrid}>
              <KpiCard
                label="Витрати"
                value={`-${formatMoney(report.totalOutcome)}`}
                accentColor="#DC2626"
              />
              <KpiCard label="Кінцевий залишок" value={formatMoney(report.endBalance)} />
            </View>

            {/* Category Breakdown */}
            {(report.incomesByCategory?.length > 0 || report.outcomesByCategory?.length > 0) && (
              <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Деталізація по статтях
                </Text>
                {report.incomesByCategory?.map((c, idx) => (
                  <View key={`in-${idx}`} style={styles.catRow}>
                    <Text style={[styles.catName, { color: colors.text }]}>{c.name}</Text>
                    <Text style={{ color: '#059669', fontWeight: '700' }}>
                      +{formatMoney(c.amount)}
                    </Text>
                  </View>
                ))}
                {report.outcomesByCategory?.map((c, idx) => (
                  <View key={`out-${idx}`} style={styles.catRow}>
                    <Text style={[styles.catName, { color: colors.text }]}>{c.name}</Text>
                    <Text style={{ color: '#DC2626', fontWeight: '700' }}>
                      -{formatMoney(c.amount)}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Ledger */}
            <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 4 }]}>
              Журнал операцій ({report.ledger?.length || 0})
            </Text>
            {(report.ledger || []).map((row, idx) => {
              const isIn = row.type === 'INCOME';
              return (
                <View
                  key={`${row.id}-${idx}`}
                  style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.txTitle, { color: colors.text }]}>
                        №{row.number} • {row.categoryName || row.counterpartyName || 'Операція'}
                      </Text>
                      <Text style={styles.meta}>
                        {formatDateTime(row.date)} • {row.cashboxName}
                      </Text>
                      {row.counterpartyName ? (
                        <Text style={styles.meta}>{row.counterpartyName}</Text>
                      ) : null}
                      {row.comment ? <Text style={styles.comment}>{row.comment}</Text> : null}
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text
                        style={{
                          fontSize: 15,
                          fontWeight: '800',
                          color: isIn ? '#059669' : '#DC2626',
                        }}
                      >
                        {isIn ? '+' : '-'}
                        {formatMoney(row.amount)}
                      </Text>
                      <Text style={styles.meta}>Зал.: {formatMoney(row.runningBalance)}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>

      <PickerModal
        visible={cbModal}
        title="Каса / Рахунок"
        selectedValue={cashboxId}
        allowClear
        clearLabel="Всі каси"
        searchable={false}
        options={cashboxes.map((c) => ({ value: c.id, label: `${c.name} (${c.currency})` }))}
        onSelect={setCashboxId}
        onClose={() => setCbModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 12, paddingBottom: 40, gap: 10 },
  card: { padding: 12, borderRadius: 12, borderWidth: 1, gap: 8 },
  genBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 4,
  },
  kpiGrid: { flexDirection: 'row', gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  catRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  catName: { fontSize: 13 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  txTitle: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  comment: { fontSize: 12, color: '#6B7280', fontStyle: 'italic', marginTop: 2 },
});
