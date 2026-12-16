import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Modal,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { OrganizationService } from '../../services/organization.service';
import { ProductsService } from '../../services/products.service';
import { getErrorMessage } from '../../services/api.client';
import { normalizeAllowedCategories } from '../../utils/categories.utils';
import { Organization, OrganizationRequisites } from '../../types/organization';
import { Warehouse } from '../../types/warehouse';
import { ScreenHeader } from '../../components/crm/ScreenHeader';
import { LoadingState } from '../../components/crm/CrmUI';

interface Props {
  onBack: () => void;
}

const SALES_TYPES = ['Готівковий', 'р/р ФОП', 'з ПДВ'];

const DEFAULT_REQUISITES: OrganizationRequisites = {
  edrpou: '',
  phone: '',
  tin: '',
  accountNumber: '',
  bankName: '',
  certificateNumber: '',
  address: '',
  placeOfIssue: '',
  printedFields: {
    edrpou: false,
    phone: false,
    tin: false,
    accountNumber: false,
    bankName: false,
    certificateNumber: false,
    address: false,
    placeOfIssue: true,
  },
};

const REQUISITE_FIELDS: Array<{
  key: keyof Omit<OrganizationRequisites, 'printedFields'>;
  label: string;
  placeholder: string;
}> = [
  { key: 'edrpou', label: 'ЄДРПОУ', placeholder: 'напр. 12345678' },
  { key: 'phone', label: 'Телефон', placeholder: 'напр. 0673627724' },
  { key: 'tin', label: 'ІПН', placeholder: 'напр. 123456789012' },
  { key: 'accountNumber', label: 'Р/р', placeholder: 'напр. UA1234567890...' },
  { key: 'bankName', label: 'Назва банку', placeholder: "напр. АТ КБ 'ПРИВАТБАНК'" },
  { key: 'certificateNumber', label: 'Номер свідоцтва', placeholder: 'напр. 100123456' },
  { key: 'address', label: 'Адреса', placeholder: 'напр. м. Рівне, вул. Соборна, 1' },
  { key: 'placeOfIssue', label: 'Місце складання (для ПДВ)', placeholder: 'напр. с. Пасіки' },
];

export default function OrganizationSettingsScreen({ onBack }: Props) {
  const { colors, isDark } = useTheme();

  const [loading, setLoading] = useState(true);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [org, setOrg] = useState<Organization | null>(null);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  // Org Form State
  const [orgName, setOrgName] = useState('');
  const [orgDirector, setOrgDirector] = useState('');
  const [selectedSalesType, setSelectedSalesType] = useState<string>('Готівковий');
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [vatCostCoefficient, setVatCostCoefficient] = useState<string>('1.345');
  const [savingOrg, setSavingOrg] = useState(false);

  // Requisites State
  const [requisites, setRequisites] = useState<OrganizationRequisites>(DEFAULT_REQUISITES);
  const [isEditingRequisites, setIsEditingRequisites] = useState(false);
  const [showRequisites, setShowRequisites] = useState(false);
  const [savingRequisites, setSavingRequisites] = useState(false);

  // Warehouse Modal
  const [modalVisible, setModalVisible] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<Warehouse | null>(null);
  const [whName, setWhName] = useState('');
  const [whAddress, setWhAddress] = useState('');
  const [savingWh, setSavingWh] = useState(false);

  const selectOrg = useCallback((target: Organization, allCats: string[]) => {
    setOrg(target);
    setOrgName(target.name || '');
    setOrgDirector(typeof target.fullDetails === 'string' ? target.fullDetails : '');
    setSelectedSalesType(target.salesTypes?.[0] || 'Готівковий');
    const normalizedCats = normalizeAllowedCategories(target.categories);
    setSelectedCategories(normalizedCats !== null ? normalizedCats : allCats);
    setVatCostCoefficient(
      target.vatCostCoefficient !== undefined ? String(target.vatCostCoefficient) : '1.345'
    );
    setRequisites({
      ...DEFAULT_REQUISITES,
      ...(target.requisites || {}),
      printedFields: {
        ...DEFAULT_REQUISITES.printedFields,
        ...(target.requisites?.printedFields || {}),
      },
    });
    setIsEditingRequisites(false);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [activeOrg, orgListRaw, whData, productsRes] = await Promise.all([
        OrganizationService.getOrganization().catch(() => null),
        OrganizationService.getAllOrganizations().catch(() => []),
        OrganizationService.getWarehouses().catch(() => []),
        ProductsService.fetchProducts().catch(() => ({ products: [] })),
      ]);

      const orgList =
        orgListRaw && orgListRaw.length > 0
          ? orgListRaw
          : activeOrg
          ? [activeOrg]
          : [];

      const uniqueCats = Array.from(
        new Set(
          (productsRes.products || [])
            .map((p) => (p.category || '').trim())
            .filter(Boolean)
        )
      ).sort() as string[];
      setAvailableCategories(uniqueCats);
      setOrganizations(orgList);
      setWarehouses(whData || []);

      if (orgList.length > 0) {
        const defaultOrActive =
          (activeOrg && orgList.find((o) => o.id === activeOrg.id)) ||
          orgList.find((o) => o.isDefault) ||
          orgList[0];
        setActiveOrgId(activeOrg?.id || defaultOrActive.id);
        selectOrg(defaultOrActive, uniqueCats);
      } else {
        setActiveOrgId(null);
        setOrg(null);
        setSelectedCategories(uniqueCats);
      }
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err, 'Не вдалося завантажити налаштування'));
    } finally {
      setLoading(false);
    }
  }, [selectOrg]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateNewOrg = () => {
    setOrg(null);
    setOrgName('');
    setOrgDirector('');
    setSelectedSalesType('Готівковий');
    setSelectedCategories(availableCategories);
    setVatCostCoefficient('1.345');
    setRequisites(DEFAULT_REQUISITES);
    setIsEditingRequisites(false);
  };

  const handleSetDefaultOrg = async (id: string) => {
    try {
      const updatedOrgs = await OrganizationService.setDefaultOrganization(id);
      setOrganizations(updatedOrgs);
      setActiveOrgId(id);
      const match = updatedOrgs.find((o) => o.id === org?.id);
      if (match) setOrg(match);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    }
  };

  const handleSaveOrg = async () => {
    if (!orgName.trim()) {
      Alert.alert('Помилка', 'Введіть назву організації');
      return;
    }
    setSavingOrg(true);
    const parsedCoeff = parseFloat(vatCostCoefficient.replace(',', '.'));
    const coeffValue = Number.isNaN(parsedCoeff) ? 1.0 : parsedCoeff;

    try {
      if (org) {
        const updated = await OrganizationService.updateOrganization({
          id: org.id,
          name: orgName.trim(),
          fullDetails: orgDirector,
          salesTypes: [selectedSalesType],
          categories: selectedCategories,
          vatCostCoefficient: coeffValue,
        });
        setOrg(updated);
        setOrganizations((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      } else {
        const created = await OrganizationService.createOrganization({
          name: orgName.trim(),
          fullDetails: orgDirector,
          salesTypes: [selectedSalesType],
          categories: selectedCategories,
          vatCostCoefficient: coeffValue,
        });
        setOrg(created);
        setOrganizations((prev) => [...prev, created]);
      }
      Alert.alert('Збережено', 'Налаштування організації успішно оновлено');
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSavingOrg(false);
    }
  };

  const handleSaveRequisites = async () => {
    if (!org) {
      Alert.alert('Увага', 'Спочатку оберіть або збережіть організацію');
      return;
    }
    setSavingRequisites(true);
    try {
      const updated = await OrganizationService.updateOrganization({
        id: org.id,
        requisites,
      });
      setOrg(updated);
      setOrganizations((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setIsEditingRequisites(false);
      Alert.alert('Збережено', 'Реквізити успішно збережено');
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSavingRequisites(false);
    }
  };

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const openWarehouseModal = (warehouse?: Warehouse) => {
    if (warehouse) {
      setEditingWarehouse(warehouse);
      setWhName(warehouse.name);
      setWhAddress(warehouse.address || '');
    } else {
      setEditingWarehouse(null);
      setWhName('');
      setWhAddress('');
    }
    setModalVisible(true);
  };

  const handleSaveWarehouse = async () => {
    if (!whName.trim() || !org) return;
    setSavingWh(true);
    try {
      if (editingWarehouse) {
        const updated = await OrganizationService.updateWarehouse(editingWarehouse.id, {
          name: whName.trim(),
          address: whAddress.trim(),
        });
        setWarehouses((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      } else {
        const created = await OrganizationService.createWarehouse({
          name: whName.trim(),
          address: whAddress.trim(),
          organizationId: org.id,
        });
        setWarehouses((prev) => [created, ...prev]);
      }
      setModalVisible(false);
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSavingWh(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Налаштування організації" onBack={onBack} />
        <LoadingState />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Налаштування організації"
        subtitle={org ? org.name : 'Нова організація'}
        onBack={onBack}
        actions={[{ icon: 'add-circle-outline', onPress: handleCreateNewOrg }]}
      />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Organizations Switcher */}
        {organizations.length > 0 && (
          <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Організації ({organizations.length})
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {organizations.map((o) => {
                const isSelected = org?.id === o.id;
                return (
                  <TouchableOpacity
                    key={o.id}
                    onPress={() => selectOrg(o, availableCategories)}
                    style={[
                      styles.orgCard,
                      {
                        backgroundColor: isSelected
                          ? isDark
                            ? 'rgba(79,70,229,0.22)'
                            : '#EEF2FF'
                          : colors.background,
                        borderColor: isSelected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      {o.isDefault ? (
                        <View style={styles.defaultBadge}>
                          <Ionicons name="star" size={11} color="#B45309" />
                          <Text style={styles.defaultBadgeText}>Основна</Text>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={styles.makeDefaultBtn}
                          onPress={() => handleSetDefaultOrg(o.id)}
                        >
                          <Ionicons name="star-outline" size={12} color="#6B7280" />
                          <Text style={styles.makeDefaultText}>Зробити основною</Text>
                        </TouchableOpacity>
                      )}
                      {isSelected && (
                        <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
                      )}
                    </View>
                    <Text style={[styles.orgCardName, { color: colors.text }]} numberOfLines={2}>
                      {o.name}
                    </Text>
                    <Text style={styles.metaText}>{o.salesTypes?.[0] || 'Готівковий'}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Organization Details */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Основні дані</Text>

          <Text style={[styles.label, { color: colors.text }]}>Назва організації *</Text>
          <TextInput
            style={[
              styles.input,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: isDark ? '#374151' : '#F9FAFB',
              },
            ]}
            value={orgName}
            onChangeText={setOrgName}
            placeholder="Назва організації"
            placeholderTextColor="#9CA3AF"
          />

          <Text style={[styles.label, { color: colors.text }]}>
            ПІБ Керівника (для друку в звітах)
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: isDark ? '#374151' : '#F9FAFB',
              },
            ]}
            value={orgDirector}
            onChangeText={setOrgDirector}
            placeholder="напр. Погребицький Ю.В."
            placeholderTextColor="#9CA3AF"
          />

          <Text style={[styles.label, { color: colors.text }]}>Вид продажу</Text>
          <View style={styles.pillsRow}>
            {SALES_TYPES.map((st) => {
              const active = selectedSalesType === st;
              return (
                <TouchableOpacity
                  key={st}
                  onPress={() => setSelectedSalesType(st)}
                  style={[
                    styles.pill,
                    { backgroundColor: active ? colors.primary : isDark ? '#374151' : '#E5E7EB' },
                  ]}
                >
                  <Text style={{ color: active ? '#FFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                    {st}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {selectedSalesType === 'з ПДВ' && (
            <View
              style={[
                styles.vatBox,
                {
                  backgroundColor: isDark ? 'rgba(107,33,168,0.2)' : '#FAF5FF',
                  borderColor: isDark ? '#6B21A8' : '#E9D5FF',
                },
              ]}
            >
              <Text style={[styles.label, { color: isDark ? '#D8B4FE' : '#581C87' }]}>
                Коефіцієнт розрахунку собівартості з ПДВ
              </Text>
              <TextInput
                value={vatCostCoefficient}
                onChangeText={setVatCostCoefficient}
                keyboardType="decimal-pad"
                placeholder="1.345"
                style={[
                  styles.input,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                    marginBottom: 4,
                  },
                ]}
              />
              <Text style={{ fontSize: 11, color: isDark ? '#D8B4FE' : '#7E22CE' }}>
                Множник собівартості списуваного товару для виду продажу з ПДВ (наприклад 1.345)
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: colors.primary, opacity: savingOrg ? 0.6 : 1 }]}
            onPress={handleSaveOrg}
            disabled={savingOrg}
          >
            <Ionicons name="save-outline" size={18} color="#FFF" />
            <Text style={styles.primaryBtnText}>
              {savingOrg ? 'Збереження...' : org ? 'Зберегти організацію' : 'Створити організацію'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Product Categories for Selection (Категорії товарів для підбору) */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0, flex: 1 }]}>
              Категорії товарів для підбору
            </Text>
          </View>
          <Text style={[styles.metaText, { marginTop: 4, marginBottom: 10 }]}>
            Позначені категорії відображаються у списках підбору товарів у замовленнях, реалізаціях та надходженнях ({selectedCategories.length} з {availableCategories.length}).
          </Text>

          {organizations.length > 1 && org && activeOrgId && org.id !== activeOrgId && (
            <View
              style={{
                padding: 10,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#F59E0B',
                backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#FFFBEB',
                marginBottom: 10,
                gap: 6,
              }}
            >
              <Text style={{ fontSize: 12, color: isDark ? '#FCD34D' : '#92400E' }}>
                У підборі товарів діють категорії основної організації (
                {organizations.find((o) => o.id === activeOrgId)?.name || 'основна'}). Зараз ви редагуєте неосновну організацію.
              </Text>
              <TouchableOpacity
                onPress={() => handleSetDefaultOrg(org.id)}
                style={{
                  alignSelf: 'flex-start',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 6,
                  backgroundColor: '#D97706',
                }}
              >
                <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>
                  Зробити «{org.name}» основною
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.catActionsRow}>
            <TouchableOpacity
              style={[styles.catActionBtn, { backgroundColor: '#EEF2FF', borderColor: '#C7D2FE' }]}
              onPress={() => setSelectedCategories([...availableCategories])}
            >
              <Text style={{ color: '#4338CA', fontSize: 12, fontWeight: '700' }}>Обрати всі</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.catActionBtn, { backgroundColor: isDark ? '#374151' : '#F3F4F6', borderColor: colors.border }]}
              onPress={() => setSelectedCategories([])}
            >
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Зняти всі</Text>
            </TouchableOpacity>
          </View>

          {availableCategories.length === 0 ? (
            <Text style={styles.emptyText}>Категорії не знайдені в системі</Text>
          ) : (
            <View style={{ marginTop: 8 }}>
              {availableCategories.map((cat) => {
                const checked = selectedCategories.includes(cat);
                return (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.catRow, { borderBottomColor: colors.border }]}
                    onPress={() => toggleCategory(cat)}
                  >
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={checked ? colors.primary : '#9CA3AF'}
                    />
                    <Text style={[styles.catLabel, { color: colors.text }]}>{cat}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: '#059669', marginTop: 12, opacity: savingOrg ? 0.6 : 1 }]}
            onPress={handleSaveOrg}
            disabled={savingOrg}
          >
            <Ionicons name="checkmark-done-outline" size={18} color="#FFF" />
            <Text style={styles.primaryBtnText}>
              {savingOrg ? 'Збереження...' : 'Зберегти категорії'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Requisites Block (Collapsible) */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <TouchableOpacity
            style={styles.rowBetween}
            onPress={() => setShowRequisites((v) => !v)}
          >
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
              Реквізити організації
            </Text>
            <Ionicons
              name={showRequisites ? 'chevron-up' : 'chevron-down'}
              size={20}
              color="#6B7280"
            />
          </TouchableOpacity>

          {showRequisites && (
            <View style={{ marginTop: 12, gap: 10 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.metaText}>
                  Перемикач справа — виводити поле у накладній
                </Text>
                {!isEditingRequisites && (
                  <TouchableOpacity
                    style={[styles.catActionBtn, { backgroundColor: '#EEF2FF', borderColor: '#C7D2FE' }]}
                    onPress={() => setIsEditingRequisites(true)}
                  >
                    <Text style={{ color: '#4338CA', fontSize: 12, fontWeight: '700' }}>
                      Редагувати
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {REQUISITE_FIELDS.map((f) => {
                const isPrinted = !!requisites.printedFields?.[f.key];
                const val = requisites[f.key] || '';
                return (
                  <View
                    key={f.key}
                    style={[styles.reqRow, { borderColor: colors.border, backgroundColor: colors.background }]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={[styles.reqLabel, { color: colors.text }]}>{f.label}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ fontSize: 11, color: isPrinted ? '#059669' : '#9CA3AF' }}>
                          {isPrinted ? 'у накладній' : 'приховано'}
                        </Text>
                        <Switch
                          value={isPrinted}
                          disabled={!isEditingRequisites}
                          onValueChange={(v) =>
                            setRequisites((prev) => ({
                              ...prev,
                              printedFields: { ...(prev.printedFields || {}), [f.key]: v },
                            }))
                          }
                          trackColor={{ true: colors.primary }}
                        />
                      </View>
                    </View>
                    {isEditingRequisites ? (
                      <TextInput
                        value={val}
                        onChangeText={(txt) => setRequisites((prev) => ({ ...prev, [f.key]: txt }))}
                        placeholder={f.placeholder}
                        placeholderTextColor="#9CA3AF"
                        style={[
                          styles.input,
                          {
                            color: colors.text,
                            borderColor: colors.border,
                            backgroundColor: colors.card,
                            marginBottom: 0,
                            marginTop: 6,
                          },
                        ]}
                      />
                    ) : (
                      <Text style={[styles.reqVal, { color: val ? colors.text : '#9CA3AF' }]}>
                        {val || '—'}
                      </Text>
                    )}
                  </View>
                );
              })}

              {isEditingRequisites && (
                <TouchableOpacity
                  style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                  disabled={savingRequisites}
                  onPress={handleSaveRequisites}
                >
                  <Text style={styles.primaryBtnText}>
                    {savingRequisites ? 'Збереження...' : 'Зберегти реквізити'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* Warehouses Section */}
        <View style={[styles.section, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.rowBetween, { marginBottom: 10 }]}>
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
              Склади ({warehouses.length})
            </Text>
            <TouchableOpacity
              onPress={() => openWarehouseModal()}
              style={[styles.addWhBtn, { backgroundColor: '#059669' }]}
            >
              <Ionicons name="add" size={16} color="#FFF" />
              <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>Додати</Text>
            </TouchableOpacity>
          </View>

          {warehouses.map((wh) => (
            <TouchableOpacity
              key={wh.id}
              style={[styles.whRow, { borderBottomColor: colors.border }]}
              onPress={() => openWarehouseModal(wh)}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.whName, { color: colors.text }]}>{wh.name}</Text>
                {wh.address ? <Text style={styles.metaText}>{wh.address}</Text> : null}
              </View>
              <Ionicons name="create-outline" size={20} color={colors.primary} />
            </TouchableOpacity>
          ))}
          {warehouses.length === 0 && <Text style={styles.emptyText}>Складів не знайдено</Text>}
        </View>
      </ScrollView>

      {/* Warehouse Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {editingWarehouse ? 'Редагувати склад' : 'Новий склад'}
            </Text>
            <Text style={[styles.label, { color: colors.text }]}>Назва *</Text>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: isDark ? '#374151' : '#F9FAFB',
                },
              ]}
              value={whName}
              onChangeText={setWhName}
              placeholder="Назва складу"
              placeholderTextColor="#9CA3AF"
            />
            <Text style={[styles.label, { color: colors.text }]}>Адреса</Text>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: isDark ? '#374151' : '#F9FAFB',
                },
              ]}
              value={whAddress}
              onChangeText={setWhAddress}
              placeholder="Адреса"
              placeholderTextColor="#9CA3AF"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={{ color: '#6B7280', fontWeight: '700' }}>Скасувати</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveWhBtn, { backgroundColor: colors.primary }]}
                disabled={savingWh}
                onPress={handleSaveWarehouse}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>
                  {savingWh ? '...' : 'Зберегти'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 12, paddingBottom: 40, gap: 12 },
  section: { padding: 14, borderRadius: 12, borderWidth: 1 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  orgCard: {
    width: 200,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 6,
  },
  orgCardName: { fontSize: 14, fontWeight: '700' },
  defaultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  defaultBadgeText: { fontSize: 10, fontWeight: '700', color: '#B45309' },
  makeDefaultBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  makeDefaultText: { fontSize: 10, color: '#6B7280', fontWeight: '600' },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 5 },
  metaText: { fontSize: 12, color: '#6B7280' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 12,
  },
  pillsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16 },
  vatBox: { padding: 12, borderRadius: 10, borderWidth: 1, marginBottom: 12 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  catActionsRow: { flexDirection: 'row', gap: 8 },
  catActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  catLabel: { fontSize: 15, fontWeight: '500', flex: 1 },
  reqRow: { padding: 10, borderRadius: 10, borderWidth: 1 },
  reqLabel: { fontSize: 13, fontWeight: '600' },
  reqVal: { fontSize: 14, marginTop: 4 },
  addWhBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  whRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  whName: { fontSize: 15, fontWeight: '600' },
  emptyText: { textAlign: 'center', color: '#9CA3AF', paddingVertical: 12, fontStyle: 'italic' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: { borderRadius: 14, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '700', marginBottom: 14 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
  cancelBtn: { paddingVertical: 10, paddingHorizontal: 14 },
  saveWhBtn: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 8 },
});
