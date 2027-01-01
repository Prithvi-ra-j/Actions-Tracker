import { describe, expect, it, vi } from 'vitest';
import type { SQLiteDatabase } from 'expo-sqlite';
import { computeTodayMetrics } from '../core/activityMetrics';
import { subtractDays } from '../core/dateHelpers';
import { detectHabitProofSpec } from '../core/habitProof';
import {
  findMatchingHabitsForQuickLog,
  isActionDue,
  settlePastOccurrences,
  summarizeHabitWindow,
} from '../core/occurrenceEngine';
import { parseQuickLog, parseQuickLogMany } from '../core/parseQuickLog';
import { summarizeOutcome, summarizePlan } from '../core/planReview';
import { groupRoutineActions, routineWeekProgress } from './routinePlanning';
import {
  buildQaPersonaRecords,
  clearDemoDatabaseTables,
  QA_PERSONAS,
} from './qaPersonas';
import { DEMO_DB_NAME, MAIN_DB_NAME } from './sqlite';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(),
}));

const TODAY = '2027-01-06'; // Wednesday — exercises weekday, M/W/F, T/Th, and weekend rules.

describe('QA personas integrity and safety', () => {
  it('generates unique IDs and valid references for every persona', () => {
    for (const persona of QA_PERSONAS) {
      const ds = buildQaPersonaRecords(persona.id, TODAY);
      expect(ds.personaId).toBe(persona.id);

      const checkUnique = (label: string, ids: string[]) => {
        expect(new Set(ids).size, `${persona.id}:${label} has duplicate IDs`).toBe(ids.length);
      };

      checkUnique('appMeta', ds.appMeta.map(r => String(r.key ?? r.id)));
      checkUnique('settings', ds.settings.map(r => r.key));
      checkUnique('dimensions', ds.dimensions.map(r => r.id));
      checkUnique('goals', ds.goals.map(r => r.id));
      checkUnique('goalObservations', ds.goalObservations.map(r => r.id));
      checkUnique('habits', ds.habits.map(r => r.id));
      checkUnique('occurrences', ds.occurrences.map(r => r.id));
      checkUnique('routines', ds.routines.map(r => r.id));
      checkUnique('relations', ds.relations.map(r => r.id));
      checkUnique('logs', ds.logs.map(r => r.id));
      checkUnique('gymSessions', ds.gymSessions.map(r => r.id));

      const habitIds = new Set(ds.habits.map(h => h.id));
      for (const occ of ds.occurrences) {
        expect(habitIds.has(occ.habitId), `${persona.id} orphan occ ${occ.id}`).toBe(true);
      }
      for (const rt of ds.routines) {
        for (const actionId of rt.actionIds) {
          expect(habitIds.has(actionId), `${persona.id} missing routine action ${actionId}`).toBe(true);
        }
      }
    }
  });

  it('keeps fresh onboarding persona empty with onboarded unset', () => {
    const ds = buildQaPersonaRecords('fresh', TODAY);
    expect(ds.appMeta.find(r => r.key === 'onboarded')).toBeUndefined();
    expect(ds.habits).toHaveLength(0);
    expect(ds.goals).toHaveLength(0);
    expect(ds.occurrences).toHaveLength(0);
  });

  it('provides valid prefilled onboarding drafts for every persona', () => {
    for (const persona of QA_PERSONAS) {
      const draft = persona.onboardingDraft;
      expect(draft.goal.length).toBeLessThanOrEqual(120);
      expect((draft.routine ?? '').length).toBeLessThanOrEqual(120);
      expect(draft.action.length).toBeLessThanOrEqual(120);
      if (persona.id === 'fresh') {
        expect(draft.goal).toBe('');
        expect(draft.routine).toBe('');
        expect(draft.action).toBe('');
      } else {
        expect(draft.action.trim().length, `${persona.id} needs action`).toBeGreaterThan(0);
        if (draft.mode === 'routine') {
          expect((draft.routine ?? '').trim().length, `${persona.id} needs routine`).toBeGreaterThan(0);
        } else {
          expect(draft.goal.trim().length, `${persona.id} needs goal`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('refuses to clear any non-demo database', async () => {
    const fakeMainDb = {
      databasePath: `/data/user/0/app/SQLite/${MAIN_DB_NAME}`,
      withExclusiveTransactionAsync: async () => { throw new Error('Should never run'); },
    } as unknown as SQLiteDatabase;
    await expect(clearDemoDatabaseTables(fakeMainDb)).rejects.toThrow('non-demo');

    const deleted: string[] = [];
    const fakeDemoDb = {
      databasePath: `/data/user/0/app/SQLite/${DEMO_DB_NAME}`,
      withExclusiveTransactionAsync: async (fn: (tx: { runAsync: (sql: string) => Promise<void> }) => Promise<void>) => {
        await fn({ runAsync: async sql => { deleted.push(sql); } });
      },
    } as unknown as SQLiteDatabase;
    await clearDemoDatabaseTables(fakeDemoDb);
    expect(deleted.length).toBeGreaterThanOrEqual(16);
  });
});

describe('QA persona logic invariants across all habit types', () => {
  it('covers every habit proof kind and documents combo regex precedence', () => {
    const student = buildQaPersonaRecords('student', TODAY);
    const hinglish = buildQaPersonaRecords('hinglish_edges', TODAY);
    const minimalist = buildQaPersonaRecords('minimalist', TODAY);
    const allHabits = [...student.habits, ...hinglish.habits, ...minimalist.habits];

    const kinds = new Set(allHabits.map(h => detectHabitProofSpec(h.name, h.cue).kind));
    expect(kinds).toEqual(new Set([
      'book_reading',
      'sleep',
      'distance',
      'hydration',
      'duration',
      'quantity',
      'simple',
    ]));

    // Combo name collision: "Read 20 min before sleep" resolves to book_reading (reading beats sleep/duration).
    expect(detectHabitProofSpec('Read 20 min before sleep').kind).toBe('book_reading');
    // Hinglish hydration detection ("paani" + glasses).
    const paani = detectHabitProofSpec('Subah 2 glass paani');
    expect(paani.kind).toBe('hydration');
    expect(paani.targetValue).toBe(2);
    expect(paani.unit).toBe('glasses');
  });

  it('handles shift-worker schedule revisions, one-off dates, rest days, and grace window', () => {
    const ds = buildQaPersonaRecords('shift_worker', TODAY);
    const mobility = ds.habits.find(h => h.id === 'qa_sw_mobility')!;
    const rent = ds.habits.find(h => h.id === 'qa_sw_rent')!;
    const dentist = ds.habits.find(h => h.id === 'qa_sw_dentist')!;

    // Mid-month schedule revision: M/W/F before revisionDay, T/Th on/after revisionDay.
    expect(isActionDue(mobility, '2026-12-28')).toBe(true); // Monday before revision
    expect(isActionDue(mobility, '2026-12-29')).toBe(false); // Tuesday before revision
    expect(isActionDue(mobility, '2027-01-04')).toBe(false); // Monday after revision
    expect(isActionDue(mobility, '2027-01-05')).toBe(true); // Tuesday after revision

    // One-off tasks only due on their exact date.
    expect(isActionDue(rent, TODAY)).toBe(true);
    expect(isActionDue(rent, subtractDays(TODAY, 1))).toBe(false);
    expect(isActionDue(dentist, TODAY)).toBe(false);

    // Rest days excuse occurrences; grace days (1–2 days late) stay expected until day 3+.
    const restDates = new Set(
      ds.settings.filter(s => s.key.startsWith('restDay:') && s.value === true).map(s => s.key.slice('restDay:'.length)),
    );
    const settled = settlePastOccurrences({
      habits: ds.habits,
      occurrences: ds.occurrences,
      restDates,
      today: TODAY,
    });
    expect(settled.updates.every(u => u.status !== 'completed' && u.status !== 'missed')).toBe(true);
    // Open grace-window items (1 and 2 days ago) must NOT be flipped to unknown.
    const walkYesterday = ds.occurrences.find(o => o.habitId === 'qa_sw_walk' && o.scheduledFor === subtractDays(TODAY, 1));
    const journalTwoDays = ds.occurrences.find(o => o.habitId === 'qa_sw_journal' && o.scheduledFor === subtractDays(TODAY, 2));
    expect(walkYesterday?.status).toBe('expected');
    expect(journalTwoDays?.status).toBe('expected');

    // Weekly quota routine reports progress cleanly.
    const quotaRoutine = ds.routines.find(r => r.id === 'qa_rt_sw_weekly')!;
    const progress = routineWeekProgress(quotaRoutine, ds.occurrences, TODAY, restDates);
    expect(progress?.target).toBe(3);
  });

  it('counts shared actions once globally and deduplicates across routines (power_user)', () => {
    const ds = buildQaPersonaRecords('power_user', TODAY);
    const rows = ds.habits.map(habit => ({
      ...habit,
      occurrence: ds.occurrences.find(o => o.habitId === habit.id && o.scheduledFor === TODAY) ?? null,
    }));

    // qa_pu_h01 belongs to BOTH Evening and Wind-down routines — must appear once.
    const { groups, remaining } = groupRoutineActions(rows, ds.routines, TODAY);
    const renderedIds = [
      ...groups.flatMap(g => g.actions.map(a => a.id)),
      ...remaining.map(r => r.id),
    ];
    expect(renderedIds.filter(id => id === 'qa_pu_h01')).toHaveLength(1);

    // Doc 19 F2: summarizePlan counts shared action occurrences once per (habitId, day).
    const start = subtractDays(TODAY, 6);
    const readingOccs = ds.occurrences.filter(o => o.habitId === 'qa_pu_h01');
    const summary = summarizePlan([...readingOccs, ...readingOccs], start, TODAY);
    const window = summarizeHabitWindow(readingOccs, Array.from({ length: 7 }, (_, i) => subtractDays(TODAY, i)));
    expect(summary.planned).toBe(window.planned);
    expect(summary.completed).toBe(window.completed);

    // Outcome metrics remain independent and ignore mismatched units.
    const bookGoal = ds.goals.find(g => g.id === 'qa_pu_g1')!;
    const bookOutcome = summarizeOutcome(bookGoal.outcomeMetric, ds.goalObservations.filter(o => o.goalId === bookGoal.id));
    expect(bookOutcome.value).toBe(5);
    expect(bookOutcome.change).toBe(3);
  });

  it('matches minimalist rest-day metrics and legacy auto-missed semantics', () => {
    const minimalist = buildQaPersonaRecords('minimalist', TODAY);
    const minMetrics = computeTodayMetrics(minimalist.habits, minimalist.occurrences, TODAY, true);
    expect(minMetrics.nextHabit).toBeUndefined();
    expect(minMetrics.allDone).toBe(false);

    const legacy = buildQaPersonaRecords('legacy', TODAY);
    const start = subtractDays(TODAY, 12);
    const plan = summarizePlan(legacy.occurrences, start, subtractDays(TODAY, 1));
    // Legacy missed rows without reason === 'skipped' must count as unrecorded, not missed.
    expect(plan.missed).toBe(0);
    expect(plan.unrecorded).toBeGreaterThan(0);
  });

  it('parses and matches Hinglish, ambiguous, and multi-action quick logs', () => {
    const hinglish = buildQaPersonaRecords('hinglish_edges', TODAY);
    expect(parseQuickLog('drank 2 glasses paani')).toMatchObject({ kind: 'water', value: 500, unit: 'ml' });
    expect(parseQuickLog('ran 5')).toMatchObject({ kind: 'run', value: 5, unit: null, needsUnit: true });
    expect(parseQuickLogMany('walked 30 min and drank 500 ml water')).toHaveLength(2);

    const matches = findMatchingHabitsForQuickLog(hinglish.habits, hinglish.occurrences, 'walk', 'walked 3 km', TODAY);
    expect(matches.map(h => h.id)).toContain('qa_hi_walk');
    const waterMatches = findMatchingHabitsForQuickLog(hinglish.habits, hinglish.occurrences, 'water', 'drank 2 glasses paani', TODAY);
    expect(waterMatches.map(h => h.id)).toContain('qa_hi_paani');
  });

  it('keeps non-gym Body & Fuel personas realistic without forcing barbell workouts', () => {
    const sugar = buildQaPersonaRecords('sugar_reset', TODAY);
    expect(sugar.gymSessions).toHaveLength(0);
    expect(sugar.settings.find(s => s.key === 'bodyHideNutritionNumbers')?.value).toBe(true);
    expect(sugar.logs.some(log => log.type === 'meal')).toBe(true);

    const walker = buildQaPersonaRecords('home_walker', TODAY);
    expect(walker.gymSessions.length).toBeGreaterThan(0);
    expect(walker.gymSessions.every(wo => wo.exercises.every(ex => ex.kind !== 'strength'))).toBe(true);

    // Gentle recovery & hostel student hide calorie numbers; sport athlete logs cardio only; serious lifter logs strength + macros.
    expect(buildQaPersonaRecords('gentle_recovery', TODAY).settings.find(s => s.key === 'bodyHideNutritionNumbers')?.value).toBe(true);
    expect(buildQaPersonaRecords('caregiver', TODAY).settings.find(s => s.key === 'bodyHideNutritionNumbers')?.value).toBe(true);
    expect(buildQaPersonaRecords('hostel_student', TODAY).gymSessions).toHaveLength(0);
    expect(buildQaPersonaRecords('sport_athlete', TODAY).gymSessions.every(wo => wo.exercises.every(ex => ex.kind === 'cardio'))).toBe(true);
    expect(buildQaPersonaRecords('serious_lifter', TODAY).settings.find(s => s.key === 'bodyNutritionTargets')?.value).toMatchObject({ calories: 2200, protein: 150 });
    expect(buildQaPersonaRecords('longevity_pro', TODAY).goals[0]?.outcomeMetric?.unit).toBe('HbA1c %');
  });
});
