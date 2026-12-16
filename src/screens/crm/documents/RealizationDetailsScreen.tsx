import React, { useState, useEffect, useCallback } from 'react';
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
import { useAuthStore, hasUserAccess } from '../../../store/auth.store';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { RealizationService } from '../../../services/realization.service';
import { getErrorMessage } from '../../../services/api.client';
import { Realization, TtnPresetsResponse } from '../../../types/realization';
import { formatDateTime, formatMoney } from '../../../utils/price.utils';
import { getRealizationVatBreakdown } from '../../../utils/vat.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import { LoadingState, EmptyState } from '../../../components/crm/CrmUI';

interface Props {
  id: string;
}

export default function RealizationDetailsScreen({ id }: Props) {
  const { colors, isDark } = useTheme();
  const user = useAuthStore((s) => s.user);
  const nav = useCrmNav();

  const [doc, setDoc] = useState<Realization | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // VAT / TTN metadata state
  const [presets, setPresets] = useState<TtnPresetsResponse | null>(null);
  const [showTtnForm, setShowTtnForm] = useState(false);
  const [accountingNumber, setAccountingNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPosition, setDriverPosition] = useState('');
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [transportType, setTransportType] = useState('міжміський');
  const [vehicleLength, setVehicleLength] = useState('6');
  const [vehicleWidth, setVehicleWidth] = useState('1.97');
  const [vehicleHeight, setVehicleHeight] = useState('2.35');
  const [savingMeta, setSavingMeta] = useState(false);

  const canUnpost =
    user?.role === 'admin' || !!user?.permissions?.canUnpostRealization;

  const loadDoc = useCallback(async () => {
    setLoading(true);
    try {
      const data = await RealizationService.getById(id);
      setDoc(data);
      setAccountingNumber(data.accountingNumber || '');
      setDriverName(data.driverName || '');
      setDriverPosition(data.driverPosition || '');
      setVehicleInfo(data.vehicleInfo || '');
      setTransportType(data.transportType || 'міжміський');
      setVehicleLength(data.vehicleLength || '6');
      setVehicleWidth(data.vehicleWidth || '1.97');
      setVehicleHeight(data.vehicleHeight || '2.35');

      const isVat =
        data.salesType === 'з ПДВ' || data.counterpartyDefaultSalesType === 'з ПДВ';
      if (isVat) {
        RealizationService.getTtnPresets()
          .then(setPresets)
          .catch(() => {});
      }
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err, 'Не вдалося завантажити реалізацію'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDoc();
  }, [loadDoc]);

  const handlePost = async () => {
    if (!doc) return;
    setBusy(true);
    try {
      await RealizationService.postRealization(doc.id);
      Alert.alert('Успіх', 'Реалізацію проведено');
      await loadDoc();
    } catch (err: any) {
      const data = err?.response?.data;
      if (data?.code === 'INSUFFICIENT_STOCK' && Array.isArray(data?.details)) {
        const msg = data.details
          .map((d: any) => `• ${d.productName}: потрібно ${d.needed}, не вистачає ${d.missing}`)
          .join('\n');
        Alert.alert('Недостатньо залишків', msg);
      } else {
        Alert.alert('Помилка', getErrorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUnpost = async () => {
    if (!doc) return;
    setBusy(true);
    try {
      await RealizationService.unpostRealization(doc.id);
      Alert.alert('Успіх', 'Проведення скасовано');
      await loadDoc();
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOfficialDocs = async () => {
    if (!doc) return;
    setSavingMeta(true);
    try {
      await RealizationService.saveOfficialDocs(doc.id, {
        accountingNumber: accountingNumber || null,
        driverName: driverName || null,
        driverPosition: driverPosition || null,
        vehicleInfo: vehicleInfo || null,
        transportType: transportType || null,
        vehicleLength: vehicleLength || null,
        vehicleWidth: vehicleWidth || null,
        vehicleHeight: vehicleHeight || null,
      });
      Alert.alert('Збережено', 'Дані ТТН / офіційних документів оновлено');
      await loadDoc();
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSavingMeta(false);
    }
  };

  const incrementAccountingNum = () => {
    const base = accountingNumber || presets?.lastAccountingNumber || '0';
    const match = base.match(/^(.*?)(\d+)$/);
    if (match) {
      const next = String(parseInt(match[2], 10) + 1).padStart(match[2].length, '0');
      setAccountingNumber(`${match[1]}${next}`);
    } else {
      setAccountingNumber('1');
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Реалізація" onBack={nav.pop} />
        <LoadingState />
      </View>
    );
  }

  if (!doc) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Реалізація" onBack={nav.pop} />
        <EmptyState title="Документ не знайдено" />
      </View>
    );
  }

  const isVat =
    doc.salesType === 'з ПДВ' || doc.counterpartyDefaultSalesType === 'з ПДВ';
  const vatBreakdown = getRealizationVatBreakdown(doc);
  const isNetVatMode = vatBreakdown.isNetVatMode;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={`Реалізація №${doc.number}`}
        subtitle={formatDateTime(doc.date)}
        onBack={nav.pop}
        actions={
          doc.status !== 'POSTED' && !doc.isDeleted
            ? [
                {
                  icon: 'create-outline',
                  onPress: () => nav.push({ name: 'RealizationForm', id: doc.id }),
                },
              ]
            : []
        }
      />

      <ScrollView contentContainerStyle={styles.content}>
        {/* Header Summary Card */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.rowBetween}>
            <StatusBadge status={doc.status} size="md" />
            {doc.salesType ? <Text style={styles.salesTag}>{doc.salesType}</Text> : null}
          </View>

          <View style={styles.infoGrid}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Покупець</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {doc.counterpartyName || '—'}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Склад</Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {doc.warehouseName || '—'}
              </Text>
            </View>
            {doc.organizationName ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Організація</Text>
                <Text style={[styles.infoValue, { color: colors.text }]}>
                  {doc.organizationName}
                </Text>
              </View>
            ) : null}
            {doc.comment ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Коментар</Text>
                <Text style={[styles.infoValue, { color: colors.text }]}>{doc.comment}</Text>
              </View>
            ) : null}
          </View>

          <View style={[styles.totalBar, { borderTopColor: colors.border }]}>
            {isNetVatMode ? (
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.vatSummaryRow}>
                  <Text style={styles.vatSummaryLabel}>Разом без ПДВ</Text>
                  <Text style={[styles.vatSummaryVal, { color: colors.text }]}>
                    {formatMoney(vatBreakdown.totalWithoutVat)}
                  </Text>
                </View>
                <View style={styles.vatSummaryRow}>
                  <Text style={styles.vatSummaryLabel}>ПДВ (20%)</Text>
                  <Text style={[styles.vatSummaryVal, { color: colors.text }]}>
                    {formatMoney(vatBreakdown.vatAmount)}
                  </Text>
                </View>
                <View style={[styles.vatSummaryRow, { marginTop: 4 }]}>
                  <View>
                    <Text style={styles.infoLabel}>Всього з ПДВ</Text>
                    <Text style={[styles.totalAmount, { color: colors.primary }]}>
                      {formatMoney(vatBreakdown.totalWithVat)}
                    </Text>
                  </View>
                  {user?.role === 'admin' && doc.profit !== undefined && (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.infoLabel}>Прибуток</Text>
                      <Text style={[styles.profitValue, { color: '#059669' }]}>
                        {formatMoney(doc.profit)}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            ) : (
              <>
                <View>
                  <Text style={styles.infoLabel}>Загальна сума</Text>
                  <Text style={[styles.totalAmount, { color: colors.primary }]}>
                    {formatMoney(doc.amount)}
                  </Text>
                </View>
                {user?.role === 'admin' && doc.profit !== undefined && (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.infoLabel}>Прибуток</Text>
                    <Text style={[styles.profitValue, { color: '#059669' }]}>
                      {formatMoney(doc.profit)}
                    </Text>
                  </View>
                )}
              </>
            )}
          </View>
        </View>

        {/* Quick Cross-Actions */}
        {!doc.isDeleted && (
          <View style={styles.quickActionsRow}>
            {hasUserAccess(user, 'finance', 'transactions') && (
              <TouchableOpacity
                style={[styles.quickBtn, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}
                onPress={() =>
                  nav.push({
                    name: 'CashTransactions',
                    prefillCounterpartyId: doc.counterpartyId,
                    prefillAmount: Number(doc.amount || 0),
                    prefillType: 'INCOME',
                  })
                }
              >
                <Ionicons name="cash-outline" size={18} color="#059669" />
                <Text style={[styles.quickBtnText, { color: '#047857' }]}>Оплата</Text>
              </TouchableOpacity>
            )}
            {hasUserAccess(user, 'documents', 'buyerReturns') && (
              <TouchableOpacity
                style={[styles.quickBtn, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}
                onPress={() => nav.push({ name: 'BuyerReturnForm', fromRealizationId: doc.id })}
              >
                <Ionicons name="return-down-back-outline" size={18} color="#DC2626" />
                <Text style={[styles.quickBtnText, { color: '#B91C1C' }]}>Повернення</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.quickBtn, { backgroundColor: '#EEF2FF', borderColor: '#C7D2FE' }]}
              onPress={() => nav.push({ name: 'RealizationForm', copyFromId: doc.id })}
            >
              <Ionicons name="copy-outline" size={18} color="#4F46E5" />
              <Text style={[styles.quickBtnText, { color: '#4338CA' }]}>Копія</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* VAT / TTN Official Metadata Section */}
        {isVat && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TouchableOpacity
              style={styles.rowBetween}
              onPress={() => setShowTtnForm((v) => !v)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="document-attach-outline" size={20} color={colors.primary} />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Офіційні реквізити (ПДВ / ТТН)
                </Text>
              </View>
              <Ionicons
                name={showTtnForm ? 'chevron-up' : 'chevron-down'}
                size={20}
                color="#6B7280"
              />
            </TouchableOpacity>

            {showTtnForm && (
              <View style={{ marginTop: 12, gap: 10 }}>
                <View>
                  <Text style={[styles.inputLabel, { color: colors.text }]}>
                    Бухгалтерський №
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      value={accountingNumber}
                      onChangeText={setAccountingNumber}
                      placeholder={presets?.lastAccountingNumber || '№ документа'}
                      placeholderTextColor="#9CA3AF"
                      style={[
                        styles.input,
                        {
                          flex: 1,
                          color: colors.text,
                          borderColor: colors.border,
                          backgroundColor: isDark ? '#374151' : '#F9FAFB',
                        },
                      ]}
                    />
                    <TouchableOpacity
                      style={[styles.smallBtn, { backgroundColor: colors.primary }]}
                      onPress={incrementAccountingNum}
                    >
                      <Text style={{ color: '#FFF', fontWeight: '700' }}>+1</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View>
                  <Text style={[styles.inputLabel, { color: colors.text }]}>Водій</Text>
                  <TextInput
                    value={driverName}
                    onChangeText={setDriverName}
                    placeholder="ПІБ водія"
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
                  {presets?.drivers && presets.drivers.length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={{ marginTop: 6 }}
                      contentContainerStyle={{ gap: 6 }}
                    >
                      {presets.drivers.slice(0, 6).map((d, i) => (
                        <TouchableOpacity
                          key={i}
                          style={styles.presetChip}
                          onPress={() => {
                            setDriverName(d.value);
                            if (d.position) setDriverPosition(d.position);
                          }}
                        >
                          <Text style={styles.presetChipText}>{d.value}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                </View>

                <View>
                  <Text style={[styles.inputLabel, { color: colors.text }]}>Автомобіль</Text>
                  <TextInput
                    value={vehicleInfo}
                    onChangeText={setVehicleInfo}
                    placeholder="Марка та держ. номер"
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
                  {presets?.vehicles && presets.vehicles.length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={{ marginTop: 6 }}
                      contentContainerStyle={{ gap: 6 }}
                    >
                      {presets.vehicles.slice(0, 6).map((v, i) => (
                        <TouchableOpacity
                          key={i}
                          style={styles.presetChip}
                          onPress={() => {
                            setVehicleInfo(v.value);
                            if (v.length) setVehicleLength(v.length);
                            if (v.width) setVehicleWidth(v.width);
                            if (v.height) setVehicleHeight(v.height);
                            if (v.transportType) setTransportType(v.transportType);
                          }}
                        >
                          <Text style={styles.presetChipText}>{v.value}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inputLabel, { color: colors.text }]}>Довж. (м)</Text>
                    <TextInput
                      value={vehicleLength}
                      onChangeText={setVehicleLength}
                      style={[
                        styles.input,
                        {
                          color: colors.text,
                          borderColor: colors.border,
                          backgroundColor: isDark ? '#374151' : '#F9FAFB',
                        },
                      ]}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inputLabel, { color: colors.text }]}>Шир. (м)</Text>
                    <TextInput
                      value={vehicleWidth}
                      onChangeText={setVehicleWidth}
                      style={[
                        styles.input,
                        {
                          color: colors.text,
                          borderColor: colors.border,
                          backgroundColor: isDark ? '#374151' : '#F9FAFB',
                        },
                      ]}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.inputLabel, { color: colors.text }]}>Вис. (м)</Text>
                    <TextInput
                      value={vehicleHeight}
                      onChangeText={setVehicleHeight}
                      style={[
                        styles.input,
                        {
                          color: colors.text,
                          borderColor: colors.border,
                          backgroundColor: isDark ? '#374151' : '#F9FAFB',
                        },
                      ]}
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.saveMetaBtn, { backgroundColor: colors.primary }]}
                  onPress={handleSaveOfficialDocs}
                  disabled={savingMeta}
                >
                  <Text style={styles.saveMetaBtnText}>
                    {savingMeta ? 'Збереження...' : 'Зберегти реквізити ТТН'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Items List */}
        <Text style={[styles.itemsHeading, { color: colors.text }]}>
          Позиції ({doc.items?.length || 0})
        </Text>
        {(doc.items || []).map((item, idx) => {
          const line = vatBreakdown.lines[idx];
          return (
            <View
              key={item.id || idx}
              style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemName, { color: colors.text }]}>
                  {idx + 1}. {item.productName || item.productId}
                </Text>
                {isNetVatMode && line ? (
                  <View style={{ marginTop: 2 }}>
                    <Text style={styles.itemSub}>
                      {Number(item.quantity).toFixed(3).replace(/\.?0+$/, '')} {item.unit || 'шт'} ×{' '}
                      {formatMoney(line.priceNoVat)} (без ПДВ)
                    </Text>
                    <Text style={styles.itemSub}>
                      Ціна з ПДВ: {formatMoney(line.priceWithVat)}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.itemSub}>
                    {Number(item.quantity).toFixed(3).replace(/\.?0+$/, '')} {item.unit || 'шт'} ×{' '}
                    {formatMoney(item.price)}
                  </Text>
                )}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.itemTotal, { color: colors.text }]}>
                  {formatMoney(isNetVatMode && line ? line.sumNoVat : item.total)}
                </Text>
                {isNetVatMode && line && (
                  <Text style={styles.itemSub}>без ПДВ</Text>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>

      {/* Sticky Footer Action Bar */}
      {!doc.isDeleted && (
        <View
          style={[
            styles.footerBar,
            { backgroundColor: colors.card, borderTopColor: colors.border },
          ]}
        >
          {doc.status !== 'POSTED' ? (
            <>
              <TouchableOpacity
                style={[styles.footerBtnOutline, { borderColor: colors.primary }]}
                onPress={() => nav.push({ name: 'RealizationForm', id: doc.id })}
              >
                <Ionicons name="create-outline" size={18} color={colors.primary} />
                <Text style={{ color: colors.primary, fontWeight: '700' }}>Редагувати</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.footerBtnPrimary, { backgroundColor: '#059669' }]}
                onPress={handlePost}
                disabled={busy}
              >
                <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                  {busy ? 'Проведення...' : 'Провести'}
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            canUnpost && (
              <TouchableOpacity
                style={[styles.footerBtnPrimary, { backgroundColor: '#D97706' }]}
                onPress={handleUnpost}
                disabled={busy}
              >
                <Ionicons name="return-up-back-outline" size={18} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                  {busy ? 'Скасування...' : 'Скасувати проведення'}
                </Text>
              </TouchableOpacity>
            )
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 12, paddingBottom: 100, gap: 12 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  salesTag: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4338CA',
    backgroundColor: '#E0E7FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  infoGrid: { marginTop: 12, gap: 8 },
  infoRow: { gap: 2 },
  infoLabel: { fontSize: 11, color: '#6B7280', textTransform: 'uppercase', fontWeight: '600' },
  infoValue: { fontSize: 15, fontWeight: '500' },
  totalBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  totalAmount: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  profitValue: { fontSize: 16, fontWeight: '700', marginTop: 2 },
  vatSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  vatSummaryLabel: { fontSize: 13, color: '#6B7280', fontWeight: '600' },
  vatSummaryVal: { fontSize: 14, fontWeight: '700' },
  quickActionsRow: { flexDirection: 'row', gap: 8 },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  quickBtnText: { fontSize: 13, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  inputLabel: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  smallBtn: {
    paddingHorizontal: 14,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  presetChip: {
    backgroundColor: '#E0E7FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  presetChipText: { fontSize: 12, color: '#4338CA', fontWeight: '600' },
  saveMetaBtn: {
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  saveMetaBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  itemsHeading: { fontSize: 16, fontWeight: '700', marginTop: 4 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  itemName: { fontSize: 14, fontWeight: '600' },
  itemSub: { fontSize: 12, color: '#6B7280', marginTop: 3 },
  itemTotal: { fontSize: 15, fontWeight: '700' },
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  footerBtnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
  },
});
