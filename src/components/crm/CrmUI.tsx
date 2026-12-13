import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Завантаження...' }) => {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={[styles.mutedText, { color: colors.text }]}>{label}</Text>
    </View>
  );
};

export const EmptyState: React.FC<{
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
}> = ({ icon = 'document-text-outline', title, subtitle }) => {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <Ionicons name={icon} size={46} color="#9CA3AF" />
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
    </View>
  );
};

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  subvalue?: string;
  accentColor?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
}> = ({ label, value, subvalue, accentColor, icon, style }) => {
  const { colors } = useTheme();
  const color = accentColor || colors.primary;
  return (
    <View
      style={[
        styles.kpiCard,
        { backgroundColor: colors.card, borderColor: colors.border },
        style,
      ]}
    >
      <View style={styles.kpiTop}>
        <Text style={styles.kpiLabel} numberOfLines={1}>
          {label}
        </Text>
        {icon && <Ionicons name={icon} size={18} color={color} />}
      </View>
      <Text style={[styles.kpiValue, { color }]} numberOfLines={1}>
        {value}
      </Text>
      {subvalue ? (
        <Text style={styles.kpiSub} numberOfLines={1}>
          {subvalue}
        </Text>
      ) : null}
    </View>
  );
};

export const FloatingButton: React.FC<{
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  label?: string;
}> = ({ onPress, icon = 'add', label }) => {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={[
        styles.fab,
        { backgroundColor: colors.primary },
        label ? styles.fabExtended : undefined,
      ]}
    >
      <Ionicons name={icon} size={24} color="#FFFFFF" />
      {label ? <Text style={styles.fabLabel}>{label}</Text> : null}
    </TouchableOpacity>
  );
};

export const SelectField: React.FC<{
  label: string;
  value?: string;
  placeholder?: string;
  onPress: () => void;
  disabled?: boolean;
  required?: boolean;
}> = ({ label, value, placeholder = 'Оберіть...', onPress, disabled, required }) => {
  const { colors, isDark } = useTheme();
  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { color: colors.text }]}>
        {label}
        {required ? <Text style={{ color: '#EF4444' }}> *</Text> : null}
      </Text>
      <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        style={[
          styles.selectBox,
          {
            backgroundColor: isDark ? '#374151' : '#FFFFFF',
            borderColor: colors.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <Text
          style={[
            styles.selectText,
            { color: value ? colors.text : '#9CA3AF' },
          ]}
          numberOfLines={1}
        >
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color="#9CA3AF" />
      </TouchableOpacity>
    </View>
  );
};

export interface SheetAction {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  color?: string;
  destructive?: boolean;
  onPress: () => void;
}

export const ActionSheetModal: React.FC<{
  visible: boolean;
  title?: string;
  actions: SheetAction[];
  onClose: () => void;
}> = ({ visible, title, actions, onClose }) => {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={onClose}>
        <View style={[styles.sheetBox, { backgroundColor: colors.card }]}>
          {title ? (
            <Text style={[styles.sheetTitle, { color: colors.text, borderBottomColor: colors.border }]}>
              {title}
            </Text>
          ) : null}
          {actions.map((act, idx) => (
            <TouchableOpacity
              key={idx}
              style={[styles.sheetItem, { borderBottomColor: colors.border }]}
              onPress={() => {
                onClose();
                act.onPress();
              }}
            >
              {act.icon && (
                <Ionicons
                  name={act.icon}
                  size={20}
                  color={act.destructive ? '#EF4444' : act.color || colors.text}
                  style={{ marginRight: 12 }}
                />
              )}
              <Text
                style={[
                  styles.sheetItemText,
                  { color: act.destructive ? '#EF4444' : act.color || colors.text },
                ]}
              >
                {act.label}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.sheetCancel} onPress={onClose}>
            <Text style={{ color: '#6B7280', fontWeight: '700', fontSize: 15 }}>Скасувати</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  mutedText: {
    marginTop: 10,
    fontSize: 14,
    opacity: 0.7,
  },
  emptyTitle: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptySub: {
    marginTop: 4,
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
  },
  kpiCard: {
    flex: 1,
    minWidth: '45%',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  kpiTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B7280',
    textTransform: 'uppercase',
    flex: 1,
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  kpiSub: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
  fabExtended: {
    width: 'auto',
    flexDirection: 'row',
    paddingHorizontal: 18,
    gap: 6,
  },
  fabLabel: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  fieldWrap: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 5,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  selectText: {
    fontSize: 15,
    flex: 1,
    marginRight: 8,
  },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
    padding: 12,
  },
  sheetBox: {
    borderRadius: 16,
    overflow: 'hidden',
    paddingBottom: 6,
  },
  sheetTitle: {
    fontSize: 14,
    fontWeight: '700',
    padding: 14,
    textAlign: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sheetItemText: {
    fontSize: 16,
    fontWeight: '500',
  },
  sheetCancel: {
    alignItems: 'center',
    paddingVertical: 14,
  },
});
