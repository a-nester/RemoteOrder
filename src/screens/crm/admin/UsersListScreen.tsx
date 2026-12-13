import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { UsersService, User, UserPermissions } from '../../../services/users.service';
import { OrganizationService } from '../../../services/organization.service';
import { TerritoryService } from '../../../services/territory.service';
import { PriceTypesService } from '../../../services/priceTypes.service';
import { CounterpartyService } from '../../../services/counterparty.service';
import { getErrorMessage } from '../../../services/api.client';
import { Role } from '../../../store/auth.store';
import { Warehouse } from '../../../types/warehouse';
import { Territory } from '../../../types/territory';
import { PriceType } from '../../../types/priceType';
import { Counterparty } from '../../../types/counterparty';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { StatusBadge } from '../../../components/crm/StatusBadge';
import {
  EmptyState,
  LoadingState,
  FloatingButton,
  SelectField,
} from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';

const DEFAULT_PERMS: UserPermissions = {
  priceEditor: { priceSettings: false, priceTypes: false },
  reports: { stockBalances: false, inventory: false, sales: false, reconciliation: false, cashflow: false },
  finance: { transactions: false, cashboxes: false },
  documents: {
    orders: true,
    realizations: false,
    routeSheets: false,
    goodsReceipts: false,
    buyerReturns: false,
    supplierReturns: false,
  },
  canUnpostRealization: false,
};

export default function UsersListScreen() {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [users, setUsers] = useState<User[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [priceTypes, setPriceTypes] = useState<PriceType[]>([]);
  const [counterparties, setCounterparties] = useState<Counterparty[]>([]);
  const [loading, setLoading] = useState(true);

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | number | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('manager');
  const [warehouseId, setWarehouseId] = useState('');
  const [counterpartyId, setCounterpartyId] = useState('');
  const [visibleWarehouses, setVisibleWarehouses] = useState<string[]>([]);
  const [visibleTerritories, setVisibleTerritories] = useState<string[]>([]);
  const [visiblePriceTypes, setVisiblePriceTypes] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<UserPermissions>(DEFAULT_PERMS);
  const [saving, setSaving] = useState(false);

  // Pickers
  const [whPicker, setWhPicker] = useState(false);
  const [cpPicker, setCpPicker] = useState(false);
  const [multiWhPicker, setMultiWhPicker] = useState(false);
  const [multiTerrPicker, setMultiTerrPicker] = useState(false);
  const [multiPtPicker, setMultiPtPicker] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [u, wh, terr, pt, cp] = await Promise.all([
        UsersService.getUsers(),
        OrganizationService.getWarehouses().catch(() => []),
        TerritoryService.getAll().catch(() => []),
        PriceTypesService.fetchPriceTypes().catch(() => []),
        CounterpartyService.getAll().catch(() => []),
      ]);
      setUsers(u || []);
      setWarehouses(wh || []);
      setTerritories(terr || []);
      setPriceTypes(pt || []);
      setCounterparties(cp || []);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingId(null);
    setEmail('');
    setPassword('');
    setRole('manager');
    setWarehouseId('');
    setCounterpartyId('');
    setVisibleWarehouses([]);
    setVisibleTerritories([]);
    setVisiblePriceTypes([]);
    setPermissions(JSON.parse(JSON.stringify(DEFAULT_PERMS)));
    setModalOpen(true);
  };

  const openEdit = (u: User) => {
    setEditingId(u.id);
    setEmail(u.email);
    setPassword('');
    setRole(u.role);
    setWarehouseId(u.warehouseId || '');
    setCounterpartyId(u.counterpartyId || '');
    setVisibleWarehouses(u.visibleWarehouses || []);
    setVisibleTerritories(u.visibleTerritories || []);
    setVisiblePriceTypes(u.visiblePriceTypes || []);
    setPermissions({
      priceEditor: { ...DEFAULT_PERMS.priceEditor, ...(u.permissions?.priceEditor || {}) },
      reports: { ...DEFAULT_PERMS.reports, ...(u.permissions?.reports || {}) },
      finance: { ...DEFAULT_PERMS.finance, ...(u.permissions?.finance || {}) },
      documents: { ...DEFAULT_PERMS.documents, ...(u.permissions?.documents || {}) },
      canUnpostRealization: !!u.permissions?.canUnpostRealization,
    });
    setModalOpen(true);
  };

  const togglePerm = (group: 'priceEditor' | 'reports' | 'finance' | 'documents', key: string) => {
    setPermissions((prev) => ({
      ...prev,
      [group]: {
        ...(prev[group] as any),
        [key]: !(prev[group] as any)?.[key],
      },
    }));
  };

  const handleSave = async () => {
    if (!email.trim()) {
      Alert.alert('Помилка', 'Введіть email');
      return;
    }
    if (!editingId && !password.trim()) {
      Alert.alert('Помилка', 'Введіть пароль для нового користувача');
      return;
    }
    if (role === 'client' && (!warehouseId || !counterpartyId)) {
      Alert.alert('Помилка', 'Для клієнта потрібно вказати склад та контрагента');
      return;
    }

    setSaving(true);
    try {
      const payload: Partial<User> & { password?: string } = {
        email: email.trim(),
        role,
        ...(password.trim() ? { password: password.trim() } : {}),
        warehouseId: role === 'client' ? warehouseId : null,
        counterpartyId: role === 'client' ? counterpartyId : null,
        visibleWarehouses: role === 'manager' ? visibleWarehouses : [],
        visibleTerritories: role === 'manager' ? visibleTerritories : [],
        visiblePriceTypes: role === 'manager' ? visiblePriceTypes : [],
        permissions: role === 'admin' ? undefined : permissions,
      };
      if (editingId) {
        await UsersService.updateUser(editingId, payload);
      } else {
        await UsersService.createUser(payload);
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const renderPermRow = (
    label: string,
    value: boolean,
    onToggle: () => void
  ) => (
    <View style={[styles.permRow, { borderBottomColor: colors.border }]}>
      <Text style={{ color: colors.text, fontSize: 14 }}>{label}</Text>
      <Switch value={value} onValueChange={onToggle} trackColor={{ true: colors.primary }} />
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Користувачі" subtitle={`${users.length} акаунтів`} onBack={nav.pop} />

      {loading ? (
        <LoadingState />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(u) => String(u.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<EmptyState icon="people-outline" title="Користувачів немає" />}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => openEdit(item)}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.email, { color: colors.text }]}>{item.email}</Text>
                <View style={{ marginTop: 6 }}>
                  <StatusBadge status={item.role} />
                </View>
              </View>
              <Ionicons name="create-outline" size={20} color="#6B7280" />
            </TouchableOpacity>
          )}
        />
      )}

      <FloatingButton onPress={openCreate} />

      {/* User Form Modal */}
      <Modal visible={modalOpen} animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <ScreenHeader
            title={editingId ? 'Редагування користувача' : 'Новий користувач'}
            onBack={() => setModalOpen(false)}
          />

          <ScrollView contentContainerStyle={styles.formContent}>
            <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.label, { color: colors.text }]}>Email *</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="user@company.ua"
                placeholderTextColor="#9CA3AF"
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: isDark ? '#374151' : '#FFFFFF',
                  },
                ]}
              />

              <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>
                Пароль {editingId ? '(залиште порожнім, щоб не змінювати)' : '*'}
              </Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••"
                placeholderTextColor="#9CA3AF"
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: isDark ? '#374151' : '#FFFFFF',
                  },
                ]}
              />

              <Text style={[styles.label, { color: colors.text, marginTop: 12 }]}>Роль</Text>
              <View style={styles.rolesRow}>
                {(['admin', 'manager', 'client'] as Role[]).map((r) => (
                  <TouchableOpacity
                    key={r}
                    onPress={() => setRole(r)}
                    style={[
                      styles.rolePill,
                      { backgroundColor: role === r ? colors.primary : '#E5E7EB' },
                    ]}
                  >
                    <Text style={{ color: role === r ? '#FFF' : '#111827', fontWeight: '700', fontSize: 13 }}>
                      {r === 'admin' ? 'Адмін' : r === 'manager' ? 'Менеджер' : 'Клієнт'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {role === 'client' && (
              <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <SelectField
                  label="Склад клієнта"
                  required
                  value={warehouses.find((w) => w.id === warehouseId)?.name}
                  onPress={() => setWhPicker(true)}
                />
                <SelectField
                  label="Прив'язаний контрагент"
                  required
                  value={counterparties.find((c) => c.id === counterpartyId)?.name}
                  onPress={() => setCpPicker(true)}
                />
              </View>
            )}

            {role === 'manager' && (
              <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Область видимості</Text>
                <SelectField
                  label="Доступні склади"
                  value={
                    visibleWarehouses.length
                      ? `Обрано: ${visibleWarehouses.length}`
                      : 'Всі склади'
                  }
                  onPress={() => setMultiWhPicker(true)}
                />
                <SelectField
                  label="Доступні території"
                  value={
                    visibleTerritories.length
                      ? `Обрано: ${visibleTerritories.length}`
                      : 'Всі території'
                  }
                  onPress={() => setMultiTerrPicker(true)}
                />
                <SelectField
                  label="Доступні типи цін"
                  value={
                    visiblePriceTypes.length
                      ? `Обрано: ${visiblePriceTypes.length}`
                      : 'Всі типи цін'
                  }
                  onPress={() => setMultiPtPicker(true)}
                />
              </View>
            )}

            {role !== 'admin' && (
              <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Права доступу</Text>

                <Text style={styles.groupHeading}>Документи</Text>
                {renderPermRow('Замовлення', !!permissions.documents?.orders, () => togglePerm('documents', 'orders'))}
                {renderPermRow('Реалізації', !!permissions.documents?.realizations, () => togglePerm('documents', 'realizations'))}
                {renderPermRow('Маршрутні листи', !!permissions.documents?.routeSheets, () => togglePerm('documents', 'routeSheets'))}
                {renderPermRow('Надходження товарів', !!permissions.documents?.goodsReceipts, () => togglePerm('documents', 'goodsReceipts'))}
                {renderPermRow('Повернення від покупця', !!permissions.documents?.buyerReturns, () => togglePerm('documents', 'buyerReturns'))}
                {renderPermRow('Повернення постачальнику', !!permissions.documents?.supplierReturns, () => togglePerm('documents', 'supplierReturns'))}
                {renderPermRow('Скасування проведення реалізацій', !!permissions.canUnpostRealization, () =>
                  setPermissions((p) => ({ ...p, canUnpostRealization: !p.canUnpostRealization }))
                )}

                <Text style={styles.groupHeading}>Фінанси</Text>
                {renderPermRow('Каса (Транзакції)', !!permissions.finance?.transactions, () => togglePerm('finance', 'transactions'))}
                {renderPermRow('Налаштування кас', !!permissions.finance?.cashboxes, () => togglePerm('finance', 'cashboxes'))}

                <Text style={styles.groupHeading}>Звіти</Text>
                {renderPermRow('Залишки на складах', !!permissions.reports?.stockBalances, () => togglePerm('reports', 'stockBalances'))}
                {renderPermRow('Відомість по товарах', !!permissions.reports?.inventory, () => togglePerm('reports', 'inventory'))}
                {renderPermRow('Продажі', !!permissions.reports?.sales, () => togglePerm('reports', 'sales'))}
                {renderPermRow('Акт звірки', !!permissions.reports?.reconciliation, () => togglePerm('reports', 'reconciliation'))}
                {renderPermRow('Рух коштів', !!permissions.reports?.cashflow, () => togglePerm('reports', 'cashflow'))}

                <Text style={styles.groupHeading}>Редактор цін</Text>
                {renderPermRow('Установка цін', !!permissions.priceEditor?.priceSettings, () => togglePerm('priceEditor', 'priceSettings'))}
                {renderPermRow('Типи цін', !!permissions.priceEditor?.priceTypes, () => togglePerm('priceEditor', 'priceTypes'))}
              </View>
            )}

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.primary }]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>
                {saving ? 'Збереження...' : 'Зберегти користувача'}
              </Text>
            </TouchableOpacity>
          </ScrollView>

          <PickerModal
            visible={whPicker}
            title="Склад клієнта"
            selectedValue={warehouseId}
            searchable={false}
            options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
            onSelect={setWarehouseId}
            onClose={() => setWhPicker(false)}
          />
          <PickerModal
            visible={cpPicker}
            title="Контрагент"
            selectedValue={counterpartyId}
            options={counterparties.map((c) => ({ value: c.id, label: c.name }))}
            onSelect={setCounterpartyId}
            onClose={() => setCpPicker(false)}
          />
          <PickerModal
            visible={multiWhPicker}
            title="Доступні склади"
            multiSelect
            searchable={false}
            selectedValues={visibleWarehouses}
            options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
            onSelectMultiple={setVisibleWarehouses}
            onClose={() => setMultiWhPicker(false)}
          />
          <PickerModal
            visible={multiTerrPicker}
            title="Доступні території"
            multiSelect
            selectedValues={visibleTerritories}
            options={territories.map((t) => ({ value: t.id, label: t.name }))}
            onSelectMultiple={setVisibleTerritories}
            onClose={() => setMultiTerrPicker(false)}
          />
          <PickerModal
            visible={multiPtPicker}
            title="Доступні типи цін"
            multiSelect
            searchable={false}
            selectedValues={visiblePriceTypes}
            options={priceTypes.map((p) => ({ value: p.id, label: p.name }))}
            onSelectMultiple={setVisiblePriceTypes}
            onClose={() => setMultiPtPicker(false)}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { padding: 12, paddingBottom: 90, gap: 8 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 12, borderWidth: 1 },
  email: { fontSize: 15, fontWeight: '600' },
  formContent: { padding: 12, paddingBottom: 40, gap: 12 },
  sectionCard: { padding: 14, borderRadius: 12, borderWidth: 1 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  groupHeading: { fontSize: 12, fontWeight: '700', color: '#4F46E5', textTransform: 'uppercase', marginTop: 12, marginBottom: 4 },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  rolesRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  rolePill: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 10 },
  permRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  saveBtn: { paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  saveBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
