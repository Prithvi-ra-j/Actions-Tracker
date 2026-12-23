import { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { router } from 'expo-router';
import { ACTIVE_GROWTH_AREAS, GrowthAreaKey } from '../src/data/growthAreas';
import { STARTER_HABITS, StarterHabit } from '../src/data/habitTemplates';
import { logFunnelEvent } from '../src/db/funnelLog';
import { commitOnboarding, loadOnboardingDraft, saveOnboardingDraft } from '../src/db/onboardingCommit';
import { successHaptic } from '../src/native/haptics';
import { prepareHabitReminders, syncHabitReminders } from '../src/native/notifications';
import { COLORS } from '../src/theme/colors';
import { RADII } from '../src/theme/radii';
import { MotionProgress } from '../src/ui/MotionProgress';
import { BeatAction, BeatFocus, BeatHook, BeatProof } from '../src/ui/onboarding/OnboardingSteps';
import { Pressable } from '../src/ui/Pressable';
import { PrototypeIcon } from '../src/ui/PrototypeIcon';
import { Screen } from '../src/ui/Screen';

const DEFAULT_STARTER = STARTER_HABITS[0]!;

export default function OnboardingScreen() {
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [selectedAreas, setSelectedAreas] = useState<GrowthAreaKey[]>(ACTIVE_GROWTH_AREAS.map(area => area.key));
  const [habitName, setHabitName] = useState(DEFAULT_STARTER.name);
  const [domain, setDomain] = useState<GrowthAreaKey>(DEFAULT_STARTER.domain as GrowthAreaKey);
  const [timeSlot, setTimeSlot] = useState(DEFAULT_STARTER.timeSlot);
  const [tinyVersion, setTinyVersion] = useState(DEFAULT_STARTER.tinyVersion);
  const [firstWinVersion, setFirstWinVersion] = useState<'full' | 'tiny' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    void (async () => {
      const draft = await loadOnboardingDraft();
      if (draft) {
        setStep(draft.step);
        if (draft.selectedAreas.length > 0) setSelectedAreas(draft.selectedAreas);
        if (draft.habitName) setHabitName(draft.habitName);
        setDomain(draft.domain);
        setTimeSlot(draft.timeSlot);
        setTinyVersion(draft.tinyVersion);
        setFirstWinVersion(draft.firstWinVersion);
      } else {
        void logFunnelEvent('onboarding_started');
      }
      setHydrated(true);
    })();
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void saveOnboardingDraft({
      step,
      selectedAreas,
      habitName,
      domain,
      timeSlot,
      tinyVersion,
      firstWinVersion,
    });
  }, [domain, firstWinVersion, habitName, hydrated, selectedAreas, step, timeSlot, tinyVersion]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step > 0) {
        setStep(current => (current - 1) as 0 | 1 | 2 | 3);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [step]);

  function toggleArea(key: GrowthAreaKey) {
    setSelectedAreas(current =>
      current.includes(key) ? current.filter(item => item !== key) : [...current, key],
    );
  }

  function pickStarter(starter: StarterHabit) {
    setHabitName(starter.name);
    setDomain(starter.domain as GrowthAreaKey);
    setTimeSlot(starter.timeSlot);
    setTinyVersion(starter.tinyVersion);
  }

  function goToStep(next: 0 | 1 | 2 | 3) {
    if (next > step) {
      void logFunnelEvent('onboarding_beat_completed', `beat_${step}`);
    }
    setStep(next);
  }

  async function handleCompleteProof(version: 'full' | 'tiny' | null) {
    setFirstWinVersion(version);
    if (version) await successHaptic();
  }

  async function handleFinish(wantsReminder: boolean) {
    if (submitting) return;
    setSubmitting(true);
    try {
      let remindersEnabled = false;
      if (wantsReminder) {
        remindersEnabled = await prepareHabitReminders().catch(() => false);
      }
      await commitOnboarding({
        selectedAreas: selectedAreas.length > 0 ? selectedAreas : ACTIVE_GROWTH_AREAS.map(area => area.key),
        habitName,
        domain: selectedAreas.includes(domain) ? domain : (selectedAreas[0] ?? 'body'),
        timeSlot,
        tinyVersion,
        firstWinVersion,
        remindersEnabled,
      });
      if (remindersEnabled) await syncHabitReminders().catch(() => undefined);
      router.replace('/(tabs)/today');
    } finally {
      setSubmitting(false);
    }
  }

  if (!hydrated) return <View style={{ flex: 1, backgroundColor: COLORS.bg }} />;

  return (
    <Screen>
      <View style={{ flex: 1 }}>
        {step > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 22 }}>
            <Pressable
              accessibilityLabel="Back"
              pressSize="icon"
              onPress={() => setStep(current => Math.max(0, current - 1) as 0 | 1 | 2 | 3)}
              style={{
                width: 44,
                height: 44,
                borderRadius: RADII.pill,
                backgroundColor: COLORS.surface,
                borderWidth: 1,
                borderColor: COLORS.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <PrototypeIcon name="back" size={18} color={COLORS.text} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <MotionProgress progress={step / 3} color={step === 3 ? COLORS.accent : COLORS.cream} />
            </View>
          </View>
        ) : null}

        {step === 0 ? <BeatHook onBegin={() => goToStep(1)} /> : null}
        {step === 1 ? (
          <BeatFocus
            selectedAreas={selectedAreas}
            onToggleArea={toggleArea}
            onNext={() => {
              if (selectedAreas.length > 0 && !selectedAreas.includes(domain)) {
                setDomain(selectedAreas[0]!);
              }
              goToStep(2);
            }}
          />
        ) : null}
        {step === 2 ? (
          <BeatAction
            selectedAreas={selectedAreas}
            habitName={habitName}
            tinyVersion={tinyVersion}
            timeSlot={timeSlot}
            onPickStarter={pickStarter}
            onChangeName={setHabitName}
            onChangeTiny={setTinyVersion}
            onChangeTime={setTimeSlot}
            onNext={() => goToStep(3)}
          />
        ) : null}
        {step === 3 ? (
          <BeatProof
            habitName={habitName}
            tinyVersion={tinyVersion}
            timeSlot={timeSlot}
            firstWinVersion={firstWinVersion}
            submitting={submitting}
            onCompleteProof={version => { void handleCompleteProof(version); }}
            onFinish={wantsReminder => { void handleFinish(wantsReminder); }}
          />
        ) : null}
      </View>
    </Screen>
  );
}
