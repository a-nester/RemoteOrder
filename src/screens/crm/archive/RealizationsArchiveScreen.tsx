import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StyleSheet,
} from 'react-native';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { RealizationService } from '../../../services/realization.service';
import { getErrorMessage } from '../../../services/api.client';
import { Realization } from '../../../types/realization';
import { formatDate, formatMoney } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import { EmptyState, LoadingState } from '../../../components/crm/CrmUI';

export default function RealizationsArchiveScreen() {
  const { colors } = useTheme();
  const nav = useCrmNav();

  const [items, setItems] = useState<Realization[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const all = await RealizationService.getAll({ includeDeleted: true });
      setItems((all || []).filter((r) => r.isDeleted));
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

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Видалені реалізації"
        subtitle={`${items.length} док.`}
        onBack={nav.pop}
      />

      {loading ? (
        <LoadingState />
      ) : (
        <FlatList
          data={items}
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
            <EmptyState icon="trash-outline" title="Видалених реалізацій немає" />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => nav.push({ name: 'RealizationDetails', id: item.id })}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.docNum, { color: colors.text }]}>№ {item.number}</Text>
                <StatusBadge status={item.status} />
              </View>
              <Text style={[styles.cpName, { color: colors.text }]}>
                {item.counterpartyName || 'Без клієнта'}
              </Text>
              <View style={styles.rowBetween}>
                <Text style={styles.meta}>{formatDate(item.date)}</Text>
                <Text style={styles.amount}>{formatMoney(item.amount)}</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { padding: 12, gap: 10 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1, gap: 4, opacity: 0.78 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  docNum: { fontSize: 15, fontWeight: '700', textDecorationLine: 'line-through' },
  cpName: { fontSize: 15, fontWeight: '500' },
  meta: { fontSize: 12, color: '#6B7280' },
  amount: { fontSize: 15, fontWeight: '700', color: '#6B7280' },
});
