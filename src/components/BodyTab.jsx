import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { localDateStr } from '../helpers/dateHelpers.js';
import { getSetting, setSetting } from '../database/settingsRepository.js';
import {
  addFoodEntry,
  deleteFoodEntry,
  getFoodEntriesForDate,
  getRecentFoodEntries,
  getWeeklyWorkoutPlan,
  getWorkoutSessionsForDate,
  saveWeeklyWorkoutPlan,
  saveWorkoutSession,
} from '../database/bodyTrackingRepository.js';
import { Button } from './ui/Buttons.jsx';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TARGET_FIELDS = [
  ['calories', 'Calories', 'kcal'],
  ['protein', 'Protein', 'g'],
  ['carbs', 'Carbohydrates', 'g'],
  ['fat', 'Fat', 'g'],
  ['fiber', 'Fiber', 'g'],
  ['sodium', 'Sodium', 'mg'],
];

const inputStyle = {
  width: '100%',
  minHeight: '48px',
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderRadius: 'var(--r-control)',
  background: 'var(--s2)',
  color: 'var(--tx)',
  border: '1px solid var(--hairline)',
  font: 'inherit',
};

function Field({ label, value, onChange, type = 'text', min, step, inputMode, required = false, ...props }) {
  return (
    <label style={{ minWidth: 0, display: 'grid', gap: '6px', color: 'var(--mu)', fontSize: '13px' }}>
      {label}
      <input
        type={type}
        value={value}
        onChange={event => onChange(event.target.value)}
        min={min}
        step={step}
        inputMode={inputMode}
        required={required}
        style={inputStyle}
        {...props}
      />
    </label>
  );
}

function sumEntries(entries, field) {
  return entries.reduce((total, entry) => total + Number(entry[field] || 0), 0);
}

function parseTargets(raw) {
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Saved nutrition targets have an invalid format.');
  }
  const targets = {};
  for (const [key] of TARGET_FIELDS) {
    const value = parsed[key];
    if (value === null || value === undefined) continue;
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`Saved ${key} target is invalid.`);
    }
    targets[key] = value;
  }
  return targets;
}

function emptyFoodForm(date) {
  return {
    date,
    name: '',
    meal: 'Snack',
    serving: '',
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
    fiber: '',
    sodium: '',
  };
}

function blankExercise() {
  return { name: '', sets: '', reps: '', weight: '' };
}

function Metric({ label, value, unit, target }) {
  const progress = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : null;
  return (
    <div style={{
      minWidth: 0,
      padding: '14px',
      background: 'var(--s1)',
      border: '1px solid var(--hairline)',
      borderRadius: 'var(--r-container)',
    }}>
      <div style={{ color: 'var(--mu)', fontSize: '12px' }}>{label}</div>
      <div style={{ marginTop: '6px', fontSize: '20px', fontWeight: 700, overflowWrap: 'anywhere' }}>
        {Math.round(value * 10) / 10}<span style={{ marginLeft: '4px', fontSize: '12px', fontWeight: 500, color: 'var(--mu)' }}>{unit}</span>
      </div>
      {target > 0 && (
        <>
          <div style={{ marginTop: '4px', color: 'var(--mu)', fontSize: '12px' }}>of {target} {unit}</div>
          <div
            role="progressbar"
            aria-label={`${label} progress`}
            aria-valuemin={0}
            aria-valuemax={target}
            aria-valuenow={Math.min(value, target)}
            style={{ height: '5px', marginTop: '8px', overflow: 'hidden', borderRadius: '4px', background: 'var(--s2)' }}
          >
            <div style={{ width: `${progress}%`, height: '100%', background: 'var(--ac)' }} />
          </div>
          <span style={{ display: 'block', marginTop: '4px', color: 'var(--mu)', fontSize: '11px' }}>{progress}% of your target</span>
        </>
      )}
    </div>
  );
}

export default function BodyTab({ onClose, onRefreshScores }) {
  const [date, setDate] = useState(localDateStr());
  const [section, setSection] = useState('overview');
  const [foodEntries, setFoodEntries] = useState([]);
  const [recentFoods, setRecentFoods] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [plan, setPlan] = useState(null);
  const [targets, setTargets] = useState({});
  const [targetForm, setTargetForm] = useState({});
  const [editingTargets, setEditingTargets] = useState(false);
  const [foodForm, setFoodForm] = useState(() => emptyFoodForm(localDateStr()));
  const [workoutForm, setWorkoutForm] = useState(null);
  const [selectedDay, setSelectedDay] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [foods, recent, workouts, weeklyPlan, savedTargets] = await Promise.all([
        getFoodEntriesForDate(date),
        getRecentFoodEntries(),
        getWorkoutSessionsForDate(date),
        getWeeklyWorkoutPlan(),
        getSetting('bodyNutritionTargets'),
      ]);
      setFoodEntries(foods);
      setRecentFoods(recent);
      setSessions(workouts);
      setPlan(weeklyPlan);
      setTargets(parseTargets(savedTargets));
      return true;
    } catch (loadError) {
      console.error('[BodyTab] Could not load tracking data:', loadError);
      setError('Your tracking data could not be loaded. Please retry.');
      return false;
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    setFoodForm(previous => ({ ...previous, date }));
    loadData();
  }, [date, loadData]);

  const totals = useMemo(() => Object.fromEntries(
    TARGET_FIELDS.map(([key]) => [key, sumEntries(foodEntries, key)])
  ), [foodEntries]);

  const currentWeekday = new Date(`${date}T12:00:00`).getDay();
  const currentPlanDay = plan?.days?.[currentWeekday];

  function showSection(nextSection) {
    setError('');
    setNotice('');
    setSection(nextSection);
  }

  function updatePlanDay(field, value) {
    setPlan(previous => ({
      ...previous,
      days: previous.days.map((day, index) => index === selectedDay ? { ...day, [field]: value } : day),
    }));
  }

  function beginWorkout() {
    const plannedDay = plan?.days?.[currentWeekday];
    setWorkoutForm({
      date,
      title: plannedDay?.focus || '',
      durationMinutes: '',
      notes: '',
      isBenchmarkAttempt: false,
      exercises: plannedDay?.exercises?.length
        ? plannedDay.exercises.map(name => ({ ...blankExercise(), name }))
        : [blankExercise()],
    });
    showSection('workout');
  }

  async function handleFoodSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await addFoodEntry(foodForm);
      setFoodForm(emptyFoodForm(date));
      const loaded = await loadData();
      setSection('overview');
      setNotice(loaded ? 'Food entry saved.' : 'Food entry saved, but your totals could not refresh.');
    } catch (saveError) {
      console.error('[BodyTab] Could not save food entry:', saveError);
      setError(saveError.message || 'Food entry could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function repeatFood(entry) {
    setError('');
    setNotice('');
    try {
      await addFoodEntry({ ...entry, date });
      const loaded = await loadData();
      setNotice(loaded
        ? `${entry.name} added to ${date}.`
        : `${entry.name} was saved, but your totals could not refresh.`);
    } catch (saveError) {
      console.error('[BodyTab] Could not repeat food entry:', saveError);
      setError('That food entry could not be added. Please retry.');
    }
  }

  async function handleDeleteFood(id) {
    setError('');
    setNotice('');
    try {
      await deleteFoodEntry(id);
      const loaded = await loadData();
      setNotice(loaded ? 'Food entry removed.' : 'Food entry removed, but your totals could not refresh.');
    } catch (deleteError) {
      console.error('[BodyTab] Could not delete food entry:', deleteError);
      setError('Food entry could not be removed. Please retry.');
    }
  }

  async function handleTargetSubmit(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const nextTargets = {};
      for (const [key, label] of TARGET_FIELDS) {
        const value = targetForm[key];
        if (value === '' || value === undefined) continue;
        const numeric = Number(value);
        if (!Number.isFinite(numeric) || numeric < 0) throw new Error(`${label} target must be a non-negative number.`);
        nextTargets[key] = numeric;
      }
      await setSetting('bodyNutritionTargets', JSON.stringify(nextTargets));
      setTargets(nextTargets);
      setEditingTargets(false);
      setNotice('Personal targets saved.');
    } catch (saveError) {
      console.error('[BodyTab] Could not save nutrition targets:', saveError);
      setError(saveError.message || 'Nutrition targets could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function handlePlanSubmit(event) {
    event.preventDefault();
    if (saving || !plan) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const normalizedPlan = {
        ...plan,
        days: plan.days.map(day => ({
          ...day,
          exercises: typeof day.exercises === 'string'
            ? day.exercises.split('\n')
            : day.exercises,
        })),
      };
      setPlan(await saveWeeklyWorkoutPlan(normalizedPlan));
      setSection('overview');
      setNotice('Weekly routine saved.');
    } catch (saveError) {
      console.error('[BodyTab] Could not save workout plan:', saveError);
      setError(saveError.message || 'Weekly routine could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function handleWorkoutSubmit(event) {
    event.preventDefault();
    if (saving || !workoutForm) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const session = await saveWorkoutSession(workoutForm);
      const loaded = await loadData();
      setSection('overview');
      let savedNotice = loaded
        ? 'Workout saved and added to your Body activity.'
        : 'Workout saved, but your tracking data could not refresh.';
      try {
        await onRefreshScores?.();
      } catch (refreshError) {
        console.error('[BodyTab] Workout saved, but score refresh failed:', refreshError);
        savedNotice = 'Workout saved. Your Body score could not refresh yet.';
      }
      setNotice(savedNotice);
      setWorkoutForm(null);
      return session;
    } catch (saveError) {
      console.error('[BodyTab] Could not save workout:', saveError);
      setError(saveError.message || 'Workout could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  const pageStyle = { padding: '0 14px 28px', display: 'flex', flexDirection: 'column', gap: '18px' };
  const cardStyle = { padding: '16px', background: 'var(--s1)', border: '1px solid var(--hairline)', borderRadius: 'var(--r-container)' };
  const formGrid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap: '12px' };

  return (
    <div style={pageStyle}>
      <button
        type="button"
        onClick={onClose}
        style={{ minHeight: '44px', alignSelf: 'flex-start', padding: '0 10px', border: 0, borderRadius: 'var(--r-control)', background: 'transparent', color: 'var(--ac)', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}
      >
        Back to Today
      </button>
      {error && <p role="alert" style={{ margin: 0, color: 'var(--danger)' }}>{error}</p>}
      {notice && <p role="status" style={{ margin: 0, color: 'var(--tx)' }}>{notice}</p>}
      {loading && <p role="status" style={{ margin: 0, color: 'var(--mu)' }}>Loading your Body tracker…</p>}

      {section === 'overview' && (
        <>
          <section aria-labelledby="body-overview-title" style={{ display: 'grid', gap: '12px' }}>
            <div>
              <h2 id="body-overview-title" style={{ margin: 0, fontSize: '22px' }}>Food &amp; training</h2>
              <p style={{ margin: '6px 0 0', color: 'var(--mu)', lineHeight: 1.5 }}>
                Track what you eat and the workouts you choose. Entries stay on this device.
              </p>
            </div>
            <Field label="Tracking date" type="date" value={date} onChange={setDate} required />
            <div style={{ ...formGrid, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
              <Button type="button" onClick={() => { setFoodForm(emptyFoodForm(date)); showSection('food'); }}>Log food</Button>
              <Button type="button" variant="secondary" onClick={beginWorkout}>Log workout</Button>
            </div>
            <Button type="button" variant="secondary" onClick={() => showSection('plan')}>Plan your week</Button>
          </section>

          <section aria-labelledby="nutrition-title" style={{ display: 'grid', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h3 id="nutrition-title" style={{ margin: 0, fontSize: '17px' }}>Nutrition totals</h3>
              <button
                type="button"
                onClick={() => {
                  setTargetForm(Object.fromEntries(TARGET_FIELDS.map(([key]) => [key, targets[key] ?? ''])));
                  setEditingTargets(value => !value);
                  setError('');
                }}
                style={{ minHeight: '44px', padding: '0 10px', border: 0, borderRadius: 'var(--r-control)', background: 'transparent', color: 'var(--ac)', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}
              >
                {editingTargets ? 'Close targets' : 'Set personal targets'}
              </button>
            </div>
            <p style={{ margin: 0, color: 'var(--mu)', fontSize: '13px', lineHeight: 1.5 }}>
              Targets are optional and self-chosen. This tracker does not prescribe nutrition goals.
            </p>
            <div style={formGrid}>
              <Metric label="Calories" value={totals.calories} unit="kcal" target={targets.calories} />
              <Metric label="Protein" value={totals.protein} unit="g" target={targets.protein} />
              <Metric label="Carbohydrates" value={totals.carbs} unit="g" target={targets.carbs} />
              <Metric label="Fat" value={totals.fat} unit="g" target={targets.fat} />
            </div>
            <p style={{ margin: 0, color: 'var(--mu)', fontSize: '13px' }}>
              Fiber: {Math.round(totals.fiber * 10) / 10} g · Sodium: {Math.round(totals.sodium * 10) / 10} mg
            </p>
            {editingTargets && (
              <form onSubmit={handleTargetSubmit} style={{ ...cardStyle, display: 'grid', gap: '14px' }}>
                <p style={{ margin: 0, color: 'var(--mu)', fontSize: '13px' }}>Leave a field blank if you do not want to track a target.</p>
                <div style={formGrid}>
                  {TARGET_FIELDS.map(([key, label, unit]) => (
                    <Field
                      key={key}
                      label={`${label} target (${unit})`}
                      type="number"
                      min="0"
                      step="any"
                      inputMode="decimal"
                      value={targetForm[key] ?? ''}
                      onChange={value => setTargetForm(previous => ({ ...previous, [key]: value }))}
                    />
                  ))}
                </div>
                <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save targets'}</Button>
              </form>
            )}
          </section>

          <section aria-labelledby="food-entries-title" style={{ display: 'grid', gap: '10px' }}>
            <h3 id="food-entries-title" style={{ margin: 0, fontSize: '17px' }}>Food logged</h3>
            {foodEntries.length === 0 ? (
              <div style={cardStyle}><p style={{ margin: 0, color: 'var(--mu)' }}>No food logged for this date yet.</p></div>
            ) : foodEntries.map(entry => (
              <article key={entry.id} style={{ ...cardStyle, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
                <div style={{ minWidth: 0 }}>
                  <strong>{entry.name}</strong>
                  <div style={{ marginTop: '4px', color: 'var(--mu)', fontSize: '13px' }}>
                    {entry.meal}{entry.serving ? ` · ${entry.serving}` : ''}
                  </div>
                  <div style={{ marginTop: '6px', fontSize: '13px', lineHeight: 1.5 }}>
                    {entry.calories} kcal · P {entry.protein} g · C {entry.carbs} g · F {entry.fat} g
                    {(entry.fiber > 0 || entry.sodium > 0) && ` · Fiber ${entry.fiber} g · Sodium ${entry.sodium} mg`}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${entry.name}`}
                  onClick={() => handleDeleteFood(entry.id)}
                  style={{ minWidth: '44px', minHeight: '44px', border: '1px solid var(--hairline)', borderRadius: 'var(--r-control)', background: 'var(--s2)', color: 'var(--tx)', cursor: 'pointer' }}
                >
                  Remove
                </button>
              </article>
            ))}
          </section>

          {recentFoods.length > 0 && (
            <section aria-labelledby="recent-food-title" style={{ display: 'grid', gap: '10px' }}>
              <h3 id="recent-food-title" style={{ margin: 0, fontSize: '17px' }}>Add a recent food again</h3>
              <div style={{ display: 'grid', gap: '8px' }}>
                {recentFoods.map(entry => (
                  <button
                    key={`${entry.name}-${entry.serving}`}
                    type="button"
                    onClick={() => repeatFood(entry)}
                    style={{ minHeight: '48px', padding: '10px 12px', textAlign: 'left', border: '1px solid var(--hairline)', borderRadius: 'var(--r-control)', background: 'var(--s1)', color: 'var(--tx)', font: 'inherit', cursor: 'pointer' }}
                  >
                    Add {entry.name}{entry.serving ? ` · ${entry.serving}` : ''} again
                  </button>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="workout-title" style={{ display: 'grid', gap: '10px' }}>
            <h3 id="workout-title" style={{ margin: 0, fontSize: '17px' }}>Training</h3>
            {currentPlanDay?.focus && (
              <div style={cardStyle}>
                <strong>{DAYS[currentWeekday]} plan: {currentPlanDay.focus}</strong>
                {currentPlanDay.exercises.length > 0 && (
                  <ul style={{ marginBottom: 0, paddingLeft: '20px', color: 'var(--mu)', lineHeight: 1.6 }}>
                    {currentPlanDay.exercises.map((exercise, index) => <li key={`${exercise}-${index}`}>{exercise}</li>)}
                  </ul>
                )}
              </div>
            )}
            {sessions.length === 0 ? (
              <div style={cardStyle}><p style={{ margin: 0, color: 'var(--mu)' }}>No workout logged for this date.</p></div>
            ) : sessions.map(session => (
              <article key={session.id} style={cardStyle}>
                <strong>{session.title || 'Workout'}{session.durationMinutes > 0 ? ` · ${session.durationMinutes} min` : ''}</strong>
                <ul style={{ marginBottom: 0, paddingLeft: '20px', color: 'var(--mu)', lineHeight: 1.6 }}>
                  {session.exercises.map((exercise, index) => (
                    <li key={`${exercise.name}-${index}`}>
                      {exercise.name} — {exercise.sets} sets × {exercise.reps} reps{exercise.weight > 0 ? ` · ${exercise.weight} kg` : ''}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </section>
        </>
      )}

      {section === 'food' && (
        <section style={{ display: 'grid', gap: '14px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '22px' }}>Log food</h2>
            <p style={{ margin: '6px 0 0', color: 'var(--mu)', lineHeight: 1.5 }}>
              Enter values from your packaging or own estimate. Nothing is sent to an external food service.
            </p>
          </div>
          <form onSubmit={handleFoodSubmit} style={{ display: 'grid', gap: '14px' }}>
            <Field label="Food name" value={foodForm.name} onChange={value => setFoodForm(previous => ({ ...previous, name: value }))} required maxLength={100} />
            <label style={{ display: 'grid', gap: '6px', color: 'var(--mu)', fontSize: '13px' }}>
              Meal
              <select value={foodForm.meal} onChange={event => setFoodForm(previous => ({ ...previous, meal: event.target.value }))} style={inputStyle}>
                {['Breakfast', 'Lunch', 'Dinner', 'Snack'].map(meal => <option key={meal}>{meal}</option>)}
              </select>
            </label>
            <Field label="Serving size (optional)" value={foodForm.serving} onChange={value => setFoodForm(previous => ({ ...previous, serving: value }))} maxLength={80} />
            <div style={formGrid}>
              <Field label="Calories (kcal)" type="number" min="0" step="any" inputMode="decimal" value={foodForm.calories} onChange={value => setFoodForm(previous => ({ ...previous, calories: value }))} required />
              <Field label="Protein (g)" type="number" min="0" step="any" inputMode="decimal" value={foodForm.protein} onChange={value => setFoodForm(previous => ({ ...previous, protein: value }))} required />
              <Field label="Carbohydrates (g)" type="number" min="0" step="any" inputMode="decimal" value={foodForm.carbs} onChange={value => setFoodForm(previous => ({ ...previous, carbs: value }))} required />
              <Field label="Fat (g)" type="number" min="0" step="any" inputMode="decimal" value={foodForm.fat} onChange={value => setFoodForm(previous => ({ ...previous, fat: value }))} required />
              <Field label="Fiber (g, optional)" type="number" min="0" step="any" inputMode="decimal" value={foodForm.fiber} onChange={value => setFoodForm(previous => ({ ...previous, fiber: value }))} />
              <Field label="Sodium (mg, optional)" type="number" min="0" step="any" inputMode="decimal" value={foodForm.sodium} onChange={value => setFoodForm(previous => ({ ...previous, sodium: value }))} />
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save food'}</Button>
              <Button type="button" variant="secondary" disabled={saving} onClick={() => showSection('overview')}>Cancel</Button>
            </div>
          </form>
        </section>
      )}

      {section === 'workout' && workoutForm && (
        <section style={{ display: 'grid', gap: '14px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '22px' }}>Log workout</h2>
            <p style={{ margin: '6px 0 0', color: 'var(--mu)', lineHeight: 1.5 }}>
              Use your own routine and weights. Rest days are fine; this tracker does not prescribe a program.
            </p>
          </div>
          <form onSubmit={handleWorkoutSubmit} style={{ display: 'grid', gap: '14px' }}>
            <Field label="Workout name (optional)" value={workoutForm.title} onChange={value => setWorkoutForm(previous => ({ ...previous, title: value }))} maxLength={100} />
            <Field label="Duration in minutes (optional)" type="number" min="0" step="1" inputMode="numeric" value={workoutForm.durationMinutes} onChange={value => setWorkoutForm(previous => ({ ...previous, durationMinutes: value }))} />
            <h3 style={{ margin: '4px 0 0', fontSize: '16px' }}>Exercises</h3>
            {workoutForm.exercises.map((exercise, index) => (
              <fieldset key={index} style={{ ...cardStyle, display: 'grid', gap: '12px', margin: 0, minWidth: 0 }}>
                <legend style={{ padding: '0 6px', color: 'var(--mu)', fontSize: '13px' }}>Exercise {index + 1}</legend>
                <Field label="Exercise name" value={exercise.name} onChange={value => setWorkoutForm(previous => ({ ...previous, exercises: previous.exercises.map((item, itemIndex) => itemIndex === index ? { ...item, name: value } : item) }))} required maxLength={100} />
                <div style={formGrid}>
                  <Field label="Sets" type="number" min="1" step="1" inputMode="numeric" value={exercise.sets} onChange={value => setWorkoutForm(previous => ({ ...previous, exercises: previous.exercises.map((item, itemIndex) => itemIndex === index ? { ...item, sets: value } : item) }))} required />
                  <Field label="Reps" type="number" min="1" step="1" inputMode="numeric" value={exercise.reps} onChange={value => setWorkoutForm(previous => ({ ...previous, exercises: previous.exercises.map((item, itemIndex) => itemIndex === index ? { ...item, reps: value } : item) }))} required />
                  <Field label="Weight (kg, optional)" type="number" min="0" step="any" inputMode="decimal" value={exercise.weight} onChange={value => setWorkoutForm(previous => ({ ...previous, exercises: previous.exercises.map((item, itemIndex) => itemIndex === index ? { ...item, weight: value } : item) }))} />
                </div>
                {workoutForm.exercises.length > 1 && (
                  <button type="button" onClick={() => setWorkoutForm(previous => ({ ...previous, exercises: previous.exercises.filter((_, itemIndex) => itemIndex !== index) }))} style={{ minHeight: '44px', justifySelf: 'start', padding: '0 10px', border: 0, background: 'transparent', color: 'var(--danger)', font: 'inherit', cursor: 'pointer' }}>
                    Remove exercise
                  </button>
                )}
              </fieldset>
            ))}
            <Button type="button" variant="secondary" onClick={() => setWorkoutForm(previous => ({ ...previous, exercises: [...previous.exercises, blankExercise()] }))}>Add exercise</Button>
            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', minHeight: '44px', color: 'var(--mu)', fontSize: '14px' }}>
              <input type="checkbox" checked={workoutForm.isBenchmarkAttempt} onChange={event => setWorkoutForm(previous => ({ ...previous, isBenchmarkAttempt: event.target.checked }))} />
              Mark as a benchmark attempt
            </label>
            <label style={{ display: 'grid', gap: '6px', color: 'var(--mu)', fontSize: '13px' }}>
              Notes (optional)
              <textarea value={workoutForm.notes} onChange={event => setWorkoutForm(previous => ({ ...previous, notes: event.target.value }))} rows={3} maxLength={1000} style={{ ...inputStyle, minHeight: '88px', resize: 'vertical' }} />
            </label>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save workout'}</Button>
              <Button type="button" variant="secondary" disabled={saving} onClick={() => showSection('overview')}>Cancel</Button>
            </div>
          </form>
        </section>
      )}

      {section === 'plan' && plan && (
        <section style={{ display: 'grid', gap: '14px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '22px' }}>Weekly routine</h2>
            <p style={{ margin: '6px 0 0', color: 'var(--mu)', lineHeight: 1.5 }}>Build a routine that suits you. Every day can be left blank, including rest days.</p>
          </div>
          <div role="group" aria-label="Choose a day to edit" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
            {DAYS.map((day, index) => (
              <button
                key={day}
                type="button"
                aria-pressed={selectedDay === index}
                onClick={() => setSelectedDay(index)}
                style={{ minHeight: '48px', padding: '6px', border: `1px solid ${selectedDay === index ? 'var(--ac)' : 'var(--hairline)'}`, borderRadius: 'var(--r-control)', background: selectedDay === index ? 'color-mix(in srgb, var(--ac) 12%, var(--s1))' : 'var(--s1)', color: 'var(--tx)', font: 'inherit', cursor: 'pointer' }}
              >
                <span style={{ display: 'block', fontSize: '12px', fontWeight: 600 }}>{day.slice(0, 3)}</span>
                {plan.days[index].focus && <span aria-label="Has planned workout" style={{ display: 'block', marginTop: '2px', color: 'var(--mu)', fontSize: '10px' }}>Planned</span>}
              </button>
            ))}
          </div>
          <form onSubmit={handlePlanSubmit} style={{ display: 'grid', gap: '14px' }}>
            <Field label={`${DAYS[selectedDay]} focus (optional)`} value={plan.days[selectedDay].focus} onChange={value => updatePlanDay('focus', value)} maxLength={100} />
            <label style={{ display: 'grid', gap: '6px', color: 'var(--mu)', fontSize: '13px' }}>
              Exercises (one per line, optional)
              <textarea
                value={plan.days[selectedDay].exercises.join('\n')}
                onChange={event => updatePlanDay('exercises', event.target.value.split('\n'))}
                rows={5}
                maxLength={3000}
                style={{ ...inputStyle, minHeight: '120px', resize: 'vertical' }}
              />
            </label>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save weekly routine'}</Button>
              <Button type="button" variant="secondary" disabled={saving} onClick={() => showSection('overview')}>Cancel</Button>
            </div>
          </form>
          <div style={{ display: 'grid', gap: '8px' }}>
            <h3 style={{ margin: 0, fontSize: '16px' }}>Your week</h3>
            {DAYS.map((day, index) => (
              <div key={day} style={{ ...cardStyle, padding: '12px 14px' }}>
                <strong>{day}</strong>
                <div style={{ marginTop: '4px', color: 'var(--mu)', fontSize: '13px', lineHeight: 1.5 }}>
                  {plan.days[index].focus || 'No workout planned'}
                  {plan.days[index].exercises.length > 0 && ` · ${plan.days[index].exercises.join(', ')}`}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
