import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { ClientPriceDocumentsService } from '../../../services/clientPriceDocuments.service';
import { getErrorMessage } from '../../../services/api.client';
import { ClientPriceDocument } from '../../../types/clientPriceDocument';
import { formatDate } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SearchBar } from '../../../components/crm/SearchBar';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import {
  EmptyState,
  LoadingState,
  FloatingButton,
  ActionSheetModal,
  SheetAction,
} from '../../../components/crm/CrmUI';

export default function ClientPriceDocumentsScreen() {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'APPLIED'>('ALL');
  const [docs, setDocs] = useState<ClientPriceDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionDoc, setActionDoc] = useState<ClientPriceDocument | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await ClientPriceDocumentsService.fetchDocuments();
      setDocs(data || []);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs.filter((d) => {
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (q) {
        const hay = `${d.number || ''} ${d.counterpartyName || ''} ${d.comment || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [docs, search, statusFilter]);

  const getActions = (doc: ClientPriceDocument): SheetAction[] => {
    const actions: SheetAction[] = [
      {
        label: doc.status === 'APPLIED' ? 'Переглянути' : 'Редагувати',
        icon: doc.status === 'APPLIED' ? 'eye-outline' : 'create-outline',
        onPress: () => nav.push({ name: 'ClientPriceDocumentEditor', id: doc.id }),
      },
      {
        label: 'Копіювати',
        icon: 'copy-outline',
        onPress: async () => {
          try {
            const copy = await ClientPriceDocumentsService.copyDocument(doc.id);
            nav.push({ name: 'ClientPriceDocumentEditor', id: copy.id });
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      },
    ];
    if (doc.status === 'DRAFT') {
      actions.push({
        label: 'Застосувати (провести)',
        icon: 'checkmark-circle-outline',
        color: '#059669',
        onPress: async () => {
          try {
            await ClientPriceDocumentsService.applyDocument(doc.id);
            loadData(true);
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      });
      actions.push({
        label: 'Видалити',
        icon: 'trash-outline',
        destructive: true,
        onPress: () =>
          Alert.alert('Видалення', `Видалити документ №${doc.number}?`, [
            { text: 'Скасувати', style: 'cancel' },
            {
              text: 'Видалити',
              style: 'destructive',
              onPress: async () => {
                try {
                  await ClientPriceDocumentsService.deleteDocument(doc.id);
                  loadData(true);
                } catch (err) {
                  Alert.alert('Помилка', getErrorMessage(err));
                }
              },
            },
          ]),
      });
    } else {
      actions.push({
        label: 'Скасувати проведення',
        icon: 'return-up-back-outline',
        color: '#D97706',
        onPress: async () => {
          try {
            await ClientPriceDocumentsService.unpostDocument(doc.id);
            loadData(true);
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      });
    }
    return actions;
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Установка цін клієнтів"
        subtitle={`${filtered.length} док.`}
        onBack={nav.pop}
      />

      <View style={styles.filters}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Номер або клієнт..." />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['ALL', 'DRAFT', 'APPLIED'] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <TouchableOpacity
                key={st}
                onPress={() => setStatusFilter(st)}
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
                  {st === 'ALL' ? 'Всі' : st === 'DRAFT' ? 'Чернетка' : 'Проведено'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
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
                loadData(true);
              }}
            />
          }
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState icon="pricetag-outline" title="Документів індивідуальних цін немає" />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => nav.push({ name: 'ClientPriceDocumentEditor', id: item.id })}
              onLongPress={() => setActionDoc(item)}
            >
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.docNum, { color: colors.text }]}>№ {item.number}</Text>
                  <StatusBadge status={item.status} />
                </View>
                <TouchableOpacity onPress={() => setActionDoc(item)}>
                  <Ionicons name="ellipsis-vertical" size={18} color="#6B7280" />
                </TouchableOpacity>
              </View>
              <Text style={[styles.cpName, { color: colors.text }]}>
                {item.counterpartyName || 'Клієнт'}
              </Text>
              <Text style={styles.meta}>
                {formatDate(item.date)} • Тип ціни: {item.priceTypeName || 'Стандарт'}
              </Text>
              {item.comment ? <Text style={styles.comment}>{item.comment}</Text> : null}
            </TouchableOpacity>
          )}
        />
      )}

      <FloatingButton onPress={() => nav.push({ name: 'ClientPriceDocumentEditor' })} />

      <ActionSheetModal
        visible={!!actionDoc}
        title={actionDoc ? `Документ №${actionDoc.number}` : ''}
        actions={actionDoc ? getActions(actionDoc) : []}
        onClose={() => setActionDoc(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filters: { padding: 12, gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  list: { paddingHorizontal: 12, paddingBottom: 90, gap: 10 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  docNum: { fontSize: 15, fontWeight: '700' },
  cpName: { fontSize: 15, fontWeight: '600' },
  meta: { fontSize: 12, color: '#6B7280' },
  comment: { fontSize: 12, color: '#6B7280', fontStyle: 'italic' },
});
