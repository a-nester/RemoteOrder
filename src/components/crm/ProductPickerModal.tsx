import React, { useMemo, useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  SectionList,
  ScrollView,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { Product } from '../../types/product';
import { ActiveClientDiscount } from '../../types/clientPriceDocument';
import { OrganizationService } from '../../services/organization.service';
import { getEffectiveProductPrice, formatMoney } from '../../utils/price.utils';
import { priceNoVatToWithVat, round2 } from '../../utils/vat.utils';
import {
  getCachedAllowedCategoriesSync,
  loadCachedAllowedCategories,
  subscribeAllowedCategories,
  filterProductsByAllowedCategories,
  getAllowedCategoryList,
  groupProductsByCategory,
} from '../../utils/categories.utils';
import { SearchBar } from './SearchBar';

interface ProductPickerModalProps {
  visible: boolean;
  products: Product[];
  priceSlug?: string;
  isNetVatMode?: boolean;
  discountsMap?: Record<string, ActiveClientDiscount | number>;
  stockMap?: Record<string, number>;
  onAddProduct: (product: Product, quantity: number, price: number) => void;
  onClose: () => void;
}

export const ProductPickerModal: React.FC<ProductPickerModalProps> = ({
  visible,
  products,
  priceSlug = 'standard',
  isNetVatMode = false,
  discountsMap = {},
  stockMap,
  onAddProduct,
  onClose,
}) => {
  const { colors, isDark } = useTheme();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [qtyProduct, setQtyProduct] = useState<Product | null>(null);
  const [qtyInput, setQtyInput] = useState('1');
  const [priceInput, setPriceInput] = useState('0');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [allowedCategories, setAllowedCategories] = useState<string[] | null | undefined>(() =>
    getCachedAllowedCategoriesSync()
  );

  const toggleGroup = (title: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  useEffect(() => {
    const unsubscribe = subscribeAllowedCategories((cats) => {
      setAllowedCategories(cats);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    loadCachedAllowedCategories().then((cached) => {
      if (active && cached !== undefined) {
        setAllowedCategories((prev) => (prev === undefined ? cached : prev));
      }
    });
    OrganizationService.getAllowedCategories().then((cats) => {
      if (active) setAllowedCategories(cats);
    });
    return () => {
      active = false;
    };
  }, [visible]);

  const categories = useMemo(() => {
    if (allowedCategories === undefined) return ['ALL'];
    return ['ALL', ...getAllowedCategoryList(products, allowedCategories)];
  }, [products, allowedCategories]);

  useEffect(() => {
    if (selectedCategory !== 'ALL' && !categories.includes(selectedCategory)) {
      setSelectedCategory('ALL');
    }
  }, [categories, selectedCategory]);

  const filtered = useMemo(() => {
    if (allowedCategories === undefined) return [];
    const allowedList = filterProductsByAllowedCategories(products, allowedCategories);
    const q = search.trim().toLowerCase();
    const selCatLower = selectedCategory.trim().toLowerCase();
    return allowedList.filter((p) => {
      if (
        selectedCategory !== 'ALL' &&
        (p.category || '').trim().toLowerCase() !== selCatLower
      ) {
        return false;
      }
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, search, selectedCategory, allowedCategories]);

  const sections = useMemo(() => {
    const activeCollapsed = search.trim().length > 0 ? undefined : collapsedGroups;
    return groupProductsByCategory(filtered, allowedCategories, activeCollapsed);
  }, [filtered, allowedCategories, collapsedGroups, search]);

  const openQtyPrompt = (product: Product) => {
    const eff = getEffectiveProductPrice(product, priceSlug, discountsMap);
    setQtyProduct(product);
    setQtyInput('1');
    setPriceInput(String(eff.price || 0));
  };

  const confirmAdd = () => {
    if (!qtyProduct) return;
    const qty = parseFloat(qtyInput.replace(',', '.')) || 0;
    const price = parseFloat(priceInput.replace(',', '.')) || 0;
    if (qty <= 0) return;
    onAddProduct(qtyProduct, qty, price);
    setQtyProduct(null);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.header,
            { backgroundColor: colors.card, borderBottomColor: colors.border },
          ]}
        >
          <Text style={[styles.title, { color: colors.text }]}>Підбір товарів</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.controls}>
          <SearchBar value={search} onChangeText={setSearch} placeholder="Пошук товару..." />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catsRow}
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setSelectedCategory(cat)}
                  style={[
                    styles.catChip,
                    {
                      backgroundColor: active
                        ? colors.primary
                        : isDark
                        ? '#374151'
                        : '#E5E7EB',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      { color: active ? '#FFFFFF' : colors.text },
                    ]}
                  >
                    {cat === 'ALL' ? 'Всі категорії' : cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.metaText}>Товарів не знайдено</Text>
            </View>
          }
          renderSectionHeader={({ section }) => {
            const isCollapsed = search.trim().length === 0 && collapsedGroups.has(section.title);
            return (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => toggleGroup(section.title)}
                style={[
                  styles.sectionHeader,
                  {
                    backgroundColor: isDark ? '#1F2937' : '#F3F4F6',
                    borderBottomColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.sectionHeaderText, { color: colors.text }]} numberOfLines={1}>
                  {section.title}
                </Text>
                <View style={styles.sectionHeaderRight}>
                  <Text style={styles.sectionCount}>{section.count}</Text>
                  <Ionicons
                    name={isCollapsed ? 'chevron-down' : 'chevron-up'}
                    size={16}
                    color="#6B7280"
                  />
                </View>
              </TouchableOpacity>
            );
          }}
          renderItem={({ item }) => {
            const eff = getEffectiveProductPrice(item, priceSlug, discountsMap);
            const stock = stockMap ? stockMap[item.id] : undefined;
            return (
              <TouchableOpacity
                style={[
                  styles.productCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
                onPress={() => openQtyPrompt(item)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.productName, { color: colors.text }]}>{item.name}</Text>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaText}>{item.unit}</Text>
                    {stock !== undefined && (
                      <Text
                        style={[
                          styles.stockText,
                          { color: stock > 0 ? '#059669' : '#DC2626' },
                        ]}
                      >
                        Залишок: {stock}
                      </Text>
                    )}
                  </View>
                </View>

                <View style={styles.priceCol}>
                  <Text
                    style={[
                      styles.priceValue,
                      {
                        color:
                          eff.discountPercent > 0
                            ? '#059669'
                            : eff.discountPercent < 0
                            ? '#D97706'
                            : colors.primary,
                      },
                    ]}
                  >
                    {formatMoney(eff.price)}
                    {isNetVatMode ? ' б/ПДВ' : ''}
                  </Text>
                  {isNetVatMode && eff.price > 0 && (
                    <Text style={styles.metaText}>
                      з ПДВ: {formatMoney(priceNoVatToWithVat(eff.price))}
                    </Text>
                  )}
                  {eff.discountPercent !== 0 && (
                    <Text style={styles.basePriceStrike}>
                      {formatMoney(eff.basePrice, '')} (
                      {eff.discountPercent > 0
                        ? `-${eff.discountPercent}%`
                        : `+${Math.abs(eff.discountPercent)}%`}
                      )
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          }}
        />

        {/* Quantity & Price Popup */}
        <Modal
          visible={!!qtyProduct}
          transparent
          animationType="fade"
          onRequestClose={() => setQtyProduct(null)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.qtyOverlay}
          >
            <View style={[styles.qtyBox, { backgroundColor: colors.card }]}>
              <Text style={[styles.qtyTitle, { color: colors.text }]}>
                {qtyProduct?.name}
              </Text>
              <Text style={styles.qtyUnit}>Од. вим.: {qtyProduct?.unit || 'шт'}</Text>

              <View style={styles.qtyFieldsRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>Кількість</Text>
                  <TextInput
                    value={qtyInput}
                    onChangeText={setQtyInput}
                    keyboardType="decimal-pad"
                    autoFocus
                    selectTextOnFocus
                    style={[
                      styles.numInput,
                      {
                        color: colors.text,
                        borderColor: colors.border,
                        backgroundColor: isDark ? '#374151' : '#F9FAFB',
                      },
                    ]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>
                    {isNetVatMode ? 'Ціна без ПДВ (₴)' : 'Ціна (₴)'}
                  </Text>
                  <TextInput
                    value={priceInput}
                    onChangeText={setPriceInput}
                    keyboardType="decimal-pad"
                    style={[
                      styles.numInput,
                      {
                        color: colors.text,
                        borderColor: colors.border,
                        backgroundColor: isDark ? '#374151' : '#F9FAFB',
                      },
                    ]}
                  />
                  {isNetVatMode && (
                    <Text style={[styles.metaText, { marginTop: 4 }]}>
                      з ПДВ: {formatMoney(priceNoVatToWithVat(parseFloat(priceInput.replace(',', '.')) || 0))}
                    </Text>
                  )}
                </View>
              </View>

              {isNetVatMode ? (
                <View style={{ marginTop: 12, alignItems: 'flex-end', gap: 2 }}>
                  <Text style={[styles.lineTotal, { color: colors.primary, marginTop: 0 }]}>
                    Сума без ПДВ:{' '}
                    {formatMoney(
                      round2(
                        (parseFloat(qtyInput.replace(',', '.')) || 0) *
                          (parseFloat(priceInput.replace(',', '.')) || 0)
                      )
                    )}
                  </Text>
                  <Text style={styles.metaText}>
                    з ПДВ:{' '}
                    {formatMoney(
                      priceNoVatToWithVat(
                        round2(
                          (parseFloat(qtyInput.replace(',', '.')) || 0) *
                            (parseFloat(priceInput.replace(',', '.')) || 0)
                        )
                      )
                    )}
                  </Text>
                </View>
              ) : (
                <Text style={[styles.lineTotal, { color: colors.primary }]}>
                  Сума:{' '}
                  {formatMoney(
                    (parseFloat(qtyInput.replace(',', '.')) || 0) *
                      (parseFloat(priceInput.replace(',', '.')) || 0)
                  )}
                </Text>
              )}

              <View style={styles.qtyActions}>
                <TouchableOpacity
                  style={[styles.qtyCancelBtn, { borderColor: colors.border }]}
                  onPress={() => setQtyProduct(null)}
                >
                  <Text style={{ color: colors.text, fontWeight: '600' }}>Скасувати</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.qtyAddBtn, { backgroundColor: colors.primary }]}
                  onPress={confirmAdd}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Додати</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 48,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  title: { fontSize: 18, fontWeight: '700' },
  closeBtn: { padding: 4 },
  controls: { padding: 12, gap: 10 },
  catsRow: { gap: 6 },
  catChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  catChipText: { fontSize: 12, fontWeight: '600' },
  listContent: { paddingBottom: 32 },
  emptyBox: { padding: 32, alignItems: 'center' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    marginBottom: 6,
  },
  sectionHeaderText: { fontSize: 13, fontWeight: '700', flex: 1, marginRight: 8 },
  sectionHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionCount: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginBottom: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  productName: { fontSize: 15, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  metaText: { fontSize: 12, color: '#6B7280' },
  stockText: { fontSize: 12, fontWeight: '600' },
  priceCol: { alignItems: 'flex-end' },
  priceValue: { fontSize: 15, fontWeight: '700' },
  basePriceStrike: {
    fontSize: 11,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
    marginTop: 2,
  },
  discountBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
    marginTop: 2,
  },
  qtyOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  qtyBox: {
    borderRadius: 14,
    padding: 18,
  },
  qtyTitle: { fontSize: 16, fontWeight: '700' },
  qtyUnit: { fontSize: 12, color: '#6B7280', marginTop: 2, marginBottom: 14 },
  qtyFieldsRow: { flexDirection: 'row', gap: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  numInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: '600',
  },
  lineTotal: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'right',
    marginTop: 12,
  },
  qtyActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  qtyCancelBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  qtyAddBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
});
