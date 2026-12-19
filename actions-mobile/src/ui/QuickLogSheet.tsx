import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseQuickLog, QuickLogKind } from '../core/parseQuickLog';
import { notifyActivityChanged } from '../core/dataEvents';
import { GROWTH_AREAS } from '../data/growthAreas';
import { recordQuickLog } from '../db/recordQuickLog';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { AppText as Text } from './AppText';
import { AppTextInput as TextInput } from './AppTextInput';
import { Button } from './Button';
import { Pressable } from './Pressable';
import { PrototypeIcon, PrototypeIconName } from './PrototypeIcon';

const choices: { kind: QuickLogKind; label: string; icon: PrototypeIconName }[] = [
  { kind: 'workout', label: 'Workout', icon: 'body' },
  { kind: 'meal', label: 'Meal', icon: 'meal' },
  { kind: 'water', label: 'Water', icon: 'water' },
  { kind: 'sleep', label: 'Sleep', icon: 'sleep' },
  { kind: 'reading', label: 'Reading', icon: 'learning' },
  { kind: 'note', label: 'Note', icon: 'note' },
];

export function QuickLogSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [input, setInput] = useState('');
  const [kind, setKind] = useState<QuickLogKind | null>(null);
  const [text, setText] = useState('');
  const [value, setValue] = useState('');
  const [axis, setAxis] = useState('discipline');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const parsed = parseQuickLog(input);

  function close() {
    if (saving) return;
    setInput(''); setKind(null); setText(''); setValue(''); setError('');
    onClose();
  }

  function review(selected: QuickLogKind, useParsed = false) {
    setKind(selected);
    setText(useParsed ? parsed.raw : '');
    setValue(useParsed && parsed.value !== null ? String(parsed.value) : '');
    setError('');
  }

  async function save() {
    if (!kind || !text.trim() || saving) return;
    const numeric = value.trim() ? Number(value) : null;
    if (numeric !== null && (!Number.isFinite(numeric) || numeric < 0)) { setError('Enter a non-negative number.'); return; }
    const unit = kind === 'water' ? 'ml' : kind === 'sleep' ? 'h' : kind === 'workout' ? 'min' : kind === 'reading' ? 'pages' : kind === 'run' || kind === 'walk' ? 'km' : null;
    setSaving(true); setError('');
    try {
      await recordQuickLog({ kind, text, value: numeric, unit, axis });
      notifyActivityChanged();
      setInput(''); setKind(null); setText(''); setValue('');
      onClose();
    } catch { setError('Could not save. Please try again.'); } finally { setSaving(false); }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.overlay }}>
        <Pressable accessibilityLabel="Close quick log" onPress={close} style={{ flex: 1 }}><View /></Pressable>
        <View accessibilityViewIsModal style={{ backgroundColor: COLORS.surface, borderTopLeftRadius: RADII.sheet, borderTopRightRadius: RADII.sheet, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: SPACE.screen, paddingTop: SPACE.sm, paddingBottom: Math.max(insets.bottom, SPACE.screen), maxHeight: '85%' }}>
          <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: COLORS.border, alignSelf: 'center', marginBottom: 16 }} />
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 12 }}>{kind ? `Review · ${kind}` : 'Quick log · On device'}</Text>
            {!kind ? <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {choices.map(choice => <Pressable key={choice.kind} accessibilityLabel={choice.label} onPress={() => review(choice.kind)} style={{ width: '31%', minHeight: 88, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface2, padding: 12, justifyContent: 'space-between' }}><PrototypeIcon name={choice.icon} color={COLORS.text} size={22} /><Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>{choice.label}</Text></Pressable>)}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, borderRadius: 27, paddingLeft: 16, paddingRight: 4, backgroundColor: COLORS.bg }}>
                <TextInput value={input} onChangeText={setInput} accessibilityLabel="Quick log text" placeholder="Type to log... e.g. ran 3k" placeholderTextColor={COLORS.muted} style={{ flex: 1, minHeight: 52, color: COLORS.text, fontFamily: 'Geist_400Regular' }} />
                <Pressable accessibilityLabel="Review quick log" disabled={!input.trim()} onPress={() => review(parsed.kind, true)} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center', opacity: input.trim() ? 1 : 0.5 }}><PrototypeIcon name="up" color={COLORS.ink} size={20} /></Pressable>
              </View>
              <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 12, marginBottom: 4 }}>Reads as · {parsed.summary}</Text>
            </> : <>
              <TextInput value={text} onChangeText={setText} accessibilityLabel="Entry description" placeholder="What did you do?" placeholderTextColor={COLORS.muted} style={{ minHeight: 52, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, paddingHorizontal: 14, marginBottom: 8, backgroundColor: COLORS.bg }} />
              {!['meal', 'note'].includes(kind) ? <TextInput value={value} onChangeText={setValue} accessibilityLabel="Amount" keyboardType="decimal-pad" placeholder={kind === 'water' ? 'Amount in ml (optional)' : kind === 'sleep' ? 'Hours (optional)' : kind === 'reading' ? 'Pages (optional)' : kind === 'run' || kind === 'walk' ? 'Kilometres (optional)' : 'Minutes (optional)'} placeholderTextColor={COLORS.muted} style={{ minHeight: 52, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, paddingHorizontal: 14, marginBottom: 8, backgroundColor: COLORS.bg }} /> : null}
              {kind === 'note' ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{GROWTH_AREAS.map(area => <Pressable key={area.key} accessibilityLabel={area.label} accessibilityState={{ selected: axis === area.key }} onPress={() => setAxis(area.key)} style={{ minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: axis === area.key ? COLORS.cream : COLORS.border, backgroundColor: axis === area.key ? COLORS.cream : 'transparent', paddingHorizontal: 12, justifyContent: 'center' }}><Text style={{ color: axis === area.key ? COLORS.ink : COLORS.text }}>{area.label}</Text></Pressable>)}</View> : null}
              {error ? <Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: 8 }}>{error}</Text> : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}><View style={{ flex: 1 }}><Button label="Back" secondary disabled={saving} onPress={() => setKind(null)} /></View><View style={{ flex: 1 }}><Button label={saving ? 'Saving...' : 'Save'} disabled={saving || !text.trim()} onPress={() => void save()} /></View></View>
            </>}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}