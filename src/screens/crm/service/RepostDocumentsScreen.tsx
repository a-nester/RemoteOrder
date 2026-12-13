import React, { useState, useRef, useEffect } from 'react';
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
import { RepostService } from '../../../services/repost.service';
import { getErrorMessage } from '../../../services/api.client';
import { ScreenHeader } from '../../../components/crm/ScreenHeader';

const DOC_TYPES = [
  { key: 'REALIZATION', label: 'Реалізації' },
  { key: 'GOODS_RECEIPT', label: 'Надходження товарів' },
  { key: 'BUYER_RETURN', label: 'Повернення покупців' },
  { key: 'PRICE_DOCUMENT', label: 'Установка цін' },
];

export default function RepostDocumentsScreen() {
  const { colors, isDark } = useTheme();
  const nav = useCrmNav();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [action, setAction] = useState<'REPOST' | 'POST' | 'UNPOST'>('REPOST');
  const [selectedTypes, setSelectedTypes] = useState<string[]>([
    'REALIZATION',
    'GOODS_RECEIPT',
    'BUYER_RETURN',
    'PRICE_DOCUMENT',
  ]);
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  useEffect(() => {
    return () => {
      xhrRef.current?.abort();
    };
  }, []);

  const toggleType = (key: string) => {
    setSelectedTypes((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const subscribeToLogs = () => {
    xhrRef.current?.abort();
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    let lastIndex = 0;

    xhr.open('GET', RepostService.getLogsStreamUrl(), true);
    xhr.onprogress = () => {
      const chunk = xhr.responseText.slice(lastIndex);
      lastIndex = xhr.responseText.length;
      const lines = chunk.split('\n');
      const newMsgs: string[] = [];
      lines.forEach((line) => {
        if (line.startsWith('data:')) {
          const raw = line.slice(5).trim();
          if (!raw) return;
          try {
            const parsed = JSON.parse(raw);
            newMsgs.push(parsed.message || raw);
            if (parsed.type === 'done' || parsed.type === 'complete' || parsed.type === 'error') {
              setRunning(false);
            }
          } catch {
            newMsgs.push(raw);
          }
        }
      });
      if (newMsgs.length > 0) {
        setLogs((prev) => [...prev, ...newMsgs]);
      }
    };
    xhr.onerror = () => setRunning(false);
    xhr.onloadend = () => setRunning(false);
    xhr.send();
  };

  const handleStart = () => {
    if (selectedTypes.length === 0) {
      Alert.alert('Помилка', 'Оберіть хоча б один тип документів');
      return;
    }
    Alert.alert(
      'Увага!',
      'Процес перепроведення тимчасово блокує запис у базу даних і може тривати кілька хвилин. Продовжити?',
      [
        { text: 'Скасувати', style: 'cancel' },
        {
          text: 'Запустити',
          style: 'destructive',
          onPress: async () => {
            setLogs(['Запуск процесу...']);
            setRunning(true);
            subscribeToLogs();
            try {
              const res = await RepostService.startReposting({
                startDate: startDate || undefined,
                endDate: endDate || undefined,
                types: selectedTypes,
                action,
              });
              if (res?.message) {
                setLogs((prev) => [...prev, res.message]);
              }
            } catch (err) {
              setRunning(false);
              Alert.alert('Помилка', getErrorMessage(err));
            }
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Перепроведення документів" onBack={nav.pop} />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Параметри</Text>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Дата з (опц.)</Text>
              <TextInput
                value={startDate}
                onChangeText={setStartDate}
                placeholder="РРРР-ММ-ДД"
                placeholderTextColor="#9CA3AF"
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' },
                ]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Дата по (опц.)</Text>
              <TextInput
                value={endDate}
                onChangeText={setEndDate}
                placeholder="РРРР-ММ-ДД"
                placeholderTextColor="#9CA3AF"
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? '#374151' : '#F9FAFB' },
                ]}
              />
            </View>
          </View>

          <Text style={[styles.label, { marginTop: 12 }]}>Дія</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(
              [
                { k: 'REPOST', l: 'Перепровести' },
                { k: 'POST', l: 'Провести' },
                { k: 'UNPOST', l: 'Розпровести' },
              ] as const
            ).map((a) => (
              <TouchableOpacity
                key={a.k}
                onPress={() => setAction(a.k)}
                style={[
                  styles.pill,
                  { backgroundColor: action === a.k ? colors.primary : '#E5E7EB' },
                ]}
              >
                <Text style={{ color: action === a.k ? '#FFF' : '#111827', fontWeight: '700', fontSize: 12 }}>
                  {a.l}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.label, { marginTop: 12 }]}>Типи документів</Text>
          <View style={{ gap: 8, marginTop: 4 }}>
            {DOC_TYPES.map((dt) => {
              const checked = selectedTypes.includes(dt.key);
              return (
                <TouchableOpacity
                  key={dt.key}
                  style={styles.checkRow}
                  onPress={() => toggleType(dt.key)}
                >
                  <Ionicons
                    name={checked ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={checked ? colors.primary : '#9CA3AF'}
                  />
                  <Text style={{ color: colors.text, fontSize: 14, fontWeight: '500' }}>
                    {dt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[
              styles.startBtn,
              { backgroundColor: running ? '#9CA3AF' : colors.primary },
            ]}
            disabled={running}
            onPress={handleStart}
          >
            <Ionicons name="play-outline" size={18} color="#FFF" />
            <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 15 }}>
              {running ? 'Виконується...' : 'Запустити процес'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Terminal Log Box */}
        <View style={styles.terminal}>
          <Text style={styles.terminalHeader}>Журнал виконання ({logs.length})</Text>
          {logs.length === 0 ? (
            <Text style={styles.terminalMuted}>Очікування запуску...</Text>
          ) : (
            logs.map((line, i) => (
              <Text
                key={i}
                style={[
                  styles.logLine,
                  line.toLowerCase().includes('error') || line.toLowerCase().includes('помилк')
                    ? { color: '#F87171' }
                    : line.toLowerCase().includes('успіш') || line.toLowerCase().includes('done')
                    ? { color: '#34D399' }
                    : undefined,
                ]}
              >
                {line}
              </Text>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 12, paddingBottom: 40, gap: 12 },
  card: { padding: 14, borderRadius: 12, borderWidth: 1 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  label: { fontSize: 12, color: '#6B7280', fontWeight: '600', marginBottom: 4 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  pill: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 8 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    paddingVertical: 13,
    borderRadius: 10,
  },
  terminal: {
    backgroundColor: '#111827',
    borderRadius: 12,
    padding: 14,
    minHeight: 180,
  },
  terminalHeader: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  terminalMuted: { color: '#6B7280', fontFamily: 'Courier', fontSize: 12 },
  logLine: { color: '#E5E7EB', fontSize: 12, marginBottom: 4 },
});
