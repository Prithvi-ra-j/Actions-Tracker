import { useCallback, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { COLORS } from '../../src/theme/colors';
import { localDateStr, subtractDays } from '../../src/core/dateHelpers';
import { subscribeToActivityChanges } from '../../src/core/dataEvents';
import { DocumentRecord } from '../../src/db/repositories';
import { gymSessionsRepository, logsRepository } from '../../src/db/launchRepositories';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';

type BodyTab = 'Train' | 'Fuel' | 'Records';

const labelStyle = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase' as const };
const inputStyle = { minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 14, marginBottom: 8 };
const cardStyle = { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 10 };

function valueText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function amount(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export default function BodyScreen() {
  const [tab, setTab] = useState<BodyTab>('Train');
  const [sessions, setSessions] = useState<DocumentRecord[]>([]);
  const [logs, setLogs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [minutes, setMinutes] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [nextSessions, nextLogs] = await Promise.all([gymSessionsRepository.getAll(), logsRepository.getAll()]);
      setSessions(nextSessions.sort((first, second) => valueText(second.date).localeCompare(valueText(first.date))));
      setLogs(nextLogs.sort((first, second) => valueText(second.date).localeCompare(valueText(first.date))));
    } catch {
      setError('Could not load Body.');
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    void load();
    return subscribeToActivityChanges(() => { void load(); });
  }, [load]));

  async function save() {
    const values = tab === 'Train' ? [minutes] : tab === 'Fuel' ? [protein, carbs, fat] : [];
    if (!title.trim() || saving || values.some(value => value.trim() && amount(value) === null)) return;
    const record = { id: `${tab.toLowerCase()}_${Date.now()}`, date: localDateStr(), axis: 'body', title: title.trim(), detail: detail.trim(), type: tab === 'Fuel' ? 'meal' : 'personal_record', ...(tab === 'Train' ? { minutes: amount(minutes) } : tab === 'Fuel' ? { protein: amount(protein), carbs: amount(carbs), fat: amount(fat) } : {}) };
    setSaving(true);
    setError(null);
    if (tab === 'Train') setSessions(current => [record, ...current]);
    else setLogs(current => [record, ...current]);
    try {
      if (tab === 'Train') {
        await gymSessionsRepository.create(record);
      } else {
        await logsRepository.create(record);
      }
      setTitle('');
      setDetail('');
      setMinutes(''); setProtein(''); setCarbs(''); setFat('');
      setPage(0);
      setAdding(false);
    } catch {
      if (tab === 'Train') setSessions(current => current.filter(item => item.id !== record.id));
      else setLogs(current => current.filter(item => item.id !== record.id));
      setError('Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  const entries = tab === 'Train' ? sessions : logs.filter(item => item.type === (tab === 'Fuel' ? 'meal' : 'personal_record'));
  const todayEntries = tab === 'Fuel' ? entries.filter(item => item.date === localDateStr()) : entries;
  const volume = Array.from({ length: 7 }, (_, index) => {
    const date = subtractDays(localDateStr(), 6 - index);
    return { date, minutes: sessions.filter(item => item.date === date).reduce((total, item) => total + (typeof item.minutes === 'number' ? item.minutes : 0), 0) };
  });
  const maxVolume = Math.max(...volume.map(day => day.minutes), 1);
  const macros = (['protein', 'carbs', 'fat'] as const).map(key => {
    const amounts = todayEntries.map(item => item[key]).filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    return { key, total: amounts.length ? amounts.reduce((sum, value) => sum + value, 0) : null };
  });

  return (
    <Screen>
      <Text style={labelStyle}>Body · {tab}</Text>
      <Text style={{ color: COLORS.text, fontSize: 38, lineHeight: 42, fontFamily: 'InstrumentSerif_400Regular', marginTop: 10, marginBottom: 16 }}>
        {tab === 'Train' ? 'Train, ' : tab === 'Fuel' ? 'Fuel, ' : 'Personal '}
        <Text style={{ fontFamily: 'InstrumentSerif_400Regular_Italic' }}>{tab === 'Train' ? 'quietly.' : tab === 'Fuel' ? 'without scolding.' : 'bests.'}</Text>
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
        {(['Train', 'Fuel', 'Records'] as const).map(item => (
          <Pressable key={item} accessibilityLabel={item} accessibilityRole="tab" accessibilityState={{ selected: tab === item }} onPress={() => { setTab(item); setAdding(false); setTitle(''); setDetail(''); setMinutes(''); setProtein(''); setCarbs(''); setFat(''); setPage(0); setError(null); }} style={{ minHeight: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1, borderColor: tab === item ? COLORS.cream : COLORS.border, backgroundColor: tab === item ? COLORS.cream : 'transparent', justifyContent: 'center' }}>
            <Text style={{ color: tab === item ? COLORS.ink : COLORS.text, fontFamily: 'Geist_400Regular' }}>{item}</Text>
          </Pressable>
        ))}
      </View>
      {tab === 'Train' ? (
        <View style={{ backgroundColor: COLORS.cream, borderRadius: 24, padding: 18, marginBottom: 20 }}>
          <Text style={{ ...labelStyle, color: '#6b5e52' }}>Your training</Text>
          <Text style={{ color: COLORS.ink, fontFamily: 'Geist_700Bold', fontSize: 23, marginTop: 14 }}>Make room to move.</Text>
          <Text style={{ color: COLORS.ink, fontFamily: 'Geist_400Regular', marginTop: 4 }}>{sessions.length ? `${sessions.length} sessions logged` : 'Your sessions will appear here.'}</Text>
          <Pressable accessibilityLabel="Log a workout" onPress={() => setAdding(true)} style={{ minHeight: 48, borderRadius: 24, backgroundColor: '#111111', justifyContent: 'center', alignItems: 'center', marginTop: 16 }}><Text style={{ color: '#ffffff', fontFamily: 'Geist_700Bold' }}>Log a workout</Text></Pressable>
        </View>
      ) : null}
      {tab === 'Train' && sessions.some(item => typeof item.minutes === 'number') ? (
        <View style={{ marginBottom: 18 }}>
          <Text style={{ ...labelStyle, marginBottom: 10 }}>Volume this week · minutes</Text>
          <View style={{ ...cardStyle, height: 110, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            {volume.map(day => <View key={day.date} accessibilityLabel={`${day.date}: ${day.minutes} minutes`} style={{ flex: 1, height: `${Math.max(4, day.minutes / maxVolume * 100)}%`, borderRadius: 4, backgroundColor: day.minutes ? COLORS.text : COLORS.surface2 }} />)}
          </View>
        </View>
      ) : null}
      {tab === 'Fuel' ? (
        <View style={{ ...cardStyle, marginBottom: 18 }}>
          <Text style={{ ...labelStyle, marginBottom: 12 }}>So far today</Text>
          {macros.map(item => <View key={item.key} style={{ minHeight: 36, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', textTransform: 'capitalize' }}>{item.key}</Text><Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium' }}>{item.total === null ? '—' : `${item.total} g`}</Text></View>)}
          <Text style={{ ...labelStyle, marginTop: 8 }}>No targets unless you set them</Text>
        </View>
      ) : null}
      {tab !== 'Train' && !adding ? <View style={{ marginBottom: 18 }}><Button label={tab === 'Fuel' ? 'Log a meal' : 'Add a record'} onPress={() => setAdding(true)} /></View> : null}
      {adding ? (
        <View style={cardStyle}>
          <Text style={{ ...labelStyle, marginBottom: 12 }}>{tab === 'Train' ? 'Workout' : tab === 'Fuel' ? 'Meal' : 'Personal record'}</Text>
          <TextInput value={title} onChangeText={setTitle} accessibilityLabel={tab === 'Train' ? 'Workout name' : tab === 'Fuel' ? 'Meal name' : 'Record name'} placeholder={tab === 'Train' ? 'Workout name' : tab === 'Fuel' ? 'Meal name' : 'Exercise or activity'} placeholderTextColor={COLORS.muted} style={inputStyle} />
          <TextInput value={detail} onChangeText={setDetail} accessibilityLabel={tab === 'Train' ? 'Workout details' : tab === 'Fuel' ? 'Meal details' : 'Record result'} placeholder={tab === 'Train' ? 'Details, e.g. 45 minutes' : tab === 'Fuel' ? 'What did you eat?' : 'Result, e.g. 60 kg'} placeholderTextColor={COLORS.muted} style={inputStyle} />
          {tab === 'Train' ? <TextInput value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" accessibilityLabel="Workout minutes" placeholder="Minutes (optional)" placeholderTextColor={COLORS.muted} style={inputStyle} /> : null}
          {tab === 'Fuel' ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {([{ label: 'Protein', value: protein, change: setProtein }, { label: 'Carbs', value: carbs, change: setCarbs }, { label: 'Fat', value: fat, change: setFat }] as const).map(field => <TextInput key={field.label} value={field.value} onChangeText={field.change} keyboardType="decimal-pad" accessibilityLabel={`${field.label} in grams`} placeholder={`${field.label} g`} placeholderTextColor={COLORS.muted} style={{ ...inputStyle, flex: 1, minWidth: 0 }} />)}
            </View>
          ) : null}
          {(tab === 'Train' ? [minutes] : tab === 'Fuel' ? [protein, carbs, fat] : []).some(value => value.trim() && amount(value) === null) ? <Text style={{ color: COLORS.text, marginBottom: 8 }}>Enter non-negative numbers for amounts.</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <View style={{ flex: 1 }}><Button label="Cancel" secondary onPress={() => setAdding(false)} /></View>
            <View style={{ flex: 1 }}><Button label={saving ? 'Saving...' : 'Save'} disabled={!title.trim() || saving} onPress={() => void save()} /></View>
          </View>
        </View>
      ) : null}
      {error ? <View style={{ marginBottom: 12 }}><Text style={{ color: COLORS.text, marginBottom: 8 }}>{error}</Text><Button label="Retry" secondary onPress={() => void load()} /></View> : null}
      <Text style={{ ...labelStyle, marginBottom: 10 }}>{tab === 'Train' ? 'Recent sessions' : tab === 'Fuel' ? 'Today' : 'Personal records'}</Text>
      {loading ? <View style={{ ...cardStyle, height: 72 }} /> : todayEntries.length === 0 ? (
        <View style={cardStyle}><Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular' }}>{tab === 'Train' ? 'No sessions yet.' : tab === 'Fuel' ? 'No meals logged today.' : 'No records yet.'}</Text></View>
      ) : todayEntries.slice(page * 20, (page + 1) * 20).map(item => (
        <View key={item.id} style={cardStyle}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold' }}>{valueText(item.title) || 'Session'}</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 10, marginTop: 5 }}>{[valueText(item.date), valueText(item.detail), typeof item.minutes === 'number' ? `${item.minutes} min` : ''].filter(Boolean).join(' · ')}</Text>
        </View>
      ))}
      {todayEntries.length > 20 ? <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}><View style={{ flex: 1 }}><Button label="Newer" secondary disabled={page === 0} onPress={() => setPage(current => Math.max(0, current - 1))} /></View><View style={{ flex: 1 }}><Button label="Older" secondary disabled={(page + 1) * 20 >= todayEntries.length} onPress={() => setPage(current => current + 1)} /></View></View> : null}
    </Screen>
  );
}