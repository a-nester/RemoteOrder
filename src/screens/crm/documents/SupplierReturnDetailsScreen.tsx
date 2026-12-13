import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { supplierReturnService, SupplierReturn } from '../../../services/supplierReturn.service';
import { getErrorMessage } from '../../../services/api.client';
import { formatDateTime, formatMoney } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import { LoadingState, EmptyState } from '../../../components/crm/CrmUI';

export default function SupplierReturnDetailsScreen({ id }: { id: string }) {
  const { colors } = useTheme();
  const nav = useCrmNav();
  const [doc, setDoc] = useState<SupplierReturn | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await supplierReturnService.getById(id);
      setDoc(data);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Повернення постачальнику" onBack={nav.pop} />
        <LoadingState />
      </View>
    );
  }
  if (!doc) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Повернення постачальнику" onBack={nav.pop} />
        <EmptyState title="Документ не знайдено" />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title={`Повернення №${doc.number}`}
        subtitle={formatDateTime(doc.date)}
        onBack={nav.pop}
        actions={
          doc.status !== 'POSTED'
            ? [{ icon: 'create-outline', onPress: () => nav.push({ name: 'SupplierReturnForm', id: doc.id }) }]
            : []
        }
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <StatusBadge status={doc.status} size="md" />
          <View style={styles.infoBlock}>
            <Text style={styles.label}>Постачальник</Text>
            <Text style={[styles.val, { color: colors.text }]}>{doc.supplierName || '—'}</Text>
            <Text style={styles.label}>Склад</Text>
            <Text style={[styles.val, { color: colors.text }]}>{doc.warehouseName || '—'}</Text>
            {doc.comment ? (
              <>
                <Text style={styles.label}>Коментар</Text>
                <Text style={[styles.val, { color: colors.text }]}>{doc.comment}</Text>
              </>
            ) : null}
          </View>
          <View style={[styles.totalRow, { borderTopColor: colors.border }]}>
            <Text style={styles.label}>Сума</Text>
            <Text style={[styles.totalVal, { color: colors.primary }]}>
              {formatMoney(doc.totalAmount)}
            </Text>
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Товари ({doc.items?.length || 0})
        </Text>
        {(doc.items || []).map((it, idx) => (
          <View
            key={it.id || idx}
            style={[styles.itemCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemName, { color: colors.text }]}>
                {idx + 1}. {it.productName || it.productId}
              </Text>
              <Text style={styles.sub}>
                {it.quantity} × {formatMoney(it.price)}
              </Text>
            </View>
            <Text style={[styles.itemTotal, { color: colors.text }]}>{formatMoney(it.total)}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
        {doc.status !== 'POSTED' ? (
          <>
            <TouchableOpacity
              style={[styles.btnOutline, { borderColor: colors.primary }]}
              onPress={() => nav.push({ name: 'SupplierReturnForm', id: doc.id })}
            >
              <Text style={{ color: colors.primary, fontWeight: '700' }}>Редагувати</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btnPrimary, { backgroundColor: '#059669' }]}
              disabled={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  await supplierReturnService.postDocument(doc.id);
                  await load();
                } catch (err: any) {
                  const data = err?.response?.data;
                  if (data?.code === 'INSUFFICIENT_STOCK' && Array.isArray(data?.details)) {
                    Alert.alert(
                      'Недостатньо залишків',
                      data.details
                        .map((d: any) => `• ${d.productName}: потрібно ${d.needed}, не вистачає ${d.missing}`)
                        .join('\n')
                    );
                  } else {
                    Alert.alert('Помилка', getErrorMessage(err));
                  }
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Ionicons name="checkmark-circle-outline" size={18} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '700' }}>
                {busy ? 'Проведення...' : 'Провести'}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={[styles.btnPrimary, { backgroundColor: '#D97706' }]}
            disabled={busy}
            onPress={async () => {
              setBusy(true);
              try {
                await supplierReturnService.unpostDocument(doc.id);
                await load();
              } catch (err) {
                Alert.alert('Помилка', getErrorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Ionicons name="return-up-back-outline" size={18} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '700' }}>
              {busy ? 'Скасування...' : 'Скасувати проведення'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 12, paddingBottom: 100, gap: 10 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1 },
  infoBlock: { marginTop: 12, gap: 4 },
  label: { fontSize: 11, color: '#6B7280', textTransform: 'uppercase', fontWeight: '600', marginTop: 6 },
  val: { fontSize: 15, fontWeight: '500' },
  totalRow: { marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  totalVal: { fontSize: 20, fontWeight: '800', marginTop: 2 },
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
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    paddingBottom: 22,
    borderTopWidth: 1,
  },
  btnOutline: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  btnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
  },
});
