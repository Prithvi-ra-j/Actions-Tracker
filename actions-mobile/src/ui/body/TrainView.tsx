import { View } from 'react-native';
import { COLORS } from '../../theme/colors';
import { AppText as Text } from '../AppText';
import { AppTextInput as TextInput } from '../AppTextInput';
import { STARTER_WORKOUT_TEMPLATES, ExerciseKind, formatBodyDate, getWeekday, inferExerciseKind, isKnownExercise, normalizeExerciseEntry } from '../../db/bodyTracking';
import { Button } from '../Button';
import { Pressable } from '../Pressable';
import { PrototypeIcon } from '../PrototypeIcon';
import { MotionItem } from '../MotionItem';
import { summarizePlanDayItems, WeeklyPlanEditor } from '../WeeklyPlanEditor';
import { getExerciseGuide } from '../../data/exerciseLibrary';
import { computeSessionVolume, formatCompactExerciseSummary } from '../../core/bodyVolume';
import { DAYS, Field, blankExercise, cardStyle, display, fieldLabelStyle, labelStyle, numeric } from './shared';
import type { VitalityModel } from './useVitality';

export function TrainView({
  addSet, beginEditWorkout, beginTemplate, beginWorkout, date, editingPlan, editingWorkoutId, error,
  exerciseOptions, exercisePicker, exerciseSearch, hasActiveWorkout, hasLoggedSessions, isPast, isToday,
  maxMinutes, onWorkoutFormLayout, peakDay, plan, plannedDay, recentExercises, removeSet,
  requestCancelWorkout, saveCurrentAsRoutine, savedWorkouts, saving, selectedDay,
  setActiveGuide, setDate, setEditingPlan, setError, setExerciseField, setExerciseKind, setExercisePicker,
  setExerciseSearch, setExerciseSet, setPlan, setRestPausedSeconds, setRestUntil, setSelectedDay,
  setWorkoutDraft, submitPlan, submitWorkout, todaySessions, weeklyMinutes, weeklySessionCount,
  weeklyTotalMinutes, workoutDraft,
}: VitalityModel['train']) {
  return (
    <>
      <View style={{ backgroundColor: COLORS.surface, borderRadius: 24, borderWidth: 1, borderColor: COLORS.border, padding: 18, marginBottom: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <Text style={labelStyle}>{isToday ? 'Today’s focus' : isPast ? 'Focus for this day' : 'Planned focus'}</Text>
          {hasLoggedSessions ? (
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: COLORS.selectedSurface, borderWidth: 1, borderColor: COLORS.creamMuted }}>
              <Text variant="caption" style={{ color: COLORS.cream }}>{todaySessions.length === 1 ? 'Workout logged' : 'Workouts logged'}</Text>
            </View>
          ) : plannedDay?.isRest ? (
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.border }}>
              <Text variant="caption" style={{ color: COLORS.muted }}>Rest</Text>
            </View>
          ) : plannedDay?.focus ? (
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: COLORS.accentSoft, borderWidth: 1, borderColor: COLORS.accentBorder }}>
              <Text variant="caption" style={{ color: COLORS.accent }}>Planned</Text>
            </View>
          ) : null}
        </View>
        <Text variant="title" style={{ color: COLORS.text }}>{plannedDay?.focus || (plannedDay?.isRest ? 'Rest day' : 'No workout planned')}</Text>
        <Text variant="bodySmall" style={{ color: COLORS.muted, marginTop: 6 }}>
          {(() => {
            if (plannedDay?.isRest) return 'Recovery day. Move gently if you feel like it.';
            const meta = summarizePlanDayItems(plannedDay);
            if (meta.items.length === 0) {
              return `${todaySessions.length} session${todaySessions.length === 1 ? '' : 's'} recorded ${isToday ? 'today' : 'on this day'}.`;
            }
            const names = meta.items.map(it => {
              if (it.kind === 'cardio') {
                const bits = [it.distanceKm ? `${it.distanceKm} km` : '', it.durationMinutes ? `${it.durationMinutes} min` : ''].filter(Boolean);
                return bits.length ? `${it.name} (${bits.join(' · ')})` : it.name;
              }
              return it.name;
            });
            return names.join(' · ');
          })()}
        </Text>
        <Button
          label={hasActiveWorkout ? 'Resume workout' : 'Start workout'}
          onPress={beginWorkout}
          style={{ marginTop: 16 }}
        />
        <Text style={{ ...fieldLabelStyle, marginTop: 16, marginBottom: 8 }}>Quick start</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {STARTER_WORKOUT_TEMPLATES.map(template => (
            <Pressable
              key={template.title}
              accessibilityLabel={template.title}
              hitSlop={2}
              onPress={() => beginTemplate(template.title, template.exercises)}
              style={{
                width: '48%',
                flexGrow: 1,
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: COLORS.border,
                backgroundColor: COLORS.surface2,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="bodySmall" numberOfLines={1} style={{ color: COLORS.text }}>{template.title}</Text>
            </Pressable>
          ))}
        </View>
        {savedWorkouts.length > 0 ? (
          <>
            <Text style={{ ...fieldLabelStyle, marginTop: 12, marginBottom: 8 }}>Saved routines</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {savedWorkouts.map(routine => (
                <Pressable
                  key={routine.title}
                  accessibilityLabel={`Start saved routine ${routine.title}`}
                  onPress={() => beginTemplate(routine.title, routine.exercises)}
                  style={{
                    width: '48%',
                    flexGrow: 1,
                    minHeight: 46,
                    paddingHorizontal: 14,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: COLORS.creamMuted,
                    backgroundColor: COLORS.surface2,
                    justifyContent: 'center',
                  }}
                >
                  <Text variant="itemTitle" numberOfLines={1} style={{ color: COLORS.cream }}>{routine.title}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
        <Button label={editingPlan ? 'Close weekly routine' : 'Plan your week'} secondary onPress={() => {
          setEditingPlan(value => !value);
          setSelectedDay(getWeekday(date));
          setError(null);
        }} style={{ marginTop: 12 }} />
      </View>

      {editingPlan ? (
        <WeeklyPlanEditor
          plan={plan}
          selectedDay={selectedDay}
          onSelectDay={setSelectedDay}
          onChangePlan={setPlan}
          onSave={() => void submitPlan()}
          saving={saving}
          recentExercises={recentExercises}
          savedRoutines={savedWorkouts}
        />
      ) : null}

      {weeklyMinutes.some(day => day.minutes > 0) ? (
        <View style={{ ...cardStyle, marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 16 }}>
            <View>
              <Text style={labelStyle}>Last 7 days</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6 }}>
                <Text variant="metric" style={{ color: COLORS.text }}>{weeklyTotalMinutes}</Text>
                <Text variant="dataLabel" style={{ color: COLORS.muted }}>min · {weeklySessionCount} {weeklySessionCount === 1 ? 'session' : 'sessions'}</Text>
              </View>
            </View>
            {peakDay.minutes > 0 ? (
              <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: COLORS.accentSoft, borderWidth: 1, borderColor: COLORS.accentBorder }}>
                <Text variant="dataLabel" style={{ color: COLORS.accent }}>
                  Best {DAYS[getWeekday(peakDay.date)]?.slice(0, 3)} · {peakDay.minutes} min
                </Text>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            {weeklyMinutes.map(day => {
              const ratio = day.minutes > 0 ? Math.max(0.14, day.minutes / maxMinutes) : 0;
              const isPeak = day.minutes > 0 && day.minutes === peakDay.minutes;
              const isSelected = day.date === date;
              return (
                <Pressable
                  key={day.date}
                  accessibilityLabel={`${DAYS[getWeekday(day.date)] ?? day.date}: ${day.minutes} minutes`}
                  onPress={() => setDate(day.date)}
                  style={{ flex: 1, alignItems: 'center', gap: 6 }}
                >
                  <Text variant="dataLabel" style={{ color: day.minutes > 0 ? COLORS.text : COLORS.muted, opacity: day.minutes > 0 ? 1 : 0.7, fontVariant: ['tabular-nums'] }}>
                    {day.minutes > 0 ? `${day.minutes}` : '0'}
                  </Text>
                  <View style={{ width: '100%', maxWidth: 26, height: 84, borderRadius: 13, backgroundColor: COLORS.surface2, overflow: 'hidden', justifyContent: 'flex-end', borderWidth: isSelected ? 1 : 0, borderColor: COLORS.creamMuted }}>
                    {ratio > 0 ? (
                      <View style={{ width: '100%', height: `${Math.round(ratio * 100)}%`, borderRadius: 13, backgroundColor: isPeak ? COLORS.accent : COLORS.cream }} />
                    ) : null}
                  </View>
                  <Text variant="chip" style={{ color: isSelected ? COLORS.text : COLORS.muted }}>
                    {DAYS[getWeekday(day.date)]?.slice(0, 1) ?? ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {workoutDraft ? (
        <View
          style={cardStyle}
          onLayout={onWorkoutFormLayout}
        >
          <Text style={{ ...labelStyle, marginBottom: 12 }}>{editingWorkoutId ? 'EDIT WORKOUT' : 'CAPTURE WORKOUT'}</Text>
          <Field label="Workout name" value={workoutDraft.title} onChange={value => setWorkoutDraft(current => current ? { ...current, title: value } : current)} placeholder="e.g. Push day" />
          {editingWorkoutId ? (
            <Field label="Duration in minutes (optional)" value={workoutDraft.durationMinutes} onChange={value => setWorkoutDraft(current => current ? { ...current, durationMinutes: value } : current)} keyboardType="decimal-pad" />
          ) : null}
          <Text variant="itemTitle" style={{ color: COLORS.text, marginVertical: 10 }}>Exercises</Text>
          {workoutDraft.exercises.map((exercise, index) => (
            <View key={index} style={{ borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 14, marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                <Text style={fieldLabelStyle}>Exercise {index + 1}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {isKnownExercise(exercise.name) ? (
                    <View
                      accessible
                      accessibilityLabel={`${exercise.name} type: ${exercise.kind}`}
                      style={{ minHeight: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}
                    >
                      <Text variant="caption" style={{ color: COLORS.muted, textTransform: 'capitalize' }}>{exercise.kind}</Text>
                    </View>
                  ) : (
                    <Pressable
                      accessibilityLabel={`Switch exercise ${index + 1} type, currently ${exercise.kind}`}
                      hitSlop={2}
                      onPress={() => {
                        const order: ExerciseKind[] = ['strength', 'bodyweight', 'cardio'];
                        const next = order[(order.indexOf(exercise.kind) + 1) % order.length]!;
                        setExerciseKind(index, next);
                      }}
                      style={{ minHeight: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}
                    >
                      <Text variant="caption" style={{ color: COLORS.muted, textTransform: 'capitalize' }}>{exercise.kind}</Text>
                    </Pressable>
                  )}
                  <Pressable
                    accessibilityLabel={`Form guide for ${exercise.name || `exercise ${index + 1}`}`}
                    hitSlop={2}
                    onPress={() => setActiveGuide(getExerciseGuide(exercise.name, exercise.kind))}
                    style={{ minHeight: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: COLORS.accentSoft, borderWidth: 1, borderColor: COLORS.accentBorder, justifyContent: 'center' }}
                  >
                    <Text variant="chip" style={{ color: COLORS.accent }}>Guide</Text>
                  </Pressable>
                </View>
              </View>
              <Field label="Exercise name" value={exercise.name} onChange={value => setExerciseField(index, 'name', value)} />
              <Button label="Browse exercises" secondary onPress={() => { setExercisePicker(exercisePicker === index ? null : index); setExerciseSearch(''); }} style={{ marginBottom: 10 }} />
              {exercisePicker === index ? (
                <View style={{ backgroundColor: COLORS.surface2, borderRadius: 16, padding: 10, marginBottom: 10 }}>
                  <Field label="Search movements" value={exerciseSearch} onChange={setExerciseSearch} />
                  {exerciseOptions.map(name => (
                    <View key={name} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: COLORS.border }}>
                      <Pressable accessibilityRole="button" onPress={() => { setExerciseField(index, 'name', name); setExercisePicker(null); }} style={{ flex: 1, minHeight: 46, justifyContent: 'center' }}>
                        <Text style={{ color: COLORS.text }}>{name}{recentExercises.includes(name) ? ' · Recent' : ''}</Text>
                      </Pressable>
                      <Pressable
                        accessibilityLabel={`How to do ${name}`}
                        hitSlop={2}
                        onPress={() => setActiveGuide(getExerciseGuide(name, inferExerciseKind(name)))}
                        style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' }}
                      >
                        <Text variant="chip" style={{ color: COLORS.accent }}>Info</Text>
                      </Pressable>
                    </View>
                  ))}
                  {exerciseOptions.length === 0 ? <Text style={{ color: COLORS.muted, padding: 8 }}>No matching movement. You can enter a custom name.</Text> : null}
                </View>
              ) : null}
              {exercise.kind === 'cardio' ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Field label="Time (min, optional)" value={exercise.durationMinutes} onChange={value => setExerciseField(index, 'durationMinutes', value)} keyboardType="decimal-pad" />
                  <Field label="Distance (km, optional)" value={exercise.distanceKm} onChange={value => setExerciseField(index, 'distanceKm', value)} keyboardType="decimal-pad" />
                </View>
              ) : (
                <>
                  {exercise.kind === 'bodyweight' && /\b(plank|hang|wall sit|hollow|hold|bridge hold)\b/i.test(exercise.name) ? (
                    <Field label="Hold per set (sec, optional)" value={exercise.holdSeconds} onChange={value => setExerciseField(index, 'holdSeconds', value)} keyboardType="number-pad" />
                  ) : null}
                  <View style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, gap: 8 }}>
                      <Text style={{ ...fieldLabelStyle, width: 34 }}>Set</Text>
                      <Text style={{ ...fieldLabelStyle, flex: 1 }}>{exercise.kind === 'bodyweight' ? 'Reps' : 'Reps'}</Text>
                      {exercise.kind === 'strength' ? <Text style={{ ...fieldLabelStyle, flex: 1 }}>kg</Text> : null}
                      <View style={{ width: 40 }} />
                    </View>
                    {exercise.setRows.map((set, setIndex) => (
                      <View
                        key={setIndex}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 8,
                          backgroundColor: set.completed ? COLORS.selectedSurface : COLORS.surface2,
                          borderRadius: 12,
                          paddingHorizontal: 8,
                          paddingVertical: 6,
                          opacity: set.completed ? 0.78 : 1,
                        }}
                      >
                        <Text variant="caption" style={{ width: 34, color: set.completed ? COLORS.muted : COLORS.text }}>
                          {setIndex + 1}
                        </Text>
                        <TextInput
                          accessibilityLabel={`Set ${setIndex + 1} reps`}
                          value={set.reps}
                          onChangeText={value => setExerciseSet(index, setIndex, 'reps', value)}
                          keyboardType="number-pad"
                          placeholder="—"
                          placeholderTextColor={COLORS.muted}
                          style={{
                            flex: exercise.kind === 'strength' ? 1 : 0,
                            width: exercise.kind === 'strength' ? undefined : 112,
                            minHeight: 44,
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: COLORS.border,
                            backgroundColor: COLORS.bg,
                            color: COLORS.text,
                            paddingHorizontal: 10,
                            textAlign: exercise.kind === 'strength' ? 'left' : 'center',
                            fontVariant: ['tabular-nums'],
                          }}
                        />
                        {exercise.kind === 'strength' ? (
                          <TextInput
                            accessibilityLabel={`Set ${setIndex + 1} weight in kg`}
                            value={set.weight}
                            onChangeText={value => setExerciseSet(index, setIndex, 'weight', value)}
                            keyboardType="decimal-pad"
                            placeholder="0"
                            placeholderTextColor={COLORS.muted}
                            style={{
                              flex: 1,
                              minHeight: 44,
                              borderRadius: 10,
                              borderWidth: 1,
                              borderColor: COLORS.border,
                              backgroundColor: COLORS.bg,
                              color: COLORS.text,
                              paddingHorizontal: 10,
                            }}
                          />
                        ) : null}
                        <Pressable
                          accessibilityLabel={set.completed ? `Mark set ${setIndex + 1} incomplete` : `Mark set ${setIndex + 1} done`}
                          accessibilityState={{ checked: Boolean(set.completed) }}
                          onPress={() => {
                            const completed = !set.completed;
                            setWorkoutDraft(current => current ? ({ ...current, exercises: current.exercises.map((item, i) => i === index ? { ...item, setRows: item.setRows.map((row, r) => r === setIndex ? { ...row, completed } : row) } : item) }) : current);
                            if (completed) {
                              setRestPausedSeconds(null);
                              setRestUntil(Date.now() + 90000);
                            }
                          }}
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 20,
                            borderWidth: 1.5,
                            borderColor: set.completed ? COLORS.accent : COLORS.muted,
                            backgroundColor: set.completed ? COLORS.accent : 'transparent',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {set.completed ? <PrototypeIcon name="check" size={18} color={COLORS.onAccent} /> : null}
                        </Pressable>
                      </View>
                    ))}
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 10 }}>
                      <Pressable
                        accessibilityLabel={`Remove last set from exercise ${index + 1}`}
                        disabled={exercise.setRows.length <= 1}
                        onPress={() => removeSet(index)}
                        style={{
                          flex: 1,
                          minHeight: 44,
                          borderRadius: 14,
                          borderWidth: 1,
                          borderColor: COLORS.border,
                          backgroundColor: COLORS.surface2,
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: exercise.setRows.length <= 1 ? 0.4 : 1,
                        }}
                      >
                        <Text variant="itemTitle" style={{ color: COLORS.text }}>− Remove set</Text>
                      </Pressable>
                      <Pressable
                        accessibilityLabel={`Add set to exercise ${index + 1}`}
                        onPress={() => addSet(index)}
                        style={{
                          flex: 1,
                          minHeight: 44,
                          borderRadius: 14,
                          borderWidth: 1,
                          borderColor: COLORS.creamMuted,
                          backgroundColor: COLORS.surface2,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text variant="itemTitle" style={{ color: COLORS.cream }}>+ Add set</Text>
                      </Pressable>
                    </View>
                  </View>
                </>
              )}
              {workoutDraft.exercises.length > 1 ? (
                <Pressable
                  accessibilityLabel={`Remove exercise ${index + 1}`}
                  onPress={() => setWorkoutDraft(current => current ? { ...current, exercises: current.exercises.filter((_, itemIndex) => itemIndex !== index) } : current)}
                  style={{ alignSelf: 'flex-end', minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, marginBottom: 4 }}
                >
                  <PrototypeIcon name="trash" size={14} color={COLORS.danger} />
                  <Text variant="caption" style={{ color: COLORS.danger }}>Remove exercise</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          <Button label="Add exercise" secondary onPress={() => setWorkoutDraft(current => current ? { ...current, exercises: [...current.exercises, blankExercise()] } : current)} style={{ marginBottom: 12 }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Mark as a PR attempt" accessibilityState={{ checked: workoutDraft.isBenchmarkAttempt }} onPress={() => setWorkoutDraft(current => current ? { ...current, isBenchmarkAttempt: !current.isBenchmarkAttempt } : current)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: COLORS.border, backgroundColor: workoutDraft.isBenchmarkAttempt ? COLORS.cream : COLORS.surface, alignItems: 'center', justifyContent: 'center' }}>
              {workoutDraft.isBenchmarkAttempt ? <Text style={{ color: COLORS.ink }}>✓</Text> : null}
            </View>
            <Text style={{ color: COLORS.text }}>Personal record attempt</Text>
          </Pressable>
          <Field label="Notes (optional)" value={workoutDraft.notes} onChange={value => setWorkoutDraft(current => current ? { ...current, notes: value } : current)} multiline />
          {error ? (
            <Text variant="bodySmall" accessibilityRole="alert" style={{ color: COLORS.accent, marginBottom: 10 }}>
              {error}
            </Text>
          ) : null}
          <Button label={saving ? 'Saving…' : editingWorkoutId ? 'Save changes' : 'Save workout'} disabled={saving} onPress={() => void submitWorkout()} />
          {!editingWorkoutId ? (
            <Button label="Save as routine" secondary disabled={saving} onPress={() => void saveCurrentAsRoutine()} style={{ marginTop: 8 }} />
          ) : null}
          <Pressable accessibilityLabel="Cancel workout" onPress={requestCancelWorkout} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 10 }}>
            <Text variant="itemTitle" style={{ color: COLORS.muted }}>Cancel workout</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>Workouts · {formatBodyDate(date)}</Text>
      {todaySessions.length === 0 ? <View style={cardStyle}><Text style={{ color: COLORS.muted }}>No workouts recorded for this day yet.</Text></View> : todaySessions.map((session, index) => {
        const exercises = (Array.isArray(session.exercises) ? session.exercises : []).map(ex => normalizeExerciseEntry(ex));
        const setCount = exercises.reduce((count, exercise) => count + exercise.sets, 0);
        const mins = numeric(session.durationMinutes ?? session.minutes);
        const totalVolume = computeSessionVolume(exercises);
        return (
          <MotionItem key={session.id} index={index} style={{ ...cardStyle, padding: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text variant="title" style={{ color: COLORS.text }}>{session.title || 'Workout'}</Text>
                <Text variant="dataLabel" style={{ color: COLORS.muted, marginTop: 4 }}>{formatBodyDate(session.date)}</Text>
              </View>
              {session.isBenchmarkAttempt ? (
                <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: COLORS.accentSoft, borderWidth: 1, borderColor: COLORS.accentBorder }}>
                  <Text variant="caption" style={{ color: COLORS.accent }}>Benchmark</Text>
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, marginBottom: 12 }}>
              <View style={{ flex: 1, backgroundColor: COLORS.surface2, borderRadius: 14, padding: 10 }}>
                <Text style={fieldLabelStyle}>Time</Text>
                <Text variant="mono" style={{ color: COLORS.text, marginTop: 4 }}>{mins ? `${mins} min` : '—'}</Text>
              </View>
              <View style={{ flex: 1, backgroundColor: COLORS.surface2, borderRadius: 14, padding: 10 }}>
                <Text style={fieldLabelStyle}>{setCount ? 'SETS' : 'ITEMS'}</Text>
                <Text variant="mono" style={{ color: COLORS.text, marginTop: 4 }}>{setCount || exercises.length}</Text>
              </View>
              <View style={{ flex: 1, backgroundColor: COLORS.surface2, borderRadius: 14, padding: 10 }}>
                <Text style={fieldLabelStyle}>{totalVolume > 0 ? 'VOLUME' : 'TYPE'}</Text>
                <Text variant="mono" style={{ color: COLORS.text, marginTop: 4 }}>{totalVolume > 0 ? `${totalVolume.toLocaleString('en-US')} kg` : 'Mixed'}</Text>
              </View>
            </View>

            {exercises.length ? (
              <View style={{ borderTopWidth: 1, borderTopColor: COLORS.border }}>
                {exercises.map((exercise, exIndex) => {
                  const compact = formatCompactExerciseSummary(exercise);
                  return (
                    <Pressable
                      key={`${session.id}-${exIndex}`}
                      accessibilityLabel={`View guide for ${exercise.name}`}
                      onPress={() => setActiveGuide(getExerciseGuide(exercise.name, exercise.kind))}
                      style={{
                        minHeight: 50,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        borderBottomWidth: exIndex === exercises.length - 1 ? 0 : 1,
                        borderBottomColor: COLORS.border,
                        paddingVertical: 8,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text variant="bodySmall" numberOfLines={1} style={{ color: COLORS.text }}>{exercise.name}</Text>
                        <Text variant="caption" numberOfLines={1} style={{ color: COLORS.muted, marginTop: 2 }}>{compact}</Text>
                      </View>
                      <PrototypeIcon name="forward" size={14} color={COLORS.muted} />
                    </Pressable>
                  );
                })}
              </View>
            ) : display(session.detail) ? (
              <Text style={{ color: COLORS.muted, marginTop: 4 }}>{display(session.detail)}</Text>
            ) : null}

            {session.notes ? <Text variant="bodySmall" style={{ color: COLORS.muted, marginTop: 10, fontStyle: 'italic' }}>“{session.notes}”</Text> : null}
            <Button label="Edit workout" secondary onPress={() => beginEditWorkout(session)} style={{ marginTop: 12 }} />
          </MotionItem>
        );
      })}
    </>
  );
}
