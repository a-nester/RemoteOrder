import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../../../context/ThemeContext';
import { useAuthStore } from '../../../store/auth.store';
import { TerritoryService } from '../../../services/territory.service';
import { CounterpartyService } from '../../../services/counterparty.service';
import { CrmOrderService } from '../../../services/crmOrder.service';
import { RealizationService } from '../../../services/realization.service';
import { buyerReturnService } from '../../../services/buyerReturn.service';
import { Counterparty } from '../../../types/counterparty';
import { Territory } from '../../../types/territory';
import { formatDate, formatMoney } from '../../../utils/price.utils';
import { KpiCard, LoadingState } from '../../../components/crm/CrmUI';
import { StatusBadge } from '../../../components/crm/StatusBadge';

export default function ManagerDashboardPanel() {
  const { colors } = useTheme();
  const user = useAuthStore((s) => s.user);

  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'orders' | 'clients'>('orders');
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [counterparties, setCounterparties] = useState<Counterparty[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [realizations, setRealizations] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const [terrs, cps, ords, reals, rets] = await Promise.all([
          TerritoryService.getAll().catch(() => []),
          CounterpartyService.getAll().catch(() => []),
          CrmOrderService.getOrders({}).catch(() => []),
          RealizationService.getAll().catch(() => []),
          buyerReturnService.getAll().catch(() => []),
        ]);
        if (!mounted) return;
        setTerritories(terrs);
        const visibleIds = user?.visibleTerritories || [];
        const filteredCps =
          visibleIds.length > 0
            ? cps.filter((c) => c.territoryId && visibleIds.includes(c.territoryId))
            : cps;
        setCounterparties(filteredCps);
        const cpIdSet = new Set(filteredCps.map((c) => String(c.id)));
        setOrders(ords.filter((o) => !visibleIds.length || cpIdSet.has(String(o.counterpartyId))));
        setRealizations(
          reals.filter((r) => !visibleIds.length || cpIdSet.has(String(r.counterpartyId)))
        );
        setReturns(rets.filter((b) => !visibleIds.length || cpIdSet.has(String(b.counterpartyId))));
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, [user]);

  if (loading) return <LoadingState label="Завантаження зведення..." />;

  const terrNames = territories
    .filter((t) => (user?.visibleTerritories || []).includes(t.id))
    .map((t) => t.name);

  const sumOrders = orders.reduce((s, o) => s + Number(o.amount || o.total || 0), 0);
  const sumReals = realizations.reduce((s, r) => s + Number(r.amount || 0), 0);
  const sumRets = returns.reduce((s, b) => s + Number(b.totalAmount || 0), 0);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.banner}>
        <Text style={styles.bannerRole}>Зведення • {user?.role?.toUpperCase()}</Text>
        <Text style={styles.bannerEmail}>{user?.email}</Text>
        <Text style={styles.bannerTerr}>
          Території: {terrNames.length ? terrNames.join(', ') : 'Всі території'}
        </Text>
      </View>

      <View style={styles.kpiRow}>
        <KpiCard
          label="Замовлення"
          value={orders.length}
          subvalue={formatMoney(sumOrders)}
          icon="cart-outline"
        />
        <KpiCard
          label="Реалізації"
          value={realizations.length}
          subvalue={formatMoney(sumReals)}
          accentColor="#059669"
          icon="receipt-outline"
        />
      </View>
      <View style={styles.kpiRow}>
        <KpiCard
          label="Повернення"
          value={returns.length}
          subvalue={formatMoney(sumRets)}
          accentColor="#DC2626"
          icon="return-down-back-outline"
        />
        <KpiCard
          label="Клієнтів"
          value={counterparties.length}
          subvalue="На територіях"
          accentColor="#D97706"
          icon="people-outline"
        />
      </View>

      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[
            styles.tabBtn,
            { backgroundColor: tab === 'orders' ? colors.primary : colors.card, borderColor: colors.border },
          ]}
          onPress={() => setTab('orders')}
        >
          <Text style={{ color: tab === 'orders' ? '#FFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
            Останні замовлення ({orders.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tabBtn,
            { backgroundColor: tab === 'clients' ? colors.primary : colors.card, borderColor: colors.border },
          ]}
          onPress={() => setTab('clients')}
        >
          <Text style={{ color: tab === 'clients' ? '#FFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
            Клієнти ({counterparties.length})
          </Text>
        </TouchableOpacity>
      </View>

      {tab === 'orders'
        ? orders.slice(0, 15).map((o, i) => (
            <View
              key={o.id || i}
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.title, { color: colors.text }]}>{o.counterpartyName}</Text>
                <StatusBadge status={o.status} />
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.meta}>{formatDate(o.date)}</Text>
                <Text style={[styles.amt, { color: colors.primary }]}>{formatMoney(o.amount)}</Text>
              </View>
            </View>
          ))
        : counterparties.slice(0, 30).map((cp) => (
            <View
              key={cp.id}
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Text style={[styles.title, { color: colors.text }]}>{cp.name}</Text>
              <Text style={styles.meta}>
                {cp.territoryName ? `${cp.territoryName} • ` : ''}
                {cp.phone || cp.contactPerson || 'Без телефону'}
              </Text>
              {cp.address ? <Text style={styles.meta}>{cp.address}</Text> : null}
            </View>
          ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 30, gap: 10 },
  banner: {
    backgroundColor: '#4F46E5',
    borderRadius: 14,
    padding: 16,
    gap: 4,
  },
  bannerRole: { color: '#C7D2FE', fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  bannerEmail: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  bannerTerr: { color: '#E0E7FF', fontSize: 12, marginTop: 2 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  tabsRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  card: { padding: 12, borderRadius: 10, borderWidth: 1, gap: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 14, fontWeight: '700', flex: 1 },
  meta: { fontSize: 12, color: '#6B7280' },
  amt: { fontSize: 15, fontWeight: '800' },
});
