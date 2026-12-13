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
import { ReportsService, InventoryMovement, InventoryMovementDetail } from '../../../services/reports.service';
import { OrganizationService } from '../../../services/organization.service';
import { getErrorMessage } from '../../../services/api.client';
import { Warehouse } from '../../../types/warehouse';
import { formatDateTime } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { SearchBar } from '../../../components/crm/SearchBar';
import { DateQuickFilter, getPresetDates } from '../../../components/crm/DateQuickFilter';
import { EmptyState, LoadingState, SelectField } from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';

const DOC_TYPE_LABEL: Record<string, string> = {
  GOODS_RECEIPT: 'Надходження',
  REALIZATION: 'Реалізація',
  BUYER_RETURN: 'Поверн. покупця',
  SUPPLIER_RETURN: 'Поверн. постач.',
};

export default function InventoryReportScreen() {
  const { colors } = useTheme();
  const nav = useCrmNav();

  const defaultMonth = useMemo(() => getPresetDates('month'), []);
  const [startDate, setStartDate] = useState(defaultMonth.start);
  const [endDate, setEndDate] = useState(defaultMonth.end);
  const [warehouseId, setWarehouseId] = useState('');
  const [search, setSearch] = useState('');

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [rows, setRows] = useState<InventoryMovement[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [whModal, setWhModal] = useState(false);

  useEffect(() => {
    OrganizationService.getWarehouses()
      .then((whs) => {
        setWarehouses(whs);
        if (whs.length > 0) setWarehouseId(whs[0].id);
      })
      .catch(() => {});
  }, []);

  const generate = async () => {
    if (!warehouseId) {
      Alert.alert('Увага', 'Оберіть склад');
      return;
    }
    setLoading(true);
    try {
      const data = await ReportsService.getInventoryMovement(startDate, endDate, warehouseId, 'category');
      setRows(data || []);
      setHasLoaded(true);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.productName.toLowerCase().includes(q) ||
        (r.productCategory || '').toLowerCase().includes(q)
    );
  }, [rows, search]);

  const openMovementDoc = (d: InventoryMovementDetail) => {
    if (d.type === 'REALIZATION') nav.push({ name: 'RealizationDetails', id: d.id });
    else if (d.type === 'GOODS_RECEIPT') nav.push({ name: 'GoodsReceiptEdit', id: d.id });
    else if (d.type === 'BUYER_RETURN') nav.push({ name: 'BuyerReturnDetails', id: d.id });
    else if (d.type === 'SUPPLIER_RETURN') nav.push({ name: 'SupplierReturnDetails', id: d.id });
  };

  const fmtQty = (v: string | number) => Number(v || 0).toFixed(3).replace(/\.?0+$/, '');

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Відомість по товарах" onBack={nav.pop} />

      <View style={styles.controls}>
        <SelectField
          label="Склад"
          required
          value={warehouses.find((w) => w.id === warehouseId)?.name}
          onPress={() => setWhModal(true)}
        />
        <DateQuickFilter
          startDate={startDate}
          endDate={endDate}
          onChange={(s, e) => {
            setStartDate(s);
            setEndDate(e);
          }}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <SearchBar value={search} onChangeText={setSearch} placeholder="Пошук товару..." />
          </View>
          <TouchableOpacity
            style={[styles.genBtn, { backgroundColor: colors.primary }]}
            onPress={generate}
            disabled={loading}
          >
            <Ionicons name="analytics-outline" size={18} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '700' }}>Звіт</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <LoadingState />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item, i) => `${item.productId}-${i}`}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="layers-outline"
              title={hasLoaded ? 'Руху товарів за період немає' : 'Натисніть «Звіт» для формування'}
            />
          }
          renderItem={({ item }) => {
            const isExp = !!expanded[item.productId];
            return (
              <View
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <TouchableOpacity
                  onPress={() =>
                    setExpanded((p) => ({ ...p, [item.productId]: !p[item.productId] }))
                  }
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.name, { color: colors.text }]}>{item.productName}</Text>
                      <Text style={styles.meta}>{item.productCategory || 'Без категорії'}</Text>
                    </View>
                    <Ionicons
                      name={isExp ? 'chevron-up' : 'chevron-down'}
                      size={20}
                      color="#6B7280"
                    />
                  </View>

                  <View style={styles.metricsRow}>
                    <View style={styles.mCol}>
                      <Text style={styles.mLabel}>Початок</Text>
                      <Text style={[styles.mVal, { color: colors.text }]}>
                        {fmtQty(item.startBalance)}
                      </Text>
                    </View>
                    <View style={styles.mCol}>
                      <Text style={styles.mLabel}>Прихід</Text>
                      <Text style={[styles.mVal, { color: '#059669' }]}>
                        +{fmtQty(item.incoming)}
                      </Text>
                    </View>
                    <View style={styles.mCol}>
                      <Text style={styles.mLabel}>Витрата</Text>
                      <Text style={[styles.mVal, { color: '#DC2626' }]}>
                        -{fmtQty(item.outgoing)}
                      </Text>
                    </View>
                    <View style={styles.mCol}>
                      <Text style={styles.mLabel}>Кінець</Text>
                      <Text style={[styles.mVal, { color: colors.primary }]}>
                        {fmtQty(item.endBalance)}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>

                {isExp && (
                  <View style={[styles.detailsWrap, { borderTopColor: colors.border }]}>
                    {(!item.details || item.details.length === 0) ? (
                      <Text style={styles.meta}>Документів за період немає</Text>
                    ) : (
                      item.details.map((d, idx) => {
                        const isIn = d.type === 'GOODS_RECEIPT' || d.type === 'BUYER_RETURN';
                        return (
                          <TouchableOpacity
                            key={`${d.id}-${idx}`}
                            style={styles.detailRow}
                            onPress={() => openMovementDoc(d)}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.detailDoc, { color: colors.primary }]}>
                                {DOC_TYPE_LABEL[d.type] || d.type} №{d.docNumber}
                              </Text>
                              <Text style={styles.meta}>{formatDateTime(d.date)}</Text>
                            </View>
                            <Text
                              style={[
                                styles.detailQty,
                                { color: isIn ? '#059669' : '#DC2626' },
                              ]}
                            >
                              {isIn ? '+' : '-'}
                              {fmtQty(Math.abs(Number(d.quantity || 0)))}
                            </Text>
                          </TouchableOpacity>
                        );
                      })
                    )}
                  </View>
                )}
              </View>
            );
          }}
        />
      )}

      <PickerModal
        visible={whModal}
        title="Оберіть склад"
        selectedValue={warehouseId}
        searchable={false}
        options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
        onSelect={setWarehouseId}
        onClose={() => setWhModal(false)}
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
    gap: 5,
    paddingHorizontal: 14,
    height: 42,
    borderRadius: 10,
  },
  list: { paddingHorizontal: 12, paddingBottom: 32, gap: 10 },
  card: { padding: 12, borderRadius: 12, borderWidth: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  metricsRow: { flexDirection: 'row', marginTop: 10, justifyContent: 'space-between' },
  mCol: { alignItems: 'center', flex: 1 },
  mLabel: { fontSize: 10, color: '#6B7280', textTransform: 'uppercase' },
  mVal: { fontSize: 14, fontWeight: '800', marginTop: 2 },
  detailsWrap: { marginTop: 10, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailDoc: { fontSize: 13, fontWeight: '600' },
  detailQty: { fontSize: 14, fontWeight: '700' },
});
