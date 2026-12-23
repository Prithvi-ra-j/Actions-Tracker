import { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatCardioPace, HabitProof, HabitProofSpec } from '../core/habitProof';
import { BookRecord, HabitProofContext } from '../db/habitProof';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { AppTextInput as TextInput } from './AppTextInput';
import { Button } from './Button';
import { Pressable } from './Pressable';

function parsePos(raw: string): number | null {
  const clean = raw.trim();
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function HabitProofSheet({
  visible,
  habitName,
  spec,
  context,
  version,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  habitName: string;
  spec: HabitProofSpec;
  context: HabitProofContext | null;
  version: 'full' | 'tiny';
  onConfirm: (proof: HabitProof) => void;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  const lastBook = spec.askBook ? context?.lastBook ?? null : null;
  const initialVal = version === 'tiny'
    ? ''
    : spec.targetValue
      ? String(spec.targetValue)
      : context?.lastProof?.value
        ? String(context.lastProof.value)
        : '';
  const [selectedBook, setSelectedBook] = useState<BookRecord | null>(lastBook);
  const [newBookTitle, setNewBookTitle] = useState('');
  const [addingNewBook, setAddingNewBook] = useState(spec.askBook ? !lastBook : false);
  const [valueText, setValueText] = useState(initialVal);
  const [durationText, setDurationText] = useState(
    context?.lastProof?.durationMinutes ? String(context.lastProof.durationMinutes) : '',
  );
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const numericValue = parsePos(valueText);
  const numericDuration = parsePos(durationText);
  const pace = spec.askDuration ? formatCardioPace(numericValue ?? undefined, numericDuration ?? undefined, spec.unit ?? 'km') : null;
  const activeBookTitle = addingNewBook ? newBookTitle.trim() : selectedBook?.title ?? '';
  const prevPage = !addingNewBook && selectedBook ? selectedBook.currentPage : 0;
  const projectedPage = spec.kind === 'book_reading' && spec.unit === 'pages' && numericValue
    ? prevPage + Math.round(numericValue)
    : null;

  const isPartial = spec.targetValue !== null && numericValue !== null && numericValue < spec.targetValue;

  function submit() {
    setError(null);
    if (spec.askBook && !activeBookTitle) {
      setError('Pick a book or enter the title you read.');
      return;
    }
    if (spec.kind !== 'simple' && numericValue === null && !(spec.askDuration && numericDuration !== null)) {
      setError(`Enter what you actually completed${spec.unit ? ` (${spec.unit})` : ''}.`);
      return;
    }
    const proof: HabitProof = {
      kind: spec.kind,
      value: numericValue,
      unit: spec.unit,
      targetValue: spec.targetValue,
      ...(spec.askBook ? {
        bookId: !addingNewBook ? selectedBook?.id : undefined,
        bookTitle: activeBookTitle,
        previousPage: prevPage,
        currentPage: projectedPage ?? prevPage,
      } : {}),
      ...(spec.askDuration && numericDuration !== null ? { durationMinutes: numericDuration } : {}),
      ...(note.trim() ? { note: note.trim().slice(0, 240) } : {}),
      loggedAt: new Date().toISOString(),
    };
    onConfirm(proof);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.overlay }}>
        <Pressable accessibilityLabel="Close check-in" haptic={false} onPress={onCancel} style={{ flex: 1 }}><View /></Pressable>
        <View style={{ backgroundColor: COLORS.surface, borderTopLeftRadius: RADII.sheet, borderTopRightRadius: RADII.sheet, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: Math.max(insets.bottom, SPACE.lg), maxHeight: '88%' }}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8 }}>
              {spec.label}{version === 'tiny' ? ' · Tiny version' : ''}
            </Text>
            <Text style={{ ...TYPOGRAPHY.title, color: COLORS.text, marginTop: 6 }}>{habitName}</Text>
            <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4, lineHeight: 20 }}>{spec.prompt}</Text>

            {/* Continuity memory banner */}
            {context?.lastProof ? (
              <View style={{ marginTop: 12, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface2, paddingHorizontal: 12, paddingVertical: 10 }}>
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 11 }}>
                  LAST TIME{context.lastDate ? ` · ${context.lastDate}` : ''}
                </Text>
                <Text style={{ color: COLORS.cream, fontFamily: 'Geist_400Regular', fontSize: 13, marginTop: 3 }}>
                  {spec.kind === 'book_reading' && context.lastBook
                    ? `${context.lastBook.title} · stopped at page ${context.lastBook.currentPage}`
                    : `${context.lastProof.value ?? '—'} ${context.lastProof.unit ?? ''}${context.lastProof.durationMinutes ? ` · ${context.lastProof.durationMinutes} min` : ''}`}
                </Text>
              </View>
            ) : null}

            {/* Book picker for reading habits */}
            {spec.askBook ? (
              <View style={{ marginTop: 14 }}>
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 11, textTransform: 'uppercase', marginBottom: 8 }}>Which book?</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  {(context?.books ?? []).map(book => {
                    const active = !addingNewBook && selectedBook?.id === book.id;
                    return (
                      <Pressable
                        key={book.id}
                        accessibilityLabel={`${book.title}, page ${book.currentPage}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => { setSelectedBook(book); setAddingNewBook(false); }}
                        style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: RADII.pill, borderWidth: 1, borderColor: active ? COLORS.cream : COLORS.border, backgroundColor: active ? COLORS.cream : COLORS.surface2, justifyContent: 'center' }}
                      >
                        <Text style={{ color: active ? COLORS.ink : COLORS.text, fontFamily: active ? 'Geist_600SemiBold' : 'Geist_400Regular', fontSize: 13 }}>
                          {book.title} · p.{book.currentPage}
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    accessibilityLabel="Add a new book"
                    accessibilityState={{ selected: addingNewBook }}
                    onPress={() => setAddingNewBook(true)}
                    style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: RADII.pill, borderWidth: 1, borderColor: addingNewBook ? COLORS.cream : COLORS.border, backgroundColor: addingNewBook ? COLORS.selectedSurface : 'transparent', justifyContent: 'center' }}
                  >
                    <Text style={{ color: addingNewBook ? COLORS.cream : COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>+ New book</Text>
                  </Pressable>
                </View>
                {addingNewBook ? (
                  <TextInput
                    accessibilityLabel="Book title"
                    value={newBookTitle}
                    onChangeText={setNewBookTitle}
                    placeholder="e.g. Atomic Habits"
                    placeholderTextColor={COLORS.muted}
                    style={{ minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12, fontFamily: 'Geist_400Regular' }}
                  />
                ) : null}
              </View>
            ) : null}

            {/* Numeric value input + quick-adjust chips */}
            {spec.kind !== 'simple' ? (
              <View style={{ marginTop: 14 }}>
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 11, textTransform: 'uppercase', marginBottom: 8 }}>
                  Actual {spec.unit ?? 'amount'}{spec.targetValue ? ` (target: ${spec.targetValue} ${spec.unit ?? ''})` : ''}
                </Text>
                {spec.quickSteps && spec.quickSteps.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {spec.quickSteps.map(step => {
                      const active = valueText === String(step);
                      return (
                        <Pressable
                          key={step}
                          accessibilityLabel={`${step} ${spec.unit ?? ''}`}
                          accessibilityState={{ selected: active }}
                          onPress={() => setValueText(String(step))}
                          style={{ minHeight: 38, minWidth: 48, paddingHorizontal: 12, borderRadius: RADII.pill, borderWidth: 1, borderColor: active ? COLORS.cream : COLORS.border, backgroundColor: active ? COLORS.cream : COLORS.surface2, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Text style={{ color: active ? COLORS.ink : COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>
                            {step}{spec.unit === 'h' || spec.unit === 'L' ? spec.unit : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TextInput
                    accessibilityLabel={`Actual ${spec.unit ?? 'value'}`}
                    value={valueText}
                    onChangeText={setValueText}
                    keyboardType="decimal-pad"
                    placeholder={spec.targetValue ? String(spec.targetValue) : 'Enter amount'}
                    placeholderTextColor={COLORS.muted}
                    style={{ flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 14, fontFamily: 'GeistMono_500Medium', fontSize: 16 }}
                  />
                  {spec.unit ? (
                    <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 13 }}>{spec.unit}</Text>
                  ) : null}
                </View>

                {projectedPage !== null && activeBookTitle ? (
                  <Text style={{ color: COLORS.cream, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 8 }}>
                    {activeBookTitle}: p. {prevPage} → p. {projectedPage}
                  </Text>
                ) : null}
                {isPartial ? (
                  <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, marginTop: 8 }}>
                    Logged honestly · {numericValue} {spec.unit} of {spec.targetValue} {spec.unit} target. Progress counts as real.
                  </Text>
                ) : null}
              </View>
            ) : null}

            {/* Optional duration for distance cardio */}
            {spec.askDuration ? (
              <View style={{ marginTop: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 11, textTransform: 'uppercase' }}>Time (min, optional)</Text>
                  {pace ? <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 11 }}>{pace}</Text> : null}
                </View>
                <TextInput
                  accessibilityLabel="Duration in minutes"
                  value={durationText}
                  onChangeText={setDurationText}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 32"
                  placeholderTextColor={COLORS.muted}
                  style={{ minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 14, fontFamily: 'GeistMono_400Regular' }}
                />
              </View>
            ) : null}

            {/* Optional 1-line note */}
            <View style={{ marginTop: 12 }}>
              <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 11, textTransform: 'uppercase', marginBottom: 6 }}>Short note (optional)</Text>
              <TextInput
                accessibilityLabel="Short note"
                value={note}
                onChangeText={setNote}
                placeholder={spec.kind === 'book_reading' ? 'One idea worth remembering...' : 'Anything honest to remember?'}
                placeholderTextColor={COLORS.muted}
                style={{ minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12, fontFamily: 'Geist_400Regular' }}
              />
            </View>

            {error ? <Text accessibilityRole="alert" style={{ color: COLORS.accent, fontFamily: 'Geist_400Regular', marginTop: 10 }}>{error}</Text> : null}

            <View style={{ marginTop: 16, gap: 8 }}>
              <Button label="Confirm & mark done" onPress={submit} />
              <Button label="Cancel" secondary onPress={onCancel} />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
