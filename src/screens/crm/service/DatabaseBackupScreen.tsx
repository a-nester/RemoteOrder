import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useCrmNav } from '../../../navigation/crmNavigation';
import { BackupService, BackupFile, TelegramBackupSettings } from '../../../services/backup.service';
import { getErrorMessage } from '../../../services/api.client';
import { formatDateTime } from '../../../utils/price.utils';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';
import { LoadingState, EmptyState, KpiCard } from '../../../components/crm/CrmUI';

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export default function DatabaseBackupScreen() {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [backups, setBackups] = useState<BackupFile[]>([]);
  const [tg, setTg] = useState<TelegramBackupSettings | null>(null);
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [showTgCard, setShowTgCard] = useState(false);

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [savingTg, setSavingTg] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [list, tgSettings] = await Promise.all([
        BackupService.getBackups(),
        BackupService.getTelegramSettings().catch(() => null),
      ]);
      setBackups(list || []);
      if (tgSettings) {
        setTg(tgSettings);
        setBotToken(tgSettings.telegramBotToken || '');
        setChatId(tgSettings.telegramChatId || '');
      }
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateBackup = async () => {
    setCreating(true);
    try {
      const created = await BackupService.createBackup();
      Alert.alert(
        'Бекап створено',
        `Файл: ${created.filename}${created.telegramSent ? '\nВідправлено в Telegram ✓' : ''}`
      );
      loadData();
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = (filename: string) => {
    Alert.alert('Видалення бекапу', `Видалити ${filename}?`, [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Видалити',
        style: 'destructive',
        onPress: async () => {
          try {
            await BackupService.deleteBackup(filename);
            loadData();
          } catch (err) {
            Alert.alert('Помилка', getErrorMessage(err));
          }
        },
      },
    ]);
  };

  const handleSaveTg = async () => {
    setSavingTg(true);
    try {
      const res = await BackupService.saveTelegramSettings(botToken.trim(), chatId.trim());
      setTg(res);
      Alert.alert('Збережено', 'Налаштування Telegram оновлено');
    } catch (err) {
      Alert.alert('Помилка', getErrorMessage(err));
    } finally {
      setSavingTg(false);
    }
  };

  const totalSize = backups.reduce((s, b) => s + Number(b.size || 0), 0);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Резервне копіювання"
        onBack={nav.pop}
        actions={[{ icon: 'refresh-outline', onPress: loadData }]}
      />

      {loading ? (
        <LoadingState />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.kpiRow}>
            <KpiCard label="Всього копій" value={backups.length} />
            <KpiCard label="Загальний розмір" value={formatBytes(totalSize)} accentColor="#059669" />
          </View>

          <TouchableOpacity
            style={[styles.createBtn, { backgroundColor: creating ? '#9CA3AF' : colors.primary }]}
            disabled={creating}
            onPress={handleCreateBackup}
          >
            <Ionicons name="cloud-upload-outline" size={20} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 15 }}>
              {creating ? 'Створення копії...' : 'Створити резервну копію (.sql.gz)'}
            </Text>
          </TouchableOpacity>

          {/* Telegram Settings */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TouchableOpacity
              style={styles.rowBetween}
              onPress={() => setShowTgCard((v) => !v)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="paper-plane-outline" size={20} color="#0284C7" />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Telegram бекапи ({tg?.configured ? 'Підключено' : 'Не налаштовано'})
                </Text>
              </View>
              <Ionicons
                name={showTgCard ? 'chevron-up' : 'chevron-down'}
                size={20}
                color="#6B7280"
              />
            </TouchableOpacity>

            {showTgCard && (
              <View style={{ marginTop: 12, gap: 10 }}>
                <View>
                  <Text style={styles.label}>Bot Token</Text>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <TextInput
                      value={botToken}
                      onChangeText={setBotToken}
                      secureTextEntry={!showToken}
                      placeholder="123456:ABC-DEF..."
                      placeholderTextColor="#9CA3AF"
                      style={[
                        styles.input,
                        {
                          flex: 1,
                          color: colors.text,
                          borderColor: colors.border,
                          backgroundColor: isDark ? '#374151' : '#F9FAFB',
                        },
                      ]}
                    />
                    <TouchableOpacity onPress={() => setShowToken((v) => !v)}>
                      <Ionicons
                        name={showToken ? 'eye-off-outline' : 'eye-outline'}
                        size={22}
                        color="#6B7280"
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                <View>
                  <Text style={styles.label}>Chat ID</Text>
                  <TextInput
                    value={chatId}
                    onChangeText={setChatId}
                    placeholder="-100123456789"
                    placeholderTextColor="#9CA3AF"
                    style={[
                      styles.input,
                      {
                        color: colors.text,
                        borderColor: colors.border,
                        backgroundColor: isDark ? '#374151' : '#F9FAFB',
                      },
                    ]}
                  />
                </View>

                <TouchableOpacity
                  style={[styles.saveTgBtn, { backgroundColor: '#0284C7' }]}
                  disabled={savingTg}
                  onPress={handleSaveTg}
                >
                  <Text style={{ color: '#FFF', fontWeight: '700' }}>
                    {savingTg ? 'Збереження...' : 'Зберегти налаштування Telegram'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 4 }]}>
            Доступні бекапи ({backups.length})
          </Text>

          {backups.length === 0 ? (
            <EmptyState icon="server-outline" title="Резервних копій ще немає" />
          ) : (
            backups.map((b) => (
              <View
                key={b.filename}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fileName, { color: colors.text }]} numberOfLines={1}>
                      {b.filename}
                    </Text>
                    <Text style={styles.meta}>
                      {formatDateTime(b.createdAt)} • {formatBytes(b.size)}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDelete(b.filename)}>
                    <Ionicons name="trash-outline" size={20} color="#EF4444" />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 12, paddingBottom: 40, gap: 10 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  card: { padding: 14, borderRadius: 12, borderWidth: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 12, color: '#6B7280', fontWeight: '600', marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  saveTgBtn: { paddingVertical: 11, borderRadius: 10, alignItems: 'center' },
  fileName: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12, color: '#6B7280', marginTop: 2 },
});
