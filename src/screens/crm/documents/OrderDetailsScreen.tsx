import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useAuthStore, hasUserAccess } from '../../../store/auth.store';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { CrmOrderService } from '../../../services/crmOrder.service';
import { RealizationService } from '../../../services/realization.service';
import { getErrorMessage } from '../../../services/api.client';
import { Order, OrderStatus } from '../../../models/Order';
import * as OrdersDb from '../../../db/ordersDb';
import { useOrdersStore } from '../../../store/orders.store';
import OrderCreateScreen from '../../orders/OrderCreateScreen';
import { formatDateTime, formatMoney } from '../../../utils/price.utils';
import {
  calculateVatDocumentTotals,
  priceNoVatToWithVat,
  round2,
} from '../../../utils/vat.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import { LoadingState, EmptyState } from '../../../components/crm/CrmUI';

export default function OrderDetailsScreen({ orderId }: { orderId: string }) {
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);
  const nav = useCrmNav();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    try {
      const local = OrdersDb.getOrderById(orderId);
      if (local) {
        setOrder(local);
      }
      // If locally modified offline (PENDING), keep local version as source of truth until synced
      if (local?.syncStatus === 'PENDING') {
        setLoading(false);
        return;
      }
      const data = await CrmOrderService.getOrder(orderId);
      setOrder(data);
    } catch (err) {
      const local = OrdersDb.getOrderById(orderId);
      if (local) {
        setOrder(local);
      } else {
        Alert.alert('Помилка', getErrorMessage(err, 'Не вдалося завантажити замовлення'));
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  const handleOpenEdit = () => {
    if (!order) return;
    useOrdersStore.getState().loadOrderForEditing(order);
    setIsEditing(true);
  };

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleStatusChange = async (status: OrderStatus) => {
    if (!order) return;
    setBusy(true);
    try {
      const updated = await CrmOrderService.updateOrder(order.id, { status });
      setOrder(updated);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRealization = async () => {
    if (!order) return;
    Alert.alert(
      'Створити реалізацію',
      `Створити реалізацію на основі замовлення №${order.docNumber || order.id.slice(0, 8)}?`,
      [
        { text: 'Скасувати', style: 'cancel' },
        {
          text: 'Створити',
          onPress: async () => {
            setBusy(true);
            try {
              const real = await RealizationService.createFromOrder(order.id);
              Alert.alert('Успіх', `Реалізацію №${real.number || ''} створено`);
              nav.push({ name: 'RealizationDetails', id: real.id });
            } catch (err) {
              Alert.alert('Помилка', getErrorMessage(err));
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Замовлення" onBack={nav.pop} />
        <LoadingState />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Замовлення" onBack={nav.pop} />
        <EmptyState title="Замовлення не знайдено" />
      </View>
    );
  }

  if (isEditing) {
    return (
      <OrderCreateScreen
        onBack={() => {
          useOrdersStore.getState().clearDraft();
          setIsEditing(false);
        }}
        onSaveSuccess={() => {
          setIsEditing(false);
          loadOrder();
          useOrdersStore.getState().loadAllOrders();
        }}
      />
    );
  }

  const isNetVatMode = order.priceIncludesVat === false;
  const vatTotals = isNetVatMode ? calculateVatDocumentTotals(order.items || []) : null;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={`Замовлення ${order.docNumber || '#' + order.id.slice(0, 8)}`}
        subtitle={formatDateTime(order.date)}
        onBack={nav.pop}
        actions={
          !order.isDeleted
            ? [{ icon: 'create-outline', onPress: handleOpenEdit }]
            : undefined
        }
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <StatusBadge status={order.status} size="md" />
          <Text style={styles.label}>Контрагент</Text>
          <Text style={[styles.val, { color: colors.text }]}>{order.counterpartyName}</Text>
          {order.comment ? (
            <>
              <Text style={styles.label}>Коментар</Text>
              <Text style={[styles.val, { color: colors.text }]}>{order.comment}</Text>
            </>
          ) : null}

          <View style={[styles.statusRow, { borderTopColor: colors.border }]}>
            {(['NEW', 'ACCEPTED', 'COMPLETED'] as OrderStatus[]).map((st) => {
              const active = order.status === st;
              const isNetVatMode = order.priceIncludesVat === false;
  const vatTotals = isNetVatMode ? calculateVatDocumentTotals(order.items || []) : null;

  return (
                <TouchableOpacity
                  key={st}
                  disabled={busy}
                  onPress={() => handleStatusChange(st)}
                  style={[
                    styles.statusPill,
                    { backgroundColor: active ? colors.primary : '#E5E7EB' },
                  ]}
                >
                  <Text style={{ color: active ? '#FFF' : '#111827', fontWeight: '700', fontSize: 12 }}>
                    {st === 'NEW' ? 'Нове' : st === 'ACCEPTED' ? 'Прийнято' : 'Виконано'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[styles.totalRow, { borderTopColor: colors.border }]}>
            {isNetVatMode && vatTotals ? (
              <View style={{ gap: 4 }}>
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
                <View style={[styles.vatSummaryRow, { marginTop: 4 }]}>
                  <Text style={[styles.label, { marginTop: 0 }]}>Всього з ПДВ</Text>
                  <Text style={[styles.totalVal, { color: colors.primary, marginTop: 0 }]}>
                    {formatMoney(vatTotals.totalWithVat)}
                  </Text>
                </View>
              </View>
            ) : (
              <>
                <Text style={styles.label}>Сума замовлення</Text>
                <Text style={[styles.totalVal, { color: colors.primary }]}>
                  {formatMoney(order.amount)}
                </Text>
              </>
            )}
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Позиції ({order.items?.length || 0})
        </Text>
        {(order.items || []).map((it, idx) => {
          const lineTotalNoVat = isNetVatMode ? round2(Number(it.quantity || 0) * Number(it.price || 0)) : it.total;
          return (
            <View
              key={it.id || idx}
              style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemName, { color: colors.text }]}>
                  {idx + 1}. {it.productName}
                </Text>
                {isNetVatMode ? (
                  <View style={{ marginTop: 2 }}>
                    <Text style={styles.sub}>
                      {it.quantity} {it.unit || 'шт'} × {formatMoney(it.price)} (без ПДВ)
                    </Text>
                    <Text style={styles.sub}>
                      Ціна з ПДВ: {formatMoney(priceNoVatToWithVat(it.price))}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.sub}>
                    {it.quantity} {it.unit || 'шт'} × {formatMoney(it.price)}
                  </Text>
                )}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.itemTotal, { color: colors.text }]}>
                  {formatMoney(lineTotalNoVat)}
                </Text>
                {isNetVatMode && <Text style={styles.sub}>без ПДВ</Text>}
              </View>
            </View>
          );
        })}
      </ScrollView>

      {!order.isDeleted && (
        <View style={[styles.footer, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
          <View style={styles.footerRow}>
            <TouchableOpacity
              style={[styles.editOrderBtn, { backgroundColor: colors.primary }]}
              disabled={busy}
              onPress={handleOpenEdit}
            >
              <Ionicons name="create-outline" size={18} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 14 }}>
                Редагувати
              </Text>
            </TouchableOpacity>
            {hasUserAccess(user, 'documents', 'realizations') && (
              <TouchableOpacity
                style={[styles.createRealBtn, { backgroundColor: '#059669', flex: 1.3 }]}
                disabled={busy}
                onPress={handleCreateRealization}
              >
                <Ionicons name="receipt-outline" size={18} color="#FFF" />
                <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 14 }}>
                  {busy ? 'Обробка...' : 'Реалізація'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 12, paddingBottom: 100, gap: 10 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1 },
  label: { fontSize: 11, color: '#6B7280', textTransform: 'uppercase', fontWeight: '600', marginTop: 10 },
  val: { fontSize: 15, fontWeight: '600', marginTop: 2 },
  statusRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  statusPill: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 8 },
  totalRow: { marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  totalVal: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  vatSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  vatSummaryLabel: { fontSize: 13, color: '#6B7280', fontWeight: '600' },
  vatSummaryVal: { fontSize: 14, fontWeight: '700' },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginTop: 4 },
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
  sub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  itemTotal: { fontSize: 15, fontWeight: '700' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 12,
    paddingBottom: 22,
    borderTopWidth: 1,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editOrderBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: 10,
  },
  createRealBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
  },
});
