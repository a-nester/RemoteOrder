import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface StatusBadgeProps {
  status?: string;
  label?: string;
  size?: 'sm' | 'md';
}

const STATUS_MAP: Record<string, { label: string; bg: string; color: string }> = {
  DRAFT: { label: 'Чернетка', bg: '#F3F4F6', color: '#4B5563' },
  SAVED: { label: 'Збережено', bg: '#DBEAFE', color: '#1D4ED8' },
  POSTED: { label: 'Проведено', bg: '#D1FAE5', color: '#047857' },
  APPLIED: { label: 'Проведено', bg: '#D1FAE5', color: '#047857' },
  CANCELED: { label: 'Скасовано', bg: '#FEE2E2', color: '#B91C1C' },
  CANCELLED: { label: 'Скасовано', bg: '#FEE2E2', color: '#B91C1C' },
  NEW: { label: 'Нове', bg: '#DBEAFE', color: '#1D4ED8' },
  ACCEPTED: { label: 'Прийнято', bg: '#FEF3C7', color: '#B45309' },
  COMPLETED: { label: 'Виконано', bg: '#D1FAE5', color: '#047857' },
  INCOME: { label: 'Прихід', bg: '#D1FAE5', color: '#047857' },
  OUTCOME: { label: 'Витрата', bg: '#FEE2E2', color: '#B91C1C' },
  BOTH: { label: 'Обидва', bg: '#E0E7FF', color: '#4338CA' },
  CASH: { label: 'Готівка', bg: '#D1FAE5', color: '#047857' },
  BANK_ACCOUNT: { label: 'Банк', bg: '#DBEAFE', color: '#1D4ED8' },
  MANAGER: { label: 'Менеджер', bg: '#FEF3C7', color: '#B45309' },
  admin: { label: 'Адмін', bg: '#EDE9FE', color: '#6D28D9' },
  manager: { label: 'Менеджер', bg: '#DBEAFE', color: '#1D4ED8' },
  client: { label: 'Клієнт', bg: '#F3F4F6', color: '#374151' },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status = '', label, size = 'sm' }) => {
  const conf = STATUS_MAP[status] || {
    label: label || status || '—',
    bg: '#F3F4F6',
    color: '#374151',
  };

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: conf.bg },
        size === 'md' && styles.badgeMd,
      ]}
    >
      <Text
        style={[
          styles.text,
          { color: conf.color },
          size === 'md' && styles.textMd,
        ]}
      >
        {label || conf.label}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  badgeMd: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
  textMd: {
    fontSize: 13,
  },
});
