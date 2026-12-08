import { useCallback, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { PrototypeIcon } from '../src/ui/PrototypeIcon';
import { localDateStr } from '../src/core/dateHelpers';
import { weeklySummary } from '../src/core/weeklySummary';
import { goalsRepository, habitsRepository, occurrencesRepository, GoalRecord, HabitRecord, OccurrenceRecord } from '../src/db/launchRepositories';
import { COLORS } from '../src/theme/colors';
import { Button } from '../src/ui/Button';
import { Pressable } from '../src/ui/Pressable';
import { Screen } from '../src/ui/Screen';

type Message = { id: number; text: string; from: 'user' | 'ved' };

export default function VedScreen() {
  const [occurrences, setOccurrences] = useState<OccurrenceRecord[]>([]);
  const [habits, setHabits] = useState<HabitRecord[]>([]);
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    setError(false);
    try {
      const [nextOccurrences, nextHabits, nextGoals] = await Promise.all([occurrencesRepository.getAll(), habitsRepository.getAll(), goalsRepository.getAll()]);
      setOccurrences(nextOccurrences); setHabits(nextHabits); setGoals(nextGoals);
    } catch { setError(true); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const summary = weeklySummary(occurrences, localDateStr());
  function ask(question: string) {
    const clean = question.trim();
    if (!clean || loading || error) return;
    const query = clean.toLowerCase();
    let reply: string;
    if (/week|recap|progress|active|completed/.test(query)) {
      reply = `In the last seven days, you completed ${summary.completed} habits on ${summary.activeDays} days. ${summary.restDays} days were marked for rest.`;
    } else if (/today/.test(query)) {
      const today = occurrences.filter(occurrence => occurrence.scheduledFor === localDateStr());
      const names = habits.filter(habit => today.some(occurrence => occurrence.habitId === habit.id && (occurrence.status === 'expected' || occurrence.status === 'unknown'))).map(habit => habit.name);
      reply = names.length ? `Still scheduled today: ${names.join(', ')}.` : 'There are no pending habits scheduled for today.';
    } else if (/habit|action/.test(query)) {
      const names = habits.filter(habit => habit.status === 'active').map(habit => habit.name);
      reply = names.length ? `Your active habits: ${names.join(', ')}.` : 'You have no active habits yet.';
    } else if (/goal|plan|chapter/.test(query)) {
      const names = goals.filter(goal => goal.status === 'active').map(goal => goal.title);
      reply = names.length ? `Your active goals: ${names.join(', ')}.` : 'You have no active goals yet.';
    } else {
      reply = 'I can show your local weekly activity, active habits, or goals. An AI conversation is not connected yet.';
    }
    setMessages(current => [...current, { id: current.length, text: clean, from: 'user' }, { id: current.length + 1, text: reply, from: 'ved' }]);
    setInput('');
  }

  return (
    <Screen>
      <Pressable accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}><PrototypeIcon name="back" size={20} color={COLORS.text} /></Pressable>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase' }}>More · Ved · On device</Text>
      <Text style={{ color: COLORS.text, fontSize: 38, lineHeight: 42, fontFamily: 'InstrumentSerif_400Regular', marginTop: 10, marginBottom: 16 }}>Ask, <Text style={{ fontFamily: 'InstrumentSerif_400Regular_Italic' }}>then decide.</Text></Text>
      <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginBottom: 16 }}>Local activity summaries. AI is not connected.</Text>
      {loading ? <View style={{ height: 72, borderRadius: 18, backgroundColor: COLORS.surface }} /> : error ? <Button label="Retry" onPress={() => void load()} /> : (
        <>
          <View style={{ alignSelf: 'flex-start', maxWidth: '90%', backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, borderBottomLeftRadius: 6, padding: 14, marginBottom: 10 }}><Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', lineHeight: 21 }}>Your last seven days: {summary.completed} habit completions on {summary.activeDays} days.</Text></View>
          {messages.map(message => <View key={message.id} style={{ alignSelf: message.from === 'user' ? 'flex-end' : 'flex-start', maxWidth: '90%', backgroundColor: message.from === 'user' ? COLORS.cream : COLORS.surface, borderWidth: message.from === 'user' ? 0 : 1, borderColor: COLORS.border, borderRadius: 18, borderBottomLeftRadius: message.from === 'ved' ? 6 : 18, borderBottomRightRadius: message.from === 'user' ? 6 : 18, padding: 14, marginBottom: 10 }}><Text style={{ color: message.from === 'user' ? COLORS.ink : COLORS.text, fontFamily: 'Geist_400Regular', lineHeight: 21 }}>{message.text}</Text></View>)}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, marginBottom: 16 }}>
            {['My week', 'Active habits', 'My goals'].map(question => <Pressable key={question} accessibilityLabel={question} onPress={() => ask(question)} style={{ minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 14, justifyContent: 'center' }}><Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>{question}</Text></Pressable>)}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, borderRadius: 27, backgroundColor: COLORS.surface, paddingLeft: 16, paddingRight: 4 }}>
            <TextInput value={input} onChangeText={setInput} onSubmitEditing={() => ask(input)} accessibilityLabel="Ask Ved" placeholder="Ask about your activity..." placeholderTextColor={COLORS.muted} style={{ flex: 1, minHeight: 52, color: COLORS.text, fontFamily: 'Geist_400Regular' }} />
            <Pressable accessibilityLabel="Send question" disabled={!input.trim()} onPress={() => ask(input)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center', opacity: input.trim() ? 1 : 0.5 }}><PrototypeIcon name="up" size={20} color={COLORS.ink} /></Pressable>
          </View>
        </>
      )}
    </Screen>
  );
}