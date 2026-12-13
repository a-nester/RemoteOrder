import React, { useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { SearchBar } from './SearchBar';

export interface PickerOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
}

interface PickerModalProps {
  visible: boolean;
  title: string;
  options: PickerOption[];
  selectedValue?: string;
  selectedValues?: string[];
  multiSelect?: boolean;
  searchable?: boolean;
  allowClear?: boolean;
  clearLabel?: string;
  onSelect?: (value: string) => void;
  onSelectMultiple?: (values: string[]) => void;
  onClose: () => void;
}

export const PickerModal: React.FC<PickerModalProps> = ({
  visible,
  title,
  options,
  selectedValue,
  selectedValues = [],
  multiSelect = false,
  searchable = true,
  allowClear = false,
  clearLabel = 'Всі / Не вибрано',
  onSelect,
  onSelectMultiple,
  onClose,
}) => {
  const { colors, isDark } = useTheme();
  const [search, setSearch] = useState('');
  const [localSelected, setLocalSelected] = useState<string[]>(selectedValues);

  React.useEffect(() => {
    if (visible) {
      setSearch('');
      setLocalSelected(selectedValues);
    }
  }, [visible, selectedValues]);

  const filtered = useMemo(() => {
    if (!search.trim()) return options;
    const q = search.toLowerCase();
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.subtitle && o.subtitle.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [options, search]);

  const toggleMulti = (val: string) => {
    setLocalSelected((prev) =>
      prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: colors.card }]}>
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          {searchable && (
            <View style={styles.searchWrap}>
              <SearchBar value={search} onChangeText={setSearch} placeholder="Пошук..." />
            </View>
          )}

          {allowClear && !multiSelect && (
            <TouchableOpacity
              style={[styles.optionRow, { borderBottomColor: colors.border }]}
              onPress={() => {
                onSelect?.('');
                onClose();
              }}
            >
              <Text
                style={[
                  styles.optionLabel,
                  { color: !selectedValue ? colors.primary : colors.text },
                ]}
              >
                {clearLabel}
              </Text>
              {!selectedValue && (
                <Ionicons name="checkmark" size={20} color={colors.primary} />
              )}
            </TouchableOpacity>
          )}

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.value}
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <Text style={[styles.empty, { color: colors.text }]}>Нічого не знайдено</Text>
            }
            renderItem={({ item }) => {
              const isSelected = multiSelect
                ? localSelected.includes(item.value)
                : selectedValue === item.value;
              return (
                <TouchableOpacity
                  style={[
                    styles.optionRow,
                    { borderBottomColor: colors.border },
                    isSelected && {
                      backgroundColor: isDark ? 'rgba(79,70,229,0.22)' : '#EEF2FF',
                    },
                  ]}
                  onPress={() => {
                    if (multiSelect) {
                      toggleMulti(item.value);
                    } else {
                      onSelect?.(item.value);
                      onClose();
                    }
                  }}
                >
                  <View style={styles.optionLeft}>
                    {multiSelect && (
                      <Ionicons
                        name={isSelected ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={isSelected ? colors.primary : '#9CA3AF'}
                        style={{ marginRight: 10 }}
                      />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.optionLabel,
                          { color: isSelected ? colors.primary : colors.text },
                        ]}
                      >
                        {item.label}
                      </Text>
                      {item.subtitle ? (
                        <Text style={styles.optionSub}>{item.subtitle}</Text>
                      ) : null}
                    </View>
                  </View>

                  {item.badge ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{item.badge}</Text>
                    </View>
                  ) : null}

                  {!multiSelect && isSelected && (
                    <Ionicons name="checkmark" size={20} color={colors.primary} />
                  )}
                </TouchableOpacity>
              );
            }}
          />

          {multiSelect && (
            <View style={[styles.footer, { borderTopColor: colors.border }]}>
              <TouchableOpacity
                style={styles.clearAllBtn}
                onPress={() => setLocalSelected([])}
              >
                <Text style={{ color: '#6B7280', fontWeight: '600' }}>Скинути</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
                onPress={() => {
                  onSelectMultiple?.(localSelected);
                  onClose();
                }}
              >
                <Text style={styles.confirmBtnText}>
                  Застосувати ({localSelected.length})
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: '85%',
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 4,
  },
  searchWrap: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
  },
  list: {
    maxHeight: 420,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '500',
  },
  optionSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  badge: {
    backgroundColor: '#E0E7FF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginRight: 8,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4338CA',
  },
  empty: {
    textAlign: 'center',
    padding: 24,
    opacity: 0.6,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  clearAllBtn: {
    padding: 10,
  },
  confirmBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
