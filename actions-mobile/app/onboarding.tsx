import { useState } from 'react';
import { Switch, View } from 'react-native';
import { router } from 'expo-router';
import { ACTIVE_GROWTH_AREAS, GROWTH_AREAS } from '../src/data/growthAreas';
import { STARTER_HABITS } from '../src/data/habitTemplates';
import {
  appMetaRepository,
  axisConfigRepository,
  habitsRepository,
  settingsRepository,
  occurrencesRepository,
} from '../src/db/launchRepositories';
import { createOccurrenceRecord } from '../src/core/occurrenceEngine';
import { localDateStr } from '../src/core/dateHelpers';
import { prepareHabitReminders, syncHabitReminders } from '../src/native/notifications';
import { Screen } from '../src/ui/Screen';
import { Chip } from '../src/ui/Chip';
import { Button } from '../src/ui/Button';
import { COLORS } from '../src/theme/colors';
import { TYPOGRAPHY } from '../src/theme/typography';
import { AppText as Text } from '../src/ui/AppText';

function newHabitId() {
  return `habit_${Date.now()}`;
}

export default function OnboardingScreen() {
  const [welcome, setWelcome] = useState(true);
  const [selected, setSelected] = useState<string[]>(ACTIVE_GROWTH_AREAS.map(area => area.key));
  const [starterId, setStarterId] = useState(STARTER_HABITS[0]!.name);
  const [wantsReminder, setWantsReminder] = useState(false);

  const visibleStarters = STARTER_HABITS.filter(item => selected.includes(item.domain));
  const chosen = visibleStarters.find(item => item.name === starterId) ?? visibleStarters[0] ?? STARTER_HABITS[0]!;

  async function finish() {
    if (selected.length === 0) return;
    let remindersEnabled = false;
    if (wantsReminder) {
      remindersEnabled = await prepareHabitReminders().catch(() => false);
    }
    for (const area of GROWTH_AREAS) {
      await axisConfigRepository.create({
        id: `axis_${area.key}`,
        key: area.key,
        enabled: !area.comingSoon && selected.includes(area.key),
        ...(area.comingSoon ? { comingSoon: true } : {}),
      });
    }
    const habit = {
      id: newHabitId(),
      name: chosen.name,
      createdAt: new Date().toISOString(),
      domain: chosen.domain,
      status: 'active' as const,
      frequency: { type: 'daily' as const },
      tinyVersion: chosen.tinyVersion,
      timeSlot: chosen.timeSlot,
      reminderEnabled: remindersEnabled,
      reminderTime: chosen.timeSlot,
    };
    await habitsRepository.create(habit);
    await occurrencesRepository.create(createOccurrenceRecord({
      habitId: habit.id,
      scheduledFor: localDateStr(),
      status: 'expected',
    }) as never);
    await appMetaRepository.create({ id: 'onboarded', key: 'onboarded', value: true });
    await settingsRepository.create({ id: 'remindersEnabled', key: 'remindersEnabled', value: remindersEnabled });
    if (remindersEnabled) await syncHabitReminders().catch(() => undefined);
    router.replace('/(tabs)/today');
  }

  if (welcome) {
    const logo = ['01000', '01110', '10001', '10001', '11111', '10001', '10001', '10001'];
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'flex-end', paddingBottom: 8 }}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 5, marginBottom: 36 }}>
            {logo.map((row, rowIndex) => (
              <View key={rowIndex} style={{ flexDirection: 'row', gap: 5 }}>
                {row.split('').map((dot, dotIndex) => <View key={dotIndex} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot === '1' ? rowIndex === 0 ? COLORS.accent : COLORS.text : 'transparent' }} />)}
              </View>
            ))}
          </View>
          <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 14 }}>A personal operating system</Text>
          <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text }}>Without action, nothing <Text style={{ fontFamily: 'InstrumentSerif_400Regular_Italic' }}>changes.</Text></Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 15, lineHeight: 21, marginTop: 14, marginBottom: 18 }}>Small things, done daily. Growth comes from real actions.</Text>
          <Button label="Begin" onPress={() => setWelcome(false)} />
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, textAlign: 'center', marginTop: 14 }}>No account. Your data stays on this phone.</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 8 }}>Build your rhythm</Text>
      <Text style={{ color: COLORS.muted, fontSize: 16, lineHeight: 24, marginBottom: 24 }}>
        Choose areas to begin. You can change these later.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {ACTIVE_GROWTH_AREAS.map(area => (
          <Chip
            key={area.key}
            label={area.label}
            selected={selected.includes(area.key)}
            onPress={() => setSelected(current =>
              current.includes(area.key) ? current.filter(item => item !== area.key) : [...current, area.key],
            )}
          />
        ))}
      </View>
      <Text style={{ ...TYPOGRAPHY.title, color: COLORS.text, marginTop: 32, marginBottom: 12 }}>
        Start with one habit
      </Text>
      {visibleStarters.map(item => (
        <View key={item.name} style={{ marginBottom: 8 }}>
          <Chip label={`${item.name} · ${item.timeSlot}`} selected={chosen.name === item.name} onPress={() => setStarterId(item.name)} />
        </View>
      ))}
      <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, padding: 14, borderRadius: 16, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 15 }}>Daily reminder at {chosen.timeSlot}</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, marginTop: 3 }}>Quiet nudge — you can change or turn off anytime.</Text>
        </View>
        <Switch
          accessibilityLabel={`Remind me daily at ${chosen.timeSlot}`}
          value={wantsReminder}
          onValueChange={setWantsReminder}
          trackColor={{ false: COLORS.border, true: COLORS.accent }}
          thumbColor={wantsReminder ? COLORS.cream : COLORS.disabledText}
        />
      </View>
      <View style={{ marginTop: 24 }}>
        <Button label="Start today" onPress={finish} disabled={selected.length === 0} />
      </View>
    </Screen>
  );
}
