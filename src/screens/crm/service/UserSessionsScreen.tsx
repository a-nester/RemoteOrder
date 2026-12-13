import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from 'react-native';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { SessionService, UserSessionItem } from '../../../services/session.service';
import { getErrorMessage } from '../../../services/api.client';
import { formatDateTime } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SearchBar } from '../../../components/crm/SearchBar';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import { EmptyState, LoadingState, KpiCard } from '../../../components/crm/CrmUI';

const PAGE_SIZE = 30;

export default function UserSessionsScreen() {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [sessions, setSessions] = useState<UserSessionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await SessionService.getSessions({
        search: search.trim() || undefined,
        role: roleFilter || undefined,
        limit: PAGE_SIZE,
        offset,
      });
      setSessions(res.sessions || []);
      setTotal(res.total || 0);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, offset]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const uniqueAccounts = new Set(sessions.map((s) => s.userEmail)).size;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Моніторинг сесій входу"
        subtitle={`Всього: ${total}`}
        onBack={nav.pop}
        actions={[{ icon: 'refresh-outline', onPress: loadSessions }]}
      />

      <View style={styles.controls}>
        <View style={styles.kpiRow}>
          <KpiCard label="Всього сесій" value={total} />
          <KpiCard label="Унікальних (стор.)" value={uniqueAccounts} accentColor="#059669" />
        </View>

        <SearchBar
          value={search}
          onChangeText={(txt) => {
            setSearch(txt);
            setOffset(0);
          }}
          placeholder="Email, IP або пристрій..."
        />

        <View style={{ flexDirection: 'row', gap: 6 }}>
          {['', 'admin', 'manager', 'client'].map((r) => {
            const active = roleFilter === r;
            return (
              <TouchableOpacity
                key={r || 'ALL'}
                onPress={() => {
                  setRoleFilter(r);
                  setOffset(0);
                }}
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
                  {r === '' ? 'Всі' : r === 'admin' ? 'Адмін' : r === 'manager' ? 'Менеджер' : 'Клієнт'}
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
          data={sessions}
          keyExtractor={(item, i) => item.id || String(i)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<EmptyState icon="shield-checkmark-outline" title="Сесій не знайдено" />}
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.email, { color: colors.text }]} numberOfLines={1}>
                  {item.userEmail}
                </Text>
                <StatusBadge status={item.userRole} />
              </View>
              <Text style={styles.meta}>{formatDateTime(item.loginTime)}</Text>
              <Text style={styles.meta}>
                {item.device || 'Пристрій'} • IP: {item.ipAddress || '—'}
                {item.region ? ` • ${item.region}` : ''}
              </Text>
            </View>
          )}
          ListFooterComponent={
            total > PAGE_SIZE ? (
              <View style={styles.pager}>
                <TouchableOpacity
                  disabled={offset === 0}
                  onPress={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                  style={[styles.pageBtn, offset === 0 && { opacity: 0.4 }]}
                >
                  <Text style={{ color: colors.primary, fontWeight: '700' }}>← Назад</Text>
                </TouchableOpacity>
                <Text style={styles.meta}>
                  {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} з {total}
                </Text>
                <TouchableOpacity
                  disabled={offset + PAGE_SIZE >= total}
                  onPress={() => setOffset(offset + PAGE_SIZE)}
                  style={[styles.pageBtn, offset + PAGE_SIZE >= total && { opacity: 0.4 }]}
                >
                  <Text style={{ color: colors.primary, fontWeight: '700' }}>Далі →</Text>
                </TouchableOpacity>
              </View>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  controls: { padding: 12, gap: 8 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 14 },
  list: { paddingHorizontal: 12, paddingBottom: 32, gap: 8 },
  card: { padding: 12, borderRadius: 12, borderWidth: 1, gap: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  email: { fontSize: 14, fontWeight: '700', flex: 1 },
  meta: { fontSize: 12, color: '#6B7280' },
  pager: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
  },
  pageBtn: { padding: 8 },
});
