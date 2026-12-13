import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Switch,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../../context/ThemeContext';
import { CounterpartyService } from '../../../services/counterparty.service';
import { PriceTypesService } from '../../../services/priceTypes.service';
import { TerritoryService } from '../../../services/territory.service';
import { OrganizationService } from '../../../services/organization.service';
import { Counterparty, CounterpartyGroup } from '../../../types/counterparty';
import { PriceType } from '../../../types/priceType';
import { Territory } from '../../../types/territory';
import { Organization } from '../../../types/organization';
import { Warehouse } from '../../../types/warehouse';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SelectField } from '../../../components/crm/CrmUI';
import { PickerModal } from '../../../components/crm/PickerModal';

const SALES_TYPES = ['Готівковий', 'р/р ФОП', 'з ПДВ'];

export const CounterpartyEditScreen = ({
  onBack,
  counterparty,
}: {
  onBack: () => void;
  counterparty?: Counterparty;
}) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [formData, setFormData] = useState<Partial<Counterparty>>({
    name: '',
    officialName: '',
    subdivision: '',
    address: '',
    phone: '',
    contactPerson: '',
    edrpou: '',
    isBuyer: true,
    isSeller: false,
    priceTypeId: '',
    groupId: '',
    territoryId: '',
    warehouseId: '',
    organizationId: '',
    defaultSalesType: 'Готівковий',
  });

  const [groups, setGroups] = useState<CounterpartyGroup[]>([]);
  const [priceTypes, setPriceTypes] = useState<PriceType[]>([]);
  const [territories, setTerritories] = useState<Territory[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [picker, setPicker] = useState<'group' | 'priceType' | 'territory' | 'warehouse' | 'org' | null>(null);

  useEffect(() => {
    if (counterparty) {
      setFormData({
        ...counterparty,
        defaultSalesType: counterparty.defaultSalesType || 'Готівковий',
      });
    }
    loadDependencies();
  }, []);

  const loadDependencies = async () => {
    try {
      const [groupData, typeData, terrData, whData, orgData] = await Promise.all([
        CounterpartyService.getGroups().catch(() => []),
        PriceTypesService.fetchPriceTypes().catch(() => []),
        TerritoryService.getAll().catch(() => []),
        OrganizationService.getWarehouses().catch(() => []),
        OrganizationService.getAllOrganizations().catch(() => []),
      ]);
      setGroups(groupData);
      setPriceTypes(typeData);
      setTerritories(terrData);
      setWarehouses(whData);
      setOrganizations(orgData);

      if (!counterparty) {
        const defaultOrg = orgData.find((o) => o.isDefault) || orgData[0];
        setFormData((prev) => ({
          ...prev,
          warehouseId: prev.warehouseId || whData[0]?.id || '',
          organizationId: prev.organizationId || defaultOrg?.id || '',
        }));
      }
    } catch (error) {
      console.error(error);
      Alert.alert(t('common.error'), t('common.failedToLoad'));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!formData.name?.trim()) {
      Alert.alert(t('common.error'), 'Введіть назву контрагента');
      return;
    }

    setSaving(true);
    try {
      const payload: Partial<Counterparty> = {
        ...formData,
        name: formData.name.trim(),
        priceTypeId: formData.priceTypeId || null,
        groupId: formData.groupId || null,
        territoryId: formData.territoryId || null,
        warehouseId: formData.warehouseId || null,
        organizationId: formData.organizationId || null,
      };

      if (counterparty) {
        await CounterpartyService.update(counterparty.id, payload);
      } else {
        await CounterpartyService.create(payload);
      }
      onBack();
    } catch (error: any) {
      const message = error?.response?.data?.error || t('common.failedToSave');
      Alert.alert(t('common.error'), message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.card,
            borderBottomColor: colors.border,
            paddingTop: Math.max(insets.top, 12) + 6,
          },
        ]}
      >
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
          {counterparty ? t('counterparties.editCounterparty') : t('counterparties.newCounterparty')}
        </Text>
        <TouchableOpacity onPress={handleSave} disabled={saving}>
          {saving ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Text style={[styles.saveText, { color: colors.primary }]}>{t('common.save')}</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.text }]}>{t('counterparties.name')} *</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
            value={formData.name}
            onChangeText={(text) => setFormData({ ...formData, name: text })}
            placeholder="Назва контрагента"
            placeholderTextColor="#9CA3AF"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.text }]}>Тип продажу за замовчуванням</Text>
          <View style={styles.pillsRow}>
            {SALES_TYPES.map((st) => {
              const active = formData.defaultSalesType === st;
              return (
                <TouchableOpacity
                  key={st}
                  onPress={() => setFormData({ ...formData, defaultSalesType: st })}
                  style={[
                    styles.pill,
                    { backgroundColor: active ? colors.primary : '#E5E7EB' },
                  ]}
                >
                  <Text style={{ color: active ? '#FFF' : '#111827', fontWeight: '600', fontSize: 13 }}>
                    {st}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {formData.defaultSalesType === 'з ПДВ' && (
          <>
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Офіційна назва (для ПДВ / ТТН)</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
                value={formData.officialName || ''}
                onChangeText={(text) => setFormData({ ...formData, officialName: text })}
                placeholder="ТОВ ..."
                placeholderTextColor="#9CA3AF"
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: colors.text }]}>Підрозділ / Філія</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
                value={formData.subdivision || ''}
                onChangeText={(text) => setFormData({ ...formData, subdivision: text })}
                placeholder="Підрозділ"
                placeholderTextColor="#9CA3AF"
              />
            </View>
          </>
        )}

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.text }]}>{t('counterparties.phone')}</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
            value={formData.phone || ''}
            onChangeText={(text) => setFormData({ ...formData, phone: text })}
            placeholder="+380..."
            placeholderTextColor="#9CA3AF"
            keyboardType="phone-pad"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.text }]}>{t('counterparties.address')}</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
            value={formData.address || ''}
            onChangeText={(text) => setFormData({ ...formData, address: text })}
            placeholder="Адреса доставки"
            placeholderTextColor="#9CA3AF"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.text }]}>{t('counterparties.contactPerson')}</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
            value={formData.contactPerson || ''}
            onChangeText={(text) => setFormData({ ...formData, contactPerson: text })}
            placeholder="Контактна особа"
            placeholderTextColor="#9CA3AF"
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: colors.text }]}>ЄДРПОУ</Text>
          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.card }]}
            value={formData.edrpou || ''}
            onChangeText={(text) => setFormData({ ...formData, edrpou: text })}
            placeholder="Код ЄДРПОУ"
            placeholderTextColor="#9CA3AF"
          />
        </View>

        <SelectField
          label={t('counterparties.group')}
          value={groups.find((g) => g.id === formData.groupId)?.name}
          placeholder={t('counterparties.noGroup')}
          onPress={() => setPicker('group')}
        />

        <SelectField
          label="Територія"
          value={territories.find((tr) => tr.id === formData.territoryId)?.name}
          placeholder="Без території"
          onPress={() => setPicker('territory')}
        />

        <SelectField
          label="Склад за замовчуванням"
          value={warehouses.find((w) => w.id === formData.warehouseId)?.name}
          placeholder="Оберіть склад..."
          onPress={() => setPicker('warehouse')}
        />

        <SelectField
          label={t('counterparties.priceType')}
          value={priceTypes.find((p) => p.id === formData.priceTypeId)?.name}
          placeholder={t('counterparties.selectPriceType')}
          onPress={() => setPicker('priceType')}
        />

        {organizations.length > 0 && (
          <SelectField
            label="Організація"
            value={organizations.find((o) => o.id === formData.organizationId)?.name}
            placeholder="За замовчуванням"
            onPress={() => setPicker('org')}
          />
        )}

        <View style={styles.switchGroup}>
          <Text style={[styles.label, { color: colors.text, marginBottom: 0 }]}>
            {t('counterparties.buyer')}
          </Text>
          <Switch
            value={!!formData.isBuyer}
            onValueChange={(val) => setFormData({ ...formData, isBuyer: val })}
            trackColor={{ false: '#767577', true: colors.primary }}
          />
        </View>

        <View style={styles.switchGroup}>
          <Text style={[styles.label, { color: colors.text, marginBottom: 0 }]}>
            {t('counterparties.seller')}
          </Text>
          <Switch
            value={!!formData.isSeller}
            onValueChange={(val) => setFormData({ ...formData, isSeller: val })}
            trackColor={{ false: '#767577', true: colors.primary }}
          />
        </View>
      </ScrollView>

      <PickerModal
        visible={picker === 'group'}
        title={t('counterparties.group')}
        selectedValue={formData.groupId || ''}
        allowClear
        clearLabel={t('counterparties.noGroup')}
        options={groups.map((g) => ({ value: g.id, label: g.name }))}
        onSelect={(v) => setFormData({ ...formData, groupId: v })}
        onClose={() => setPicker(null)}
      />
      <PickerModal
        visible={picker === 'territory'}
        title="Територія"
        selectedValue={formData.territoryId || ''}
        allowClear
        clearLabel="Без території"
        options={territories.map((tr) => ({ value: tr.id, label: tr.name }))}
        onSelect={(v) => setFormData({ ...formData, territoryId: v })}
        onClose={() => setPicker(null)}
      />
      <PickerModal
        visible={picker === 'warehouse'}
        title="Склад"
        selectedValue={formData.warehouseId || ''}
        searchable={false}
        options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
        onSelect={(v) => setFormData({ ...formData, warehouseId: v })}
        onClose={() => setPicker(null)}
      />
      <PickerModal
        visible={picker === 'priceType'}
        title={t('counterparties.priceType')}
        selectedValue={formData.priceTypeId || ''}
        allowClear
        clearLabel="Стандартна"
        searchable={false}
        options={priceTypes.map((p) => ({ value: p.id, label: `${p.name} (${p.currency || 'UAH'})` }))}
        onSelect={(v) => setFormData({ ...formData, priceTypeId: v })}
        onClose={() => setPicker(null)}
      />
      <PickerModal
        visible={picker === 'org'}
        title="Організація"
        selectedValue={formData.organizationId || ''}
        allowClear
        clearLabel="За замовчуванням"
        searchable={false}
        options={organizations.map((o) => ({ value: o.id, label: o.name }))}
        onSelect={(v) => setFormData({ ...formData, organizationId: v })}
        onClose={() => setPicker(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: 'bold', flex: 1, marginHorizontal: 10 },
  backButton: { padding: 4 },
  saveText: { fontSize: 16, fontWeight: '700' },
  form: { padding: 16, paddingBottom: 40 },
  inputGroup: { marginBottom: 14 },
  label: { fontSize: 13, marginBottom: 6, fontWeight: '600' },
  input: { padding: 12, borderRadius: 10, borderWidth: 1, fontSize: 15 },
  pillsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18 },
  switchGroup: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingVertical: 6,
  },
});
